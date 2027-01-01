import { MajikMoney } from "@thezelijah/majik-money";
import { decodePostgreSQLSnapshot } from "./serialization.js";
import { assertJournalPostingAllowed } from "../../../domains/accounting-periods-and-close/posting-policy.js";
import { AccountingPeriodPostingError } from "../../../domains/accounting-periods-and-close/errors.js";
import { freezeJournalEntry } from "../../../domains/journal-accounting/snapshot.js";
import { JournalIdempotencyConflictError } from "../../../domains/journal-accounting/errors.js";
import type {
  AccountingPeriodControl,
  PeriodAdjustmentAuthorization,
  PeriodCloseChecklist,
} from "../../../domains/accounting-periods-and-close/types.js";
import type { LedgerBookId } from "../../../domains/accounting-foundations/types.js";
import type {
  JournalEntry,
  JournalPostingCommitResult,
  PreparedJournalPostingBatch,
} from "../../../domains/journal-accounting/types.js";
import type {
  AccountingPage,
  JournalQueryFilter,
  JournalRepository,
} from "../../types.js";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PostgreSQLDatabase, PostgreSQLTransaction } from "./database.js";
import {
  incrementPostgreSQLRevision,
  insertDomainSnapshot,
  insertPostgreSQLBatchRecord,
  readLatestDomainSnapshot,
  readPostgreSQLBatchRecord,
  readPostgreSQLRevision,
  readPostgreSQLCursor,
  samePostgreSQLJson,
  postgresqlPageLimit,
  postgresqlScopeKey,
  stablePostgreSQLJson,
  validatePostgreSQLDateRange,
  createPostgreSQLCursor,
} from "./repository-utils.js";

const MAX_JOURNALS_PER_POSTING_BATCH = 100;
const MAX_JOURNAL_LINES_PER_POSTING_BATCH = 5_000;
const JOURNAL_COLLECTION = "journals";
const JOURNAL_BATCH_COLLECTION = "journal-posting-batches";

interface JournalQueryRow {
  readonly record_id: string;
  readonly version: number;
  readonly payload_json: string;
}

interface JournalSnapshot {
  readonly version: number;
  readonly value: JournalEntry;
}

/** Durable PostgreSQL implementation of the provider-neutral JournalRepository contract. */
export class PostgreSQLJournalRepository implements JournalRepository {
  public constructor(
    private readonly database: PostgreSQLDatabase,
    private readonly namespace: string,
    private readonly ensureInitialized: () => Promise<void>,
  ) {}

  /** Persists an initial version-one draft journal. */
  public async createDraft(journal: JournalEntry): Promise<JournalEntry> {
    await this.ensureInitialized();
    if (journal.status !== "draft" || journal.version !== 1 ||
        journal.posting !== undefined || journal.lifecycleEvents.length !== 1 ||
        journal.lifecycleEvents[0]?.type !== "created" ||
        journal.lifecycleEvents[0]?.toStatus !== "draft") {
      throw persistenceValidation("journal", "Only an initial version-one draft with one creation event can be created.");
    }
    return this.database.transaction(async (transaction) => {
      const current = await readJournal(transaction, this.namespace, journal.bookId, journal.id);
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("A journal with this identifier already exists.", {
          bookId: journal.bookId,
          journalId: journal.id,
        });
      }
      const stored = freezeJournalEntry(journal);
      await insertDomainSnapshot(
        transaction,
        this.namespace,
        JOURNAL_COLLECTION,
        journal.bookId,
        journal.id,
        stored.version,
        stored,
        {
          status: stored.status,
          accountingPeriodId: stored.accountingPeriodId,
          accountingDate: stored.accountingDate,
        },
      );
      await incrementPostgreSQLRevision(transaction, this.namespace, JOURNAL_COLLECTION, journal.bookId);
      return freezeJournalEntry(stored);
    }, { mode: "immediate" });
  }

  /** Appends a pre-posting workflow snapshot with optimistic version protection. */
  public async appendSnapshot(journal: JournalEntry, expectedVersion: number): Promise<JournalEntry> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const current = await readJournal(transaction, this.namespace, journal.bookId, journal.id);
      if (current === undefined) {
        throw new AccountingPersistenceConflictError("The journal snapshot to transition was not found.", {
          bookId: journal.bookId,
          journalId: journal.id,
        });
      }
      if (!Number.isSafeInteger(expectedVersion) ||
          current.version !== expectedVersion ||
          journal.version !== expectedVersion + 1) {
        throw new AccountingPersistenceConflictError("Journal snapshot version does not match the expected version.", {
          bookId: journal.bookId,
          journalId: journal.id,
          expectedVersion,
          actualVersion: current.version,
        });
      }
      if (current.value.status === "posted" || current.value.status === "reversed" ||
          journal.status === "posted" || journal.status === "reversed" ||
          journal.posting !== undefined ||
          journalContentFingerprint(current.value) !== journalContentFingerprint(journal) ||
          journal.lifecycleEvents.length !== current.value.lifecycleEvents.length + 1 ||
          !samePostgreSQLJson(journal.lifecycleEvents.slice(0, -1), current.value.lifecycleEvents)) {
        throw persistenceValidation(
          "journal",
          "A lifecycle append must preserve accounting content and append exactly one pre-posting event.",
        );
      }
      const event = journal.lifecycleEvents[journal.lifecycleEvents.length - 1];
      if (event === undefined || event.fromStatus !== current.value.status ||
          event.toStatus !== journal.status ||
          !isAllowedJournalTransition(current.value.status, journal.status, event.type)) {
        throw persistenceValidation(
          "journal.lifecycleEvents",
          "The appended lifecycle event must describe the stored-to-new status transition.",
        );
      }
      const stored = freezeJournalEntry(journal);
      await insertDomainSnapshot(
        transaction,
        this.namespace,
        JOURNAL_COLLECTION,
        journal.bookId,
        journal.id,
        stored.version,
        stored,
        {
          status: stored.status,
          accountingPeriodId: stored.accountingPeriodId,
          accountingDate: stored.accountingDate,
        },
      );
      await incrementPostgreSQLRevision(transaction, this.namespace, JOURNAL_COLLECTION, journal.bookId);
      return freezeJournalEntry(stored);
    }, { mode: "immediate" });
  }

  /** Retrieves the current immutable journal snapshot. */
  public async getJournal(bookId: LedgerBookId, journalId: JournalEntry["id"]): Promise<JournalEntry | undefined> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const current = await readJournal(transaction, this.namespace, bookId, journalId);
      return current === undefined ? undefined : freezeJournalEntry(current.value);
    }, { mode: "deferred" });
  }

  /** Returns bounded pages of the latest snapshot for each journal identifier. */
  public async queryJournals(filter: JournalQueryFilter): Promise<AccountingPage<JournalEntry>> {
    await this.ensureInitialized();
    validatePostgreSQLDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
    const limit = postgresqlPageLimit(filter.limit);
    const signature = stablePostgreSQLJson({
      bookId: filter.bookId,
      accountingPeriodId: filter.accountingPeriodId ?? null,
      statuses: filter.statuses === undefined ? null : [...filter.statuses].sort(),
      accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
      accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
    });

    return this.database.transaction(async (transaction) => {
      const revision = await readPostgreSQLRevision(transaction, this.namespace, JOURNAL_COLLECTION, filter.bookId);
      const after = readPostgreSQLCursor(filter.cursor, revision, signature);
      const clauses = [
        "d.namespace = ?",
        "d.collection = ?",
        "d.scope_id = ?",
        "d.version = (SELECT MAX(latest.version) FROM accounting_engine_domain_snapshots AS latest WHERE latest.namespace = d.namespace AND latest.collection = d.collection AND latest.scope_id = d.scope_id AND latest.record_id = d.record_id)",
      ];
      const parameters: Array<string | number | bigint | Uint8Array | null> = [
        this.namespace,
        JOURNAL_COLLECTION,
        filter.bookId,
      ];
      if (filter.accountingPeriodId !== undefined) {
        clauses.push("d.accounting_period_id = ?");
        parameters.push(filter.accountingPeriodId);
      }
      if (filter.statuses !== undefined) {
        if (filter.statuses.length === 0) clauses.push("1 = 0");
        else {
          clauses.push("d.status IN (" + filter.statuses.map(() => "?").join(", ") + ")");
          parameters.push(...filter.statuses);
        }
      }
      if (filter.accountingDateFromInclusive !== undefined) {
        clauses.push("d.accounting_date >= ?");
        parameters.push(filter.accountingDateFromInclusive);
      }
      if (filter.accountingDateToExclusive !== undefined) {
        clauses.push("d.accounting_date < ?");
        parameters.push(filter.accountingDateToExclusive);
      }
      if (after !== undefined) {
        clauses.push("d.record_id > ?");
        parameters.push(after);
      }
      parameters.push(limit + 1);
      const rows = await transaction.all<JournalQueryRow>(
        "SELECT d.record_id, d.version, d.payload_json FROM accounting_engine_domain_snapshots AS d WHERE " +
          clauses.join(" AND ") + " ORDER BY d.record_id ASC LIMIT ?",
        parameters,
      );
      const hasMore = rows.length > limit;
      const selected = rows.slice(0, limit);
      const items = selected.map((row) => {
        const value = decodeJournalRow(row.payload_json);
        if (value.id !== row.record_id || value.version !== row.version || value.bookId !== filter.bookId) {
          throw new AccountingPersistenceConflictError("PostgreSQL journal history contains a mismatched snapshot identity.", {
            bookId: filter.bookId,
            journalId: row.record_id,
            version: row.version,
          });
        }
        return freezeJournalEntry(value);
      });
      const last = selected[selected.length - 1];
      const nextCursor = hasMore && last !== undefined
        ? createPostgreSQLCursor(revision, signature, last.record_id)
        : undefined;
      return Object.freeze({
        items: Object.freeze(items),
        ...(nextCursor === undefined ? {} : { nextCursor }),
      });
    }, { mode: "deferred" });
  }

  /** Monotonic book-scoped source-history revision used to protect projection rebuilds. */
  public async getRevision(bookId: LedgerBookId): Promise<number> {
    await this.ensureInitialized();
    return this.database.transaction(
      (transaction) => readPostgreSQLRevision(transaction, this.namespace, JOURNAL_COLLECTION, bookId),
      { mode: "deferred" },
    );
  }

  /** Atomically commits or replays a journal posting batch, including reversals and period policy. */
  public async commitBatch(batch: PreparedJournalPostingBatch): Promise<JournalPostingCommitResult> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const prior = await readPostgreSQLBatchRecord<JournalPostingCommitResult>(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        "idempotency_key",
        batch.idempotencyKey,
      );
      if (prior !== undefined) {
        const sameBatchPayload =
          prior.batchId === batch.id &&
          samePostgreSQLJson(prior.value.journals.map(journalSnapshot), batch.journals.map(journalSnapshot)) &&
          samePostgreSQLJson(prior.value.reversedOriginals.map(journalSnapshot), batch.reversedOriginals.map(journalSnapshot));
        if (prior.requestFingerprint !== batch.requestFingerprint || !sameBatchPayload) {
          throw new JournalIdempotencyConflictError(batch.bookId, batch.idempotencyKey);
        }
        return cloneJournalCommitResult(prior.value, "replayed");
      }

      const reusedBatchId = await readPostgreSQLBatchRecord<JournalPostingCommitResult>(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        "batch_id",
        batch.id,
      );
      if (reusedBatchId !== undefined) {
        throw new AccountingPersistenceConflictError("A posting batch identifier cannot be reused with another idempotency key.", {
          bookId: batch.bookId,
          batchId: batch.id,
        });
      }

      validatePostingBatchHeader(batch);
      const seenJournalIds = new Set<string>();
      let totalLines = 0;

      for (const [index, posted] of batch.journals.entries()) {
        if (posted.bookId !== batch.bookId || posted.status !== "posted" ||
            posted.posting === undefined ||
            posted.posting.batchId !== batch.id ||
            posted.posting.idempotencyKey !== batch.idempotencyKey ||
            posted.posting.requestFingerprint !== batch.requestFingerprint ||
            seenJournalIds.has(posted.id) ||
            !isValidPostedJournal(posted)) {
          throw persistenceValidation(
            "journals[" + index + "]",
            "Committed journals must be unique, posted, and match the batch metadata.",
          );
        }
        seenJournalIds.add(posted.id);
        totalLines += posted.lines.length;
        if (totalLines > MAX_JOURNAL_LINES_PER_POSTING_BATCH) {
          throw new AccountingPersistenceValidationError([{
            code: "resource-limit",
            path: "journals",
            message: "A posting batch may contain at most " + MAX_JOURNAL_LINES_PER_POSTING_BATCH + " journal lines.",
          }]);
        }
        const existing = await readJournal(transaction, this.namespace, batch.bookId, posted.id);
        const postedEvent = posted.lifecycleEvents[posted.lifecycleEvents.length - 1];
        if (existing === undefined ||
            existing.value.status !== "approved" ||
            existing.version + 1 !== posted.version ||
            journalContentFingerprint(existing.value) !== journalContentFingerprint(posted) ||
            posted.lifecycleEvents.length !== existing.value.lifecycleEvents.length + 1 ||
            !samePostgreSQLJson(posted.lifecycleEvents.slice(0, -1), existing.value.lifecycleEvents) ||
            postedEvent?.type !== "posted" ||
            postedEvent.fromStatus !== "approved" ||
            postedEvent.toStatus !== "posted" ||
            postedEvent.postingBatchId !== batch.id ||
            postedEvent.occurredAt !== posted.posting.postedAt ||
            !samePostgreSQLJson(postedEvent.actor, posted.posting.postedBy) ||
            posted.posting.postedAt !== batch.occurredAt ||
            !samePostgreSQLJson(posted.posting.postedBy, batch.actor)) {
          throw new AccountingPersistenceConflictError("The journal is not at the approved version expected by the posting batch.", {
            bookId: batch.bookId,
            journalId: posted.id,
            currentVersion: existing?.version,
            postedVersion: posted.version,
          });
        }
      }

      const seenOriginals = new Set<string>();
      for (const [index, reversed] of batch.reversedOriginals.entries()) {
        const current = await readJournal(transaction, this.namespace, batch.bookId, reversed.id);
        const reversalJournal = batch.journals.find((journal) => journal.id === reversed.reversedByJournalId);
        const reversedEvent = reversed.lifecycleEvents[reversed.lifecycleEvents.length - 1];
        if (current === undefined || current.value.status !== "posted" ||
            current.value.reversedByJournalId !== undefined ||
            reversed.status !== "reversed" ||
            reversed.version !== current.version + 1 ||
            reversed.reversedByJournalId === undefined ||
            reversalJournal === undefined ||
            reversalJournal.journalType !== "reversal" ||
            reversalJournal.reversalOfJournalId !== reversed.id ||
            !reversalLinesMatch(reversalJournal, current.value) ||
            reversed.lifecycleEvents.length !== current.value.lifecycleEvents.length + 1 ||
            !samePostgreSQLJson(reversed.lifecycleEvents.slice(0, -1), current.value.lifecycleEvents) ||
            reversedEvent?.type !== "reversed" ||
            reversedEvent.fromStatus !== "posted" ||
            reversedEvent.toStatus !== "reversed" ||
            reversedEvent.relatedJournalId !== reversalJournal.id ||
            reversedEvent.occurredAt !== batch.occurredAt ||
            !samePostgreSQLJson(reversedEvent.actor, batch.actor) ||
            journalContentFingerprint(current.value) !== journalContentFingerprint(reversed) ||
            seenOriginals.has(reversed.id)) {
          throw new AccountingPersistenceConflictError("A reversal requires the current posted original journal and its next reversed snapshot.", {
            bookId: batch.bookId,
            journalId: reversed.id,
            reversalIndex: index,
          });
        }
        seenOriginals.add(reversed.id);
      }

      const reversalCount = batch.journals.filter((journal) => journal.journalType === "reversal").length;
      if (reversalCount !== batch.reversedOriginals.length) {
        throw persistenceValidation(
          "reversedOriginals",
          "Every reversal journal must atomically update exactly one original journal.",
        );
      }

      const periodReferences = batch.periodPostingReferences ?? [];
      if (periodReferences.length !== batch.journals.length) {
        throw persistenceValidation(
          "periodPostingReferences",
          "Every journal in a posting batch must carry exactly one period-policy reference record.",
        );
      }
      const referencesByJournal = new Map(periodReferences.map((reference) => [reference.journalId, reference] as const));
      if (referencesByJournal.size !== batch.journals.length) {
        throw new AccountingPersistenceValidationError([{
          code: "duplicate",
          path: "periodPostingReferences",
          message: "Period-policy reference journal IDs must be unique and match the prepared journals.",
        }]);
      }

      for (const journal of batch.journals) {
        const reference = referencesByJournal.get(journal.id);
        if (reference === undefined) {
          throw persistenceValidation(
            "periodPostingReferences",
            "A journal is missing its period-policy reference record.",
          );
        }
        const scope = postgresqlScopeKey(journal.bookId, journal.accountingPeriodId);
        const control = await readLatestDomainSnapshot<AccountingPeriodControl>(
          transaction, this.namespace, "period-controls", journal.bookId, journal.accountingPeriodId,
        );
        const authorization = reference.adjustmentAuthorizationId === undefined
          ? undefined
          : await readLatestDomainSnapshot<PeriodAdjustmentAuthorization>(
              transaction, this.namespace, "period-adjustment-authorizations", scope, reference.adjustmentAuthorizationId,
            );
        const checklist = reference.closeChecklistId === undefined
          ? undefined
          : await readLatestDomainSnapshot<PeriodCloseChecklist>(
              transaction, this.namespace, "period-close-checklists", scope, reference.closeChecklistId,
            );
        if (reference.adjustmentAuthorizationId !== undefined && authorization === undefined) {
          throw new AccountingPeriodPostingError("Referenced period adjustment authorization was not found.", {
            journalId: journal.id,
            authorizationId: reference.adjustmentAuthorizationId,
          });
        }
        if (reference.closeChecklistId !== undefined && checklist === undefined) {
          throw new AccountingPeriodPostingError("Referenced close checklist was not found.", {
            journalId: journal.id,
            checklistId: reference.closeChecklistId,
          });
        }
        assertJournalPostingAllowed({
          journal,
          occurredAt: batch.occurredAt,
          ...(control === undefined ? {} : { control: control.value }),
          ...(authorization === undefined ? {} : { adjustmentAuthorization: authorization.value }),
          ...(checklist === undefined ? {} : { closeChecklist: checklist.value }),
        });
      }

      const result: JournalPostingCommitResult = Object.freeze({
        outcome: "committed",
        batchId: batch.id,
        requestFingerprint: batch.requestFingerprint,
        journals: Object.freeze(batch.journals.map(freezeJournalEntry)),
        reversedOriginals: Object.freeze(batch.reversedOriginals.map(freezeJournalEntry)),
      });

      for (const journal of result.journals) {
        await insertDomainSnapshot(
          transaction,
          this.namespace,
          JOURNAL_COLLECTION,
          batch.bookId,
          journal.id,
          journal.version,
          journal,
          {
            status: journal.status,
            accountingPeriodId: journal.accountingPeriodId,
            accountingDate: journal.accountingDate,
          },
        );
      }
      for (const journal of result.reversedOriginals) {
        await insertDomainSnapshot(
          transaction,
          this.namespace,
          JOURNAL_COLLECTION,
          batch.bookId,
          journal.id,
          journal.version,
          journal,
          {
            status: journal.status,
            accountingPeriodId: journal.accountingPeriodId,
            accountingDate: journal.accountingDate,
          },
        );
      }
      await insertPostgreSQLBatchRecord(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        batch.idempotencyKey,
        batch.id,
        batch.requestFingerprint,
        result,
      );
      await incrementPostgreSQLRevision(transaction, this.namespace, JOURNAL_COLLECTION, batch.bookId);
      return cloneJournalCommitResult(result, "committed");
    }, { mode: "immediate" });
  }
}

async function readJournal(
  transaction: PostgreSQLTransaction,
  namespace: string,
  bookId: LedgerBookId,
  journalId: JournalEntry["id"],
): Promise<JournalSnapshot | undefined> {
  const snapshot = await readLatestDomainSnapshot<JournalEntry>(
    transaction, namespace, JOURNAL_COLLECTION, bookId, journalId,
  );
  if (snapshot === undefined) return undefined;
  if (snapshot.value.id !== journalId || snapshot.value.bookId !== bookId ||
      snapshot.value.version !== snapshot.version) {
    throw new AccountingPersistenceConflictError("PostgreSQL journal snapshot identity does not match its storage key.", {
      bookId,
      journalId,
      storedVersion: snapshot.version,
      payloadVersion: snapshot.value.version,
    });
  }
  return { version: snapshot.version, value: snapshot.value };
}

function decodeJournalRow(json: string): JournalEntry {
  // decodePostgreSQLSnapshot revives MajikMoney instances and validates the bounded JSON envelope.
  return decodePostgreSQLSnapshot(json) as JournalEntry;
}

function validatePostingBatchHeader(batch: PreparedJournalPostingBatch): void {
  if (batch.journals.length === 0 || batch.journals.length > MAX_JOURNALS_PER_POSTING_BATCH) {
    throw new AccountingPersistenceValidationError([{
      code: "resource-limit",
      path: "journals",
      message: "A committed journal batch must contain between 1 and " + MAX_JOURNALS_PER_POSTING_BATCH + " journals.",
    }]);
  }
  if (batch.id.length === 0 || batch.idempotencyKey.length === 0 ||
      batch.idempotencyKey.length > 128 ||
      !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(batch.idempotencyKey) ||
      batch.requestFingerprint.length === 0) {
    throw persistenceValidation(
      "batch",
      "Posting batch ID, fingerprint, and 1–128 character idempotency key are required.",
    );
  }
}

function isValidPostedJournal(journal: JournalEntry): boolean {
  const supportedTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
  if (journal.status !== "posted" ||
      journal.posting === undefined ||
      journal.reversedByJournalId !== undefined ||
      !supportedTypes.includes(journal.journalType) ||
      journal.lines.length < 2 ||
      journal.lines.length > 5_000 ||
      journal.lifecycleEvents.length < 2) return false;
  if (journal.journalType === "reversal" && journal.reversalOfJournalId === undefined) return false;
  if (journal.journalType !== "reversal" && journal.reversalOfJournalId !== undefined) return false;

  let debitMinor = 0n;
  let creditMinor = 0n;
  let currencyCode: string | undefined;
  const lineIds = new Set<string>();
  const lineNumbers = new Set<number>();
  for (const line of journal.lines) {
    if (typeof line.id !== "string" || line.id.length === 0 ||
        typeof line.accountId !== "string" || line.accountId.length === 0 ||
        !Number.isSafeInteger(line.lineNumber) || line.lineNumber < 1 ||
        lineIds.has(line.id) || lineNumbers.has(line.lineNumber) ||
        !(line.amount instanceof MajikMoney)) return false;
    const amount = line.amount.toMinorBigInt();
    if (amount <= 0n) return false;
    if (currencyCode === undefined) currencyCode = line.amount.currency.code;
    if (line.amount.currency.code !== currencyCode) return false;
    if (line.side === "debit") debitMinor += amount;
    else if (line.side === "credit") creditMinor += amount;
    else return false;
    lineIds.add(line.id);
    lineNumbers.add(line.lineNumber);
  }
  return debitMinor === creditMinor;
}

function reversalLinesMatch(reversal: JournalEntry, original: JournalEntry): boolean {
  if (reversal.lines.length !== original.lines.length) return false;
  const originalLines = new Map(original.lines.map((line) => [line.id, line] as const));
  const referenced = new Set<string>();
  for (const line of reversal.lines) {
    if (line.reversesLineId === undefined || referenced.has(line.reversesLineId)) return false;
    referenced.add(line.reversesLineId);
    const originalLine = originalLines.get(line.reversesLineId);
    if (originalLine === undefined || !(line.amount instanceof MajikMoney) ||
        !(originalLine.amount instanceof MajikMoney) ||
        line.accountId !== originalLine.accountId ||
        line.side !== (originalLine.side === "debit" ? "credit" : "debit") ||
        line.amount.currency.code !== originalLine.amount.currency.code ||
        line.amount.toMinorBigInt() !== originalLine.amount.toMinorBigInt() ||
        !samePostgreSQLJson(line.dimensions ?? [], originalLine.dimensions ?? [])) return false;
  }
  return referenced.size === original.lines.length &&
    original.lines.every((line) => referenced.has(line.id));
}

function journalSnapshot(journal: JournalEntry) {
  return {
    id: journal.id,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    documentDate: journal.documentDate ?? null,
    transactionDate: journal.transactionDate ?? null,
    effectiveDate: journal.effectiveDate ?? null,
    memo: journal.memo,
    reference: journal.reference ?? null,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      description: line.description ?? null,
      dimensions: line.dimensions ?? [],
      reversesLineId: line.reversesLineId ?? null,
    })),
    sourceTransactionReference: journal.sourceTransactionReference ?? null,
    reversalOfJournalId: journal.reversalOfJournalId ?? null,
    reversedByJournalId: journal.reversedByJournalId ?? null,
    status: journal.status,
    version: journal.version,
    audit: journal.audit,
    lifecycleEvents: journal.lifecycleEvents,
    posting: journal.posting ?? null,
  };
}

function journalContentFingerprint(journal: JournalEntry): string {
  return stablePostgreSQLJson({
    id: journal.id,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    documentDate: journal.documentDate ?? null,
    transactionDate: journal.transactionDate ?? null,
    effectiveDate: journal.effectiveDate ?? null,
    memo: journal.memo,
    reference: journal.reference ?? null,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      description: line.description ?? null,
      dimensions: line.dimensions ?? [],
      reversesLineId: line.reversesLineId ?? null,
    })),
    sourceTransactionReference: journal.sourceTransactionReference ?? null,
    reversalOfJournalId: journal.reversalOfJournalId ?? null,
    audit: journal.audit,
  });
}

function cloneJournalCommitResult(
  result: JournalPostingCommitResult,
  outcome: "committed" | "replayed",
): JournalPostingCommitResult {
  return Object.freeze({
    ...result,
    outcome,
    journals: Object.freeze(result.journals.map(freezeJournalEntry)),
    reversedOriginals: Object.freeze(result.reversedOriginals.map(freezeJournalEntry)),
  });
}

function isAllowedJournalTransition(
  fromStatus: JournalEntry["status"],
  toStatus: JournalEntry["status"],
  eventType: JournalEntry["lifecycleEvents"][number]["type"],
): boolean {
  return (fromStatus === "draft" && toStatus === "submitted" && eventType === "submitted") ||
    (fromStatus === "submitted" && toStatus === "approved" && eventType === "approved") ||
    (fromStatus === "submitted" && toStatus === "rejected" && eventType === "rejected") ||
    (fromStatus === "rejected" && toStatus === "draft" && eventType === "reopened");
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{ code: "inconsistent", path, message }]);
}

import { MajikMoney } from "@thezelijah/majik-money";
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
import type { AccountingPage, JournalQueryFilter, JournalRepository } from "../../types.js";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import { indexedDBPrefixRange, runIndexedDBTransaction } from "./database.js";
import type { IndexedDBDomainSnapshotRow } from "./repository-utils.js";
import {
  createIndexedDBCursor,
  incrementIndexedDBRevision,
  indexedDBPageLimit,
  indexedDBScopeKey,
  insertDomainSnapshot,
  insertIndexedDBBatchRecord,
  readIndexedDBBatchRecord,
  readIndexedDBCursor,
  readIndexedDBRevision,
  readLatestDomainSnapshot,
  sameIndexedDBValue,
  stableIndexedDBValue,
} from "./repository-utils.js";
import { decodeIndexedDBSnapshot } from "./serialization.js";

const MAX_JOURNALS_PER_POSTING_BATCH = 100;
const MAX_JOURNAL_LINES_PER_POSTING_BATCH = 5_000;
const MAX_QUERY_SCAN = 100_000;
const JOURNAL_COLLECTION = "journals";
const JOURNAL_BATCH_COLLECTION = "journal-posting-batches";
const WRITE_STORES = ["domainSnapshots", "domainHeads", "revisions", "batchRecords"] as const;

interface JournalHeadRow extends IndexedDBDomainSnapshotRow {
  readonly status: string;
  readonly accountingPeriodId: string;
  readonly accountingDate: string;
}

interface JournalSnapshot {
  readonly version: number;
  readonly value: JournalEntry;
}

/** IndexedDB implementation of immutable journal workflow and atomic posting contracts. */
export class IndexedDBJournalRepository implements JournalRepository {
  public constructor(
    private readonly database: IDBDatabase,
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
    return runIndexedDBTransaction(this.database, ["domainSnapshots", "domainHeads", "revisions"], "readwrite", async (transaction) => {
      const current = await readJournal(transaction, this.namespace, journal.bookId, journal.id);
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("A journal with this identifier already exists.", {
          bookId: journal.bookId,
          journalId: journal.id,
        });
      }
      const stored = freezeJournalEntry(journal);
      await insertJournalSnapshot(transaction, this.namespace, stored);
      await incrementIndexedDBRevision(transaction, this.namespace, JOURNAL_COLLECTION, journal.bookId);
      return freezeJournalEntry(stored);
    });
  }

  /** Appends a pre-posting workflow snapshot only when the expected version matches. */
  public async appendSnapshot(journal: JournalEntry, expectedVersion: number): Promise<JournalEntry> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, ["domainSnapshots", "domainHeads", "revisions"], "readwrite", async (transaction) => {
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
          !sameIndexedDBValue(journal.lifecycleEvents.slice(0, -1), current.value.lifecycleEvents)) {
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
      await insertJournalSnapshot(transaction, this.namespace, stored);
      await incrementIndexedDBRevision(transaction, this.namespace, JOURNAL_COLLECTION, journal.bookId);
      return freezeJournalEntry(stored);
    });
  }

  /** Retrieves the current immutable journal snapshot. */
  public async getJournal(bookId: LedgerBookId, journalId: JournalEntry["id"]): Promise<JournalEntry | undefined> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, ["domainHeads"], "readonly", async (transaction) => {
      const current = await readJournal(transaction, this.namespace, bookId, journalId);
      return current === undefined ? undefined : freezeJournalEntry(current.value);
    });
  }

  /** Returns bounded pages of latest journal snapshots in deterministic ID order. */
  public async queryJournals(filter: JournalQueryFilter): Promise<AccountingPage<JournalEntry>> {
    await this.ensureInitialized();
    validateDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
    const limit = indexedDBPageLimit(filter.limit);
    const signature = stableIndexedDBValue({
      bookId: filter.bookId,
      accountingPeriodId: filter.accountingPeriodId ?? null,
      statuses: filter.statuses === undefined ? null : [...filter.statuses].sort(),
      accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
      accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
    });

    return runIndexedDBTransaction(
      this.database,
      ["domainHeads", "revisions"],
      "readonly",
      async (transaction) => {
        const revision = await readIndexedDBRevision(transaction, this.namespace, JOURNAL_COLLECTION, filter.bookId);
        const after = readIndexedDBCursor(filter.cursor, revision, signature);
        const selected: JournalEntry[] = [];
        let scanned = 0;
        let hasMore = false;
        await transaction.iterate<JournalHeadRow>(
          "domainHeads",
          "byScope",
          indexedDBPrefixRange([this.namespace, JOURNAL_COLLECTION, filter.bookId]),
          "next",
          (row) => {
            scanned += 1;
            if (scanned > MAX_QUERY_SCAN) {
              throw new AccountingPersistenceValidationError([{
                code: "resource-limit",
                path: "filter",
                message: "Journal query exceeded the bounded scan ceiling; narrow the query scope.",
              }]);
            }
            if (after !== undefined && row.recordId <= after) return true;
            if (filter.accountingPeriodId !== undefined && row.accountingPeriodId !== filter.accountingPeriodId) return true;
            if (filter.statuses !== undefined && !filter.statuses.includes(row.status as JournalEntry["status"])) return true;
            if (filter.accountingDateFromInclusive !== undefined && row.accountingDate < filter.accountingDateFromInclusive) return true;
            if (filter.accountingDateToExclusive !== undefined && row.accountingDate >= filter.accountingDateToExclusive) return true;
            if (selected.length >= limit) {
              hasMore = true;
              return false;
            }
            const value = decodeJournalRow(row.payloadJson);
            if (value.id !== row.recordId || value.version !== row.version || value.bookId !== filter.bookId) {
              throw new AccountingPersistenceConflictError("IndexedDB journal head identity does not match its stored payload.", {
                bookId: filter.bookId,
                journalId: row.recordId,
                version: row.version,
              });
            }
            selected.push(freezeJournalEntry(value));
            return true;
          },
        );
        const last = selected[selected.length - 1];
        const nextCursor = hasMore && last !== undefined
          ? createIndexedDBCursor(revision, signature, last.id)
          : undefined;
        return Object.freeze({
          items: Object.freeze(selected),
          ...(nextCursor === undefined ? {} : { nextCursor }),
        });
      },
    );
  }

  /** Monotonic book-scoped journal-history revision used by General Ledger rebuilds. */
  public async getRevision(bookId: LedgerBookId): Promise<number> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, ["revisions"], "readonly", (transaction) =>
      readIndexedDBRevision(transaction, this.namespace, JOURNAL_COLLECTION, bookId));
  }

  /** Atomically commits/replays posted journals, reversal originals, period policy, and idempotency. */
  public async commitBatch(batch: PreparedJournalPostingBatch): Promise<JournalPostingCommitResult> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, WRITE_STORES, "readwrite", async (transaction) => {
      const prior = await readIndexedDBBatchRecord<JournalPostingCommitResult>(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        "idempotencyKey",
        batch.idempotencyKey,
      );
      if (prior !== undefined) {
        const sameBatchPayload =
          prior.batchId === batch.id &&
          sameIndexedDBValue(prior.value.journals.map(journalSnapshot), batch.journals.map(journalSnapshot)) &&
          sameIndexedDBValue(prior.value.reversedOriginals.map(journalSnapshot), batch.reversedOriginals.map(journalSnapshot));
        if (prior.requestFingerprint !== batch.requestFingerprint || !sameBatchPayload) {
          throw new JournalIdempotencyConflictError(batch.bookId, batch.idempotencyKey);
        }
        return cloneJournalCommitResult(prior.value, "replayed");
      }

      const reusedBatchId = await readIndexedDBBatchRecord<JournalPostingCommitResult>(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        "batchId",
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
          throw persistenceValidation("journals[" + index + "]", "Committed journals must be unique, posted, and match the batch metadata.");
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
            !sameIndexedDBValue(posted.lifecycleEvents.slice(0, -1), existing.value.lifecycleEvents) ||
            postedEvent?.type !== "posted" ||
            postedEvent.fromStatus !== "approved" ||
            postedEvent.toStatus !== "posted" ||
            postedEvent.postingBatchId !== batch.id ||
            postedEvent.occurredAt !== posted.posting.postedAt ||
            !sameIndexedDBValue(postedEvent.actor, posted.posting.postedBy) ||
            posted.posting.postedAt !== batch.occurredAt ||
            !sameIndexedDBValue(posted.posting.postedBy, batch.actor)) {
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
            !sameIndexedDBValue(reversed.lifecycleEvents.slice(0, -1), current.value.lifecycleEvents) ||
            reversedEvent?.type !== "reversed" ||
            reversedEvent.fromStatus !== "posted" ||
            reversedEvent.toStatus !== "reversed" ||
            reversedEvent.relatedJournalId !== reversalJournal.id ||
            reversedEvent.occurredAt !== batch.occurredAt ||
            !sameIndexedDBValue(reversedEvent.actor, batch.actor) ||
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
        throw persistenceValidation("reversedOriginals", "Every reversal journal must atomically update exactly one original journal.");
      }

      const periodReferences = batch.periodPostingReferences ?? [];
      if (periodReferences.length !== batch.journals.length) {
        throw persistenceValidation("periodPostingReferences", "Every journal in a posting batch must carry exactly one period-policy reference record.");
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
        if (reference === undefined) throw persistenceValidation("periodPostingReferences", "A journal is missing its period-policy reference record.");
        const scope = indexedDBScopeKey(journal.bookId, journal.accountingPeriodId);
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

      for (const journal of result.journals) await insertJournalSnapshot(transaction, this.namespace, journal);
      for (const journal of result.reversedOriginals) await insertJournalSnapshot(transaction, this.namespace, journal);
      await insertIndexedDBBatchRecord(
        transaction,
        this.namespace,
        JOURNAL_BATCH_COLLECTION,
        batch.bookId,
        batch.idempotencyKey,
        batch.id,
        batch.requestFingerprint,
        result,
      );
      await incrementIndexedDBRevision(transaction, this.namespace, JOURNAL_COLLECTION, batch.bookId);
      return cloneJournalCommitResult(result, "committed");
    });
  }
}

async function readJournal(
  transaction: import("./database.js").IndexedDBTransaction,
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
    throw new AccountingPersistenceConflictError("IndexedDB journal snapshot identity does not match its storage key.", {
      bookId,
      journalId,
      storedVersion: snapshot.version,
      payloadVersion: snapshot.value.version,
    });
  }
  return { version: snapshot.version, value: snapshot.value };
}

async function insertJournalSnapshot(
  transaction: import("./database.js").IndexedDBTransaction,
  namespace: string,
  journal: JournalEntry,
): Promise<void> {
  await insertDomainSnapshot(
    transaction,
    namespace,
    JOURNAL_COLLECTION,
    journal.bookId,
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

function decodeJournalRow(json: string): JournalEntry {
  return decodeIndexedDBSnapshot(json) as JournalEntry;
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
    throw persistenceValidation("batch", "Posting batch ID, fingerprint, and 1–128 character idempotency key are required.");
  }
}

function isValidPostedJournal(journal: JournalEntry): boolean {
  const supportedTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
  if (journal.status !== "posted" || journal.posting === undefined ||
      journal.reversedByJournalId !== undefined ||
      !supportedTypes.includes(journal.journalType) ||
      journal.lines.length < 2 || journal.lines.length > 5_000 ||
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
        !sameIndexedDBValue(line.dimensions ?? [], originalLine.dimensions ?? [])) return false;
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
  return stableIndexedDBValue({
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

function validateDateRange(from: string | undefined, toExclusive: string | undefined): void {
  if (from !== undefined && toExclusive !== undefined && from >= toExclusive) {
    throw new AccountingPersistenceValidationError([{
      code: "out-of-range",
      path: "accountingDateToExclusive",
      message: "The exclusive end date must be later than the inclusive start date.",
    }]);
  }
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{ code: "inconsistent", path, message }]);
}

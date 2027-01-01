import { MajikMoney } from "@thezelijah/majik-money";
import {
  createGeneralLedgerProjectionFingerprint,
} from "../../../domains/general-ledger/projection.js";
import { GeneralLedgerProjectionConflictError } from "../../../domains/general-ledger/errors.js";
import type {
  GeneralLedgerPosting,
  GeneralLedgerProjectionCommitResult,
  GeneralLedgerRebuildResult,
  LedgerPostingId,
  PreparedGeneralLedgerProjectionBatch,
} from "../../../domains/general-ledger/types.js";
import type { LedgerBookId } from "../../../domains/accounting-foundations/types.js";
import type {
  AccountingPage,
  GeneralLedgerQueryFilter,
  GeneralLedgerRepository,
  ReplaceGeneralLedgerProjectionInput,
} from "../../types.js";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceCursorError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PostgreSQLDatabase, PostgreSQLParameter, PostgreSQLTransaction } from "./database.js";
import { decodePostgreSQLSnapshot, encodePostgreSQLSnapshot } from "./serialization.js";
import {
  createPostgreSQLCursor,
  incrementPostgreSQLRevision,
  insertPostgreSQLBatchRecord,
  readPostgreSQLBatchRecord,
  readPostgreSQLCursor,
  readPostgreSQLRevision,
  samePostgreSQLJson,
  postgresqlPageLimit,
  stablePostgreSQLJson,
  validatePostgreSQLDateRange,
} from "./repository-utils.js";

const BATCH_COLLECTION = "general-ledger-projection-batches";
const REVISION_COLLECTION = "general-ledger";
const MAX_PROJECTION_BATCH_POSTINGS = 5_000;
const MAX_REBUILD_POSTINGS = 1_000_000;
const MAX_QUERY_ACCOUNT_IDS = 500;
const MAX_QUERY_DIMENSION_FILTERS = 64;

interface PostingRow {
  readonly payload_json: string;
  readonly accounting_date: string;
  readonly journal_id: string;
  readonly line_number: number;
}

/** Durable PostgreSQL implementation of the General Ledger projection repository. */
export class PostgreSQLGeneralLedgerRepository implements GeneralLedgerRepository {
  public constructor(
    private readonly database: PostgreSQLDatabase,
    private readonly namespace: string,
    private readonly ensureInitialized: () => Promise<void>,
  ) {}

  /** Atomically appends a complete projection or returns its prior idempotent result. */
  public async appendBatch(batch: PreparedGeneralLedgerProjectionBatch): Promise<GeneralLedgerProjectionCommitResult> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const prior = await readPostgreSQLBatchRecord<GeneralLedgerProjectionCommitResult>(
        transaction,
        this.namespace,
        BATCH_COLLECTION,
        batch.bookId,
        "batch_id",
        batch.id,
      );
      if (prior !== undefined) {
        validateProjectionBatch(batch);
        if (prior.requestFingerprint !== batch.requestFingerprint ||
            !samePostgreSQLJson(
              prior.value.postings.map(ledgerPostingSnapshot),
              batch.postings.map(ledgerPostingSnapshot),
            )) {
          throw new GeneralLedgerProjectionConflictError(batch.bookId, batch.id);
        }
        return cloneLedgerCommitResult(prior.value, "replayed");
      }

      validateProjectionBatch(batch);
      const prepared = batch.postings.map(cloneLedgerPosting);
      for (const posting of prepared) {
        const existing = await transaction.get<{ journal_id: string }>(
          "SELECT journal_id FROM accounting_engine_general_ledger_postings WHERE namespace = ? AND book_id = ? AND journal_id = ? AND journal_line_id = ?",
          [this.namespace, posting.bookId, posting.journalId, posting.journalLineId],
        );
        if (existing !== undefined) {
          throw new AccountingPersistenceConflictError("A General Ledger posting with this source identity already exists.", {
            bookId: posting.bookId,
            journalId: posting.journalId,
            journalLineId: posting.journalLineId,
          });
        }
      }

      const result: GeneralLedgerProjectionCommitResult = Object.freeze({
        outcome: "committed",
        batchId: batch.id,
        requestFingerprint: batch.requestFingerprint,
        postings: Object.freeze(prepared),
      });
      for (const posting of prepared) await insertPosting(transaction, this.namespace, posting);
      await insertPostgreSQLBatchRecord(
        transaction,
        this.namespace,
        BATCH_COLLECTION,
        batch.bookId,
        batch.id,
        batch.id,
        batch.requestFingerprint,
        result,
      );
      await incrementPostgreSQLRevision(transaction, this.namespace, REVISION_COLLECTION, batch.bookId);
      return cloneLedgerCommitResult(result, "committed");
    }, { mode: "immediate" });
  }

  /** Retrieves one immutable ledger posting by its composite source identity. */
  public async getPosting(bookId: LedgerBookId, id: LedgerPostingId): Promise<GeneralLedgerPosting | undefined> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const row = await transaction.get<{
        readonly payload_json: string;
        readonly book_id: string;
        readonly journal_id: string;
        readonly journal_line_id: string;
      }>(
        "SELECT payload_json, book_id, journal_id, journal_line_id FROM accounting_engine_general_ledger_postings WHERE namespace = ? AND book_id = ? AND journal_id = ? AND journal_line_id = ?",
        [this.namespace, bookId, id.journalId, id.journalLineId],
      );
      if (row === undefined) return undefined;
      const posting = decodePostgreSQLSnapshot(row.payload_json) as GeneralLedgerPosting;
      if (posting.bookId !== row.book_id || posting.journalId !== row.journal_id ||
          posting.journalLineId !== row.journal_line_id ||
          posting.id.journalId !== row.journal_id || posting.id.journalLineId !== row.journal_line_id) {
        throw new AccountingPersistenceConflictError("PostgreSQL General Ledger posting payload does not match its storage identity.", {
          bookId,
          journalId: id.journalId,
          journalLineId: id.journalLineId,
        });
      }
      return cloneLedgerPosting(posting);
    }, { mode: "deferred" });
  }

  /** Returns a bounded, stable page of ledger activity. */
  public async queryPostings(filter: GeneralLedgerQueryFilter): Promise<AccountingPage<GeneralLedgerPosting>> {
    await this.ensureInitialized();
    validatePostgreSQLDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
    const limit = postgresqlPageLimit(filter.limit);
    if ((filter.accountIds?.length ?? 0) > MAX_QUERY_ACCOUNT_IDS ||
        (filter.dimensionFilters?.length ?? 0) > MAX_QUERY_DIMENSION_FILTERS) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "filter",
        message: "General Ledger queries support at most 500 account IDs and 64 dimension filters.",
      }]);
    }
    const signature = stablePostgreSQLJson({
      bookId: filter.bookId,
      accountingPeriodId: filter.accountingPeriodId ?? null,
      accountIds: filter.accountIds === undefined ? null : [...filter.accountIds].sort(),
      accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
      accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
      dimensionFilters: filter.dimensionFilters === undefined
        ? null
        : [...filter.dimensionFilters].sort((left, right) =>
            left.dimensionId.localeCompare(right.dimensionId) ||
            left.valueCode.localeCompare(right.valueCode)),
    });

    return this.database.transaction(async (transaction) => {
      const revision = await readPostgreSQLRevision(transaction, this.namespace, REVISION_COLLECTION, filter.bookId);
      const after = readPostgreSQLCursor(filter.cursor, revision, signature);
      const clauses = ["p.namespace = ?", "p.book_id = ?"];
      const parameters: PostgreSQLParameter[] = [this.namespace, filter.bookId];

      if (filter.accountingPeriodId !== undefined) {
        clauses.push("p.accounting_period_id = ?");
        parameters.push(filter.accountingPeriodId);
      }
      if (filter.accountIds !== undefined) {
        if (filter.accountIds.length === 0) clauses.push("1 = 0");
        else {
          clauses.push("p.account_id IN (" + filter.accountIds.map(() => "?").join(", ") + ")");
          parameters.push(...filter.accountIds);
        }
      }
      if (filter.accountingDateFromInclusive !== undefined) {
        clauses.push("p.accounting_date >= ?");
        parameters.push(filter.accountingDateFromInclusive);
      }
      if (filter.accountingDateToExclusive !== undefined) {
        clauses.push("p.accounting_date < ?");
        parameters.push(filter.accountingDateToExclusive);
      }
      for (const dimension of filter.dimensionFilters ?? []) {
        clauses.push(
          "EXISTS (SELECT 1 FROM accounting_engine_general_ledger_dimensions AS d " +
          "WHERE d.namespace = p.namespace AND d.book_id = p.book_id AND " +
          "d.journal_id = p.journal_id AND d.journal_line_id = p.journal_line_id AND " +
          "d.dimension_id = ? AND d.value_code = ?)",
        );
        parameters.push(dimension.dimensionId, dimension.valueCode);
      }
      if (after !== undefined) {
        const cursor = parsePostingCursor(after);
        clauses.push(
          "(p.accounting_date > ? OR " +
          "(p.accounting_date = ? AND p.journal_id > ?) OR " +
          "(p.accounting_date = ? AND p.journal_id = ? AND p.line_number > ?))",
        );
        parameters.push(
          cursor.accountingDate,
          cursor.accountingDate,
          cursor.journalId,
          cursor.accountingDate,
          cursor.journalId,
          cursor.lineNumber,
        );
      }
      parameters.push(limit + 1);
      const rows = await transaction.all<PostingRow>(
        "SELECT p.payload_json, p.accounting_date, p.journal_id, p.line_number " +
        "FROM accounting_engine_general_ledger_postings AS p WHERE " +
        clauses.join(" AND ") +
        " ORDER BY p.accounting_date ASC, p.journal_id ASC, p.line_number ASC LIMIT ?",
        parameters,
      );
      const hasMore = rows.length > limit;
      const selected = rows.slice(0, limit);
      const items = selected.map((row) => {
        const posting = decodePostgreSQLSnapshot(row.payload_json) as GeneralLedgerPosting;
        if (posting.accountingDate !== row.accounting_date || posting.journalId !== row.journal_id ||
            posting.lineNumber !== row.line_number || posting.bookId !== filter.bookId) {
          throw new AccountingPersistenceConflictError("PostgreSQL General Ledger posting payload does not match its indexed query columns.", {
            bookId: filter.bookId,
            journalId: row.journal_id,
            lineNumber: row.line_number,
          });
        }
        return cloneLedgerPosting(posting);
      });
      const last = selected[selected.length - 1];
      const nextCursor = hasMore && last !== undefined
        ? createPostgreSQLCursor(revision, signature, JSON.stringify({
            accountingDate: last.accounting_date,
            journalId: last.journal_id,
            lineNumber: last.line_number,
          }))
        : undefined;
      return Object.freeze({
        items: Object.freeze(items),
        ...(nextCursor === undefined ? {} : { nextCursor }),
      });
    }, { mode: "deferred" });
  }

  /** Current book-scoped revision of the derived ledger projection. */
  public async getProjectionRevision(bookId: LedgerBookId): Promise<number> {
    await this.ensureInitialized();
    return this.database.transaction(
      (transaction) => readPostgreSQLRevision(transaction, this.namespace, REVISION_COLLECTION, bookId),
      { mode: "deferred" },
    );
  }

  /** Atomically replaces a book's derived projection after checking both source and projection revisions. */
  public async replaceProjection(input: ReplaceGeneralLedgerProjectionInput): Promise<GeneralLedgerRebuildResult> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const rebuild = input.rebuild;
      const currentProjectionRevision = await readPostgreSQLRevision(
        transaction, this.namespace, REVISION_COLLECTION, rebuild.bookId,
      );
      const currentJournalRevision = await readPostgreSQLRevision(
        transaction, this.namespace, "journals", rebuild.bookId,
      );
      if (!Number.isSafeInteger(rebuild.sourceHistoryRevision) ||
          rebuild.sourceHistoryRevision < 0 ||
          typeof rebuild.sourceHistoryFingerprint !== "string" ||
          rebuild.sourceHistoryFingerprint.length === 0 ||
          rebuild.postings.length > MAX_REBUILD_POSTINGS) {
        throw new AccountingPersistenceValidationError([{
          code: "resource-limit",
          path: "rebuild",
          message: "A rebuild requires a non-negative source revision, source fingerprint, and at most 1,000,000 postings.",
        }]);
      }
      if (input.expectedProjectionRevision !== currentProjectionRevision ||
          rebuild.sourceHistoryRevision !== currentJournalRevision) {
        throw new AccountingPersistenceConflictError("The source journal history or ledger projection changed while the rebuild was being prepared.", {
          bookId: rebuild.bookId,
          expectedProjectionRevision: input.expectedProjectionRevision,
          actualProjectionRevision: currentProjectionRevision,
          expectedJournalRevision: rebuild.sourceHistoryRevision,
          actualJournalRevision: currentJournalRevision,
        });
      }

      const prepared: GeneralLedgerPosting[] = [];
      const nextKeys = new Set<string>();
      for (const posting of rebuild.postings) {
        const key = postingKey(posting);
        if (posting.bookId !== rebuild.bookId || nextKeys.has(key) ||
            !isValidLedgerPosting(posting, rebuild.bookId)) {
          throw new AccountingPersistenceValidationError([{
            code: "inconsistent",
            path: "rebuild.postings",
            message: "A rebuild must contain unique, valid postings for exactly one ledger book.",
          }]);
        }
        nextKeys.add(key);
        prepared.push(cloneLedgerPosting(posting));
      }

      const postingsByBatch = new Map<string, GeneralLedgerPosting[]>();
      for (const posting of prepared) {
        const group = postingsByBatch.get(posting.sourceJournalBatchId) ?? [];
        group.push(posting);
        postingsByBatch.set(posting.sourceJournalBatchId, group);
      }
      const replayRecords: Array<{
        readonly batchId: string;
        readonly fingerprint: string;
        readonly result: GeneralLedgerProjectionCommitResult;
      }> = [];
      for (const [batchId, batchPostings] of postingsByBatch.entries()) {
        const first = batchPostings[0];
        if (first === undefined ||
            batchPostings.some((posting) =>
              posting.sourceJournalRequestFingerprint !== first.sourceJournalRequestFingerprint)) {
          throw new AccountingPersistenceValidationError([{
            code: "inconsistent",
            path: "rebuild.postings",
            message: "Postings from one source journal batch must carry the same source request fingerprint.",
          }]);
        }
        const requestFingerprint = createGeneralLedgerProjectionFingerprint({
          id: first.sourceJournalBatchId,
          bookId: rebuild.bookId,
          sourceJournalRequestFingerprint: first.sourceJournalRequestFingerprint,
          postings: batchPostings,
        });
        const result: GeneralLedgerProjectionCommitResult = Object.freeze({
          outcome: "committed",
          batchId: first.sourceJournalBatchId,
          requestFingerprint,
          postings: Object.freeze(batchPostings.map(cloneLedgerPosting)),
        });
        replayRecords.push({ batchId, fingerprint: requestFingerprint, result });
      }

      await transaction.run(
        "DELETE FROM accounting_engine_general_ledger_dimensions WHERE namespace = ? AND book_id = ?",
        [this.namespace, rebuild.bookId],
      );
      await transaction.run(
        "DELETE FROM accounting_engine_general_ledger_postings WHERE namespace = ? AND book_id = ?",
        [this.namespace, rebuild.bookId],
      );
      await transaction.run(
        "DELETE FROM accounting_engine_batch_records WHERE namespace = ? AND collection = ? AND scope_id = ?",
        [this.namespace, BATCH_COLLECTION, rebuild.bookId],
      );
      for (const posting of prepared) await insertPosting(transaction, this.namespace, posting);
      for (const entry of replayRecords) {
        await insertPostgreSQLBatchRecord(
          transaction,
          this.namespace,
          BATCH_COLLECTION,
          rebuild.bookId,
          entry.batchId,
          entry.batchId,
          entry.fingerprint,
          entry.result,
        );
      }
      const projectionRevision = await incrementPostgreSQLRevision(
        transaction, this.namespace, REVISION_COLLECTION, rebuild.bookId,
      );
      return Object.freeze({
        outcome: "rebuilt",
        projectionRevision,
        postingCount: prepared.length,
      });
    }, { mode: "immediate" });
  }
}

async function insertPosting(
  transaction: PostgreSQLTransaction,
  namespace: string,
  posting: GeneralLedgerPosting,
): Promise<void> {
  await transaction.run(
    "INSERT INTO accounting_engine_general_ledger_postings (namespace, book_id, journal_id, journal_line_id, accounting_period_id, account_id, accounting_date, line_number, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      namespace,
      posting.bookId,
      posting.journalId,
      posting.journalLineId,
      posting.accountingPeriodId,
      posting.accountId,
      posting.accountingDate,
      posting.lineNumber,
      encodePostgreSQLSnapshot(posting),
    ],
  );
  for (const dimension of posting.dimensions) {
    await transaction.run(
      "INSERT INTO accounting_engine_general_ledger_dimensions (namespace, book_id, journal_id, journal_line_id, dimension_id, value_code) VALUES (?, ?, ?, ?, ?, ?)",
      [
        namespace,
        posting.bookId,
        posting.journalId,
        posting.journalLineId,
        dimension.dimensionId,
        dimension.valueCode,
      ],
    );
  }
}

function validateProjectionBatch(batch: PreparedGeneralLedgerProjectionBatch): void {
  if (batch.postings.length === 0 || batch.postings.length > MAX_PROJECTION_BATCH_POSTINGS) {
    throw new AccountingPersistenceValidationError([{
      code: "resource-limit",
      path: "postings",
      message: "A General Ledger projection batch must contain between 1 and 5,000 postings.",
    }]);
  }
  const seen = new Set<string>();
  const duplicate = batch.postings.find((posting) => {
    const key = postingKey(posting);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
  if (duplicate !== undefined) {
    throw new AccountingPersistenceConflictError("A General Ledger projection batch contains duplicate source posting identities.", {
      bookId: batch.bookId,
      journalId: duplicate.journalId,
      journalLineId: duplicate.journalLineId,
    });
  }
  const invalid = batch.postings.find((posting) =>
    !isValidLedgerPosting(posting, batch.bookId, batch.id) ||
    posting.sourceJournalRequestFingerprint !== batch.sourceJournalRequestFingerprint);
  if (invalid !== undefined) {
    throw new AccountingPersistenceValidationError([{
      code: "inconsistent",
      path: "postings",
      message: "Every projection posting must match its source batch/book and contain a positive MajikMoney amount.",
    }]);
  }
  if (batch.requestFingerprint.length === 0 || batch.sourceJournalRequestFingerprint.length === 0 ||
      batch.requestFingerprint !== createGeneralLedgerProjectionFingerprint(batch)) {
    throw new AccountingPersistenceValidationError([{
      code: "inconsistent",
      path: "requestFingerprint",
      message: "Projection fingerprint must match the complete canonical posting payload.",
    }]);
  }
}

function isValidLedgerPosting(
  posting: GeneralLedgerPosting,
  bookId: LedgerBookId,
  sourceBatchId?: string,
): boolean {
  const supportedTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
  return posting.bookId === bookId &&
    posting.id.journalId === posting.journalId &&
    posting.id.journalLineId === posting.journalLineId &&
    typeof posting.journalId === "string" && posting.journalId.length > 0 &&
    typeof posting.journalLineId === "string" && posting.journalLineId.length > 0 &&
    Number.isSafeInteger(posting.lineNumber) && posting.lineNumber >= 1 &&
    (posting.side === "debit" || posting.side === "credit") &&
    supportedTypes.includes(posting.journalType) &&
    supportedTypes.includes(posting.effectiveJournalType) &&
    (posting.journalType === "reversal"
      ? posting.reversalOfJournalId !== undefined
      : posting.reversalOfJournalId === undefined) &&
    posting.currencyCode.length > 0 &&
    posting.sourceJournalBatchId.length > 0 &&
    (sourceBatchId === undefined || posting.sourceJournalBatchId === sourceBatchId) &&
    posting.sourceJournalRequestFingerprint.length > 0 &&
    typeof posting.postedAt === "string" && posting.postedAt.length > 0 &&
    typeof posting.postedBy.id === "string" && posting.postedBy.id.length > 0 &&
    (posting.postedBy.kind === "user" || posting.postedBy.kind === "system" ||
      posting.postedBy.kind === "service" || posting.postedBy.kind === "integration") &&
    Array.isArray(posting.dimensions) &&
    posting.amount instanceof MajikMoney &&
    posting.amount.toMinorBigInt() > 0n &&
    posting.amount.currency.code === posting.currencyCode;
}

function cloneLedgerPosting(posting: GeneralLedgerPosting): GeneralLedgerPosting {
  const amount = MajikMoney.fromMinor(posting.amount.toMinorString(), posting.currencyCode);
  Object.freeze(amount);
  return Object.freeze({
    ...posting,
    id: Object.freeze({ ...posting.id }),
    amount,
    dimensions: Object.freeze(posting.dimensions.map((item) => Object.freeze({ ...item }))),
    postedBy: Object.freeze({ ...posting.postedBy }),
  });
}

function cloneLedgerCommitResult(
  result: GeneralLedgerProjectionCommitResult,
  outcome: "committed" | "replayed",
): GeneralLedgerProjectionCommitResult {
  return Object.freeze({
    ...result,
    outcome,
    postings: Object.freeze(result.postings.map(cloneLedgerPosting)),
  });
}

function ledgerPostingSnapshot(posting: GeneralLedgerPosting) {
  return {
    id: posting.id,
    entityId: posting.entityId,
    bookId: posting.bookId,
    accountingBasisId: posting.accountingBasisId,
    accountingPeriodId: posting.accountingPeriodId,
    chartOfAccountsId: posting.chartOfAccountsId,
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    journalType: posting.journalType,
    effectiveJournalType: posting.effectiveJournalType,
    reversalOfJournalId: posting.reversalOfJournalId ?? null,
    accountingDate: posting.accountingDate,
    accountId: posting.accountId,
    lineNumber: posting.lineNumber,
    side: posting.side,
    amount: posting.amount.toJSON(),
    currencyCode: posting.currencyCode,
    description: posting.description ?? null,
    dimensions: posting.dimensions,
    sourceJournalBatchId: posting.sourceJournalBatchId,
    sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
    postedAt: posting.postedAt,
    postedBy: posting.postedBy,
  };
}

function postingKey(posting: GeneralLedgerPosting): string {
  return posting.bookId + "\u0000" + posting.journalId + "\u0000" + posting.journalLineId;
}

function parsePostingCursor(value: string): {
  readonly accountingDate: string;
  readonly journalId: string;
  readonly lineNumber: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw new AccountingPersistenceCursorError("General Ledger query cursor contains an invalid sort key.");
  }
  if (parsed === null || typeof parsed !== "object" ||
      typeof (parsed as Record<string, unknown>).accountingDate !== "string" ||
      typeof (parsed as Record<string, unknown>).journalId !== "string" ||
      !Number.isSafeInteger((parsed as Record<string, unknown>).lineNumber) ||
      Number((parsed as Record<string, unknown>).lineNumber) < 1) {
    throw new AccountingPersistenceConflictError("General Ledger query cursor contains an invalid sort key.");
  }
  const record = parsed as Record<string, unknown>;
  return {
    accountingDate: record.accountingDate as string,
    journalId: record.journalId as string,
    lineNumber: record.lineNumber as number,
  };
}

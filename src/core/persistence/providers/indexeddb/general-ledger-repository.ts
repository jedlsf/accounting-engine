import { MajikMoney } from "@thezelijah/majik-money";
import { createGeneralLedgerProjectionFingerprint } from "../../../domains/general-ledger/projection.js";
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
import { indexedDBPrefixRange, runIndexedDBTransaction } from "./database.js";
import type { IndexedDBTransaction } from "./database.js";
import {
  createIndexedDBCursor,
  incrementIndexedDBRevision,
  indexedDBPageLimit,
  insertIndexedDBBatchRecord,
  readIndexedDBBatchRecord,
  readIndexedDBCursor,
  readIndexedDBRevision,
  sameIndexedDBValue,
  stableIndexedDBValue,
} from "./repository-utils.js";
import { decodeIndexedDBSnapshot, encodeIndexedDBSnapshot } from "./serialization.js";

const BATCH_COLLECTION = "general-ledger-projection-batches";
const REVISION_COLLECTION = "general-ledger";
const MAX_PROJECTION_BATCH_POSTINGS = 5_000;
const MAX_REBUILD_POSTINGS = 1_000_000;
const MAX_QUERY_ACCOUNT_IDS = 500;
const MAX_QUERY_DIMENSION_FILTERS = 64;
const MAX_QUERY_SCAN = 250_000;
const WRITE_STORES = ["generalLedgerPostings", "batchRecords", "revisions"] as const;

interface PostingRow {
  readonly namespace: string;
  readonly bookId: string;
  readonly journalId: string;
  readonly journalLineId: string;
  readonly accountingPeriodId: string;
  readonly accountId: string;
  readonly accountingDate: string;
  readonly lineNumber: number;
  readonly payloadJson: string;
}

/** IndexedDB implementation of the immutable, journal-derived General Ledger. */
export class IndexedDBGeneralLedgerRepository implements GeneralLedgerRepository {
  public constructor(
    private readonly database: IDBDatabase,
    private readonly namespace: string,
    private readonly ensureInitialized: () => Promise<void>,
  ) {}

  /** Atomically appends a complete projection or returns its identical prior result. */
  public async appendBatch(batch: PreparedGeneralLedgerProjectionBatch): Promise<GeneralLedgerProjectionCommitResult> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, WRITE_STORES, "readwrite", async (transaction) => {
      const prior = await readIndexedDBBatchRecord<GeneralLedgerProjectionCommitResult>(
        transaction,
        this.namespace,
        BATCH_COLLECTION,
        batch.bookId,
        "batchId",
        batch.id,
      );
      if (prior !== undefined) {
        validateProjectionBatch(batch);
        if (prior.requestFingerprint !== batch.requestFingerprint ||
            !sameIndexedDBValue(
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
        const existing = await transaction.get<PostingRow>(
          "generalLedgerPostings",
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
      await insertIndexedDBBatchRecord(
        transaction,
        this.namespace,
        BATCH_COLLECTION,
        batch.bookId,
        batch.id,
        batch.id,
        batch.requestFingerprint,
        result,
      );
      await incrementIndexedDBRevision(transaction, this.namespace, REVISION_COLLECTION, batch.bookId);
      return cloneLedgerCommitResult(result, "committed");
    });
  }

  /** Retrieves one immutable posting by its book/journal/line identity. */
  public async getPosting(bookId: LedgerBookId, id: LedgerPostingId): Promise<GeneralLedgerPosting | undefined> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, ["generalLedgerPostings"], "readonly", async (transaction) => {
      const row = await transaction.get<PostingRow>(
        "generalLedgerPostings",
        [this.namespace, bookId, id.journalId, id.journalLineId],
      );
      if (row === undefined) return undefined;
      const posting = decodeIndexedDBSnapshot(row.payloadJson) as GeneralLedgerPosting;
      assertPostingRowIdentity(row, posting);
      return cloneLedgerPosting(posting);
    });
  }

  /** Returns a bounded deterministic page of ledger activity for one book. */
  public async queryPostings(filter: GeneralLedgerQueryFilter): Promise<AccountingPage<GeneralLedgerPosting>> {
    await this.ensureInitialized();
    validateDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
    const limit = indexedDBPageLimit(filter.limit);
    if ((filter.accountIds?.length ?? 0) > MAX_QUERY_ACCOUNT_IDS ||
        (filter.dimensionFilters?.length ?? 0) > MAX_QUERY_DIMENSION_FILTERS) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "filter",
        message: "General Ledger queries support at most 500 account IDs and 64 dimension filters.",
      }]);
    }
    const signature = stableIndexedDBValue({
      bookId: filter.bookId,
      accountingPeriodId: filter.accountingPeriodId ?? null,
      accountIds: filter.accountIds === undefined ? null : [...filter.accountIds].sort(),
      accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
      accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
      dimensionFilters: filter.dimensionFilters === undefined
        ? null
        : [...filter.dimensionFilters].sort((left, right) => {
            if (left.dimensionId !== right.dimensionId) {
              return left.dimensionId < right.dimensionId ? -1 : 1;
            }
            if (left.valueCode !== right.valueCode) {
              return left.valueCode < right.valueCode ? -1 : 1;
            }
            return 0;
          }),
    });

    return runIndexedDBTransaction(
      this.database,
      ["generalLedgerPostings", "revisions"],
      "readonly",
      async (transaction) => {
        const revision = await readIndexedDBRevision(transaction, this.namespace, REVISION_COLLECTION, filter.bookId);
        const afterValue = readIndexedDBCursor(filter.cursor, revision, signature);
        const after = afterValue === undefined ? undefined : parsePostingCursor(afterValue);
        const selected: GeneralLedgerPosting[] = [];
        let scanned = 0;
        let hasMore = false;
        await transaction.iterate<PostingRow>(
          "generalLedgerPostings",
          "byBookDate",
          indexedDBPrefixRange([this.namespace, filter.bookId]),
          "next",
          (row) => {
            scanned += 1;
            if (scanned > MAX_QUERY_SCAN) {
              throw new AccountingPersistenceValidationError([{
                code: "resource-limit",
                path: "filter",
                message: "General Ledger query exceeded the bounded scan ceiling; narrow the query scope.",
              }]);
            }
            if (filter.accountingDateFromInclusive !== undefined && row.accountingDate < filter.accountingDateFromInclusive) return true;
            if (filter.accountingDateToExclusive !== undefined && row.accountingDate >= filter.accountingDateToExclusive) return true;
            if (after !== undefined && !isAfterPosting(row, after)) return true;

            const posting = decodeIndexedDBSnapshot(row.payloadJson) as GeneralLedgerPosting;
            assertPostingRowIdentity(row, posting);
            if (filter.accountingPeriodId !== undefined && posting.accountingPeriodId !== filter.accountingPeriodId) return true;
            if (filter.accountIds !== undefined && !filter.accountIds.includes(posting.accountId)) return true;
            if (filter.dimensionFilters !== undefined &&
                !filter.dimensionFilters.every((required) => posting.dimensions.some((actual) =>
                  actual.dimensionId === required.dimensionId && actual.valueCode === required.valueCode))) return true;

            if (selected.length >= limit) {
              hasMore = true;
              return false;
            }
            selected.push(cloneLedgerPosting(posting));
            return true;
          },
        );
        const last = selected[selected.length - 1];
        const nextCursor = hasMore && last !== undefined
          ? createIndexedDBCursor(revision, signature, JSON.stringify({
              accountingDate: last.accountingDate,
              journalId: last.journalId,
              lineNumber: last.lineNumber,
            }))
          : undefined;
        return Object.freeze({
          items: Object.freeze(selected),
          ...(nextCursor === undefined ? {} : { nextCursor }),
        });
      },
    );
  }

  /** Returns the current book-scoped projection revision. */
  public async getProjectionRevision(bookId: LedgerBookId): Promise<number> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, ["revisions"], "readonly", (transaction) =>
      readIndexedDBRevision(transaction, this.namespace, REVISION_COLLECTION, bookId));
  }

  /** Atomically replaces a full-book projection after checking source and projection revisions. */
  public async replaceProjection(input: ReplaceGeneralLedgerProjectionInput): Promise<GeneralLedgerRebuildResult> {
    await this.ensureInitialized();
    return runIndexedDBTransaction(this.database, WRITE_STORES, "readwrite", async (transaction) => {
      const rebuild = input.rebuild;
      const currentProjectionRevision = await readIndexedDBRevision(
        transaction, this.namespace, REVISION_COLLECTION, rebuild.bookId,
      );
      const currentJournalRevision = await readIndexedDBRevision(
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
        if (posting.bookId !== rebuild.bookId || nextKeys.has(key) || !isValidLedgerPosting(posting, rebuild.bookId)) {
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
            batchPostings.some((posting) => posting.sourceJournalRequestFingerprint !== first.sourceJournalRequestFingerprint)) {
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

      await transaction.deleteFromIndex(
        "generalLedgerPostings",
        "byBookDate",
        indexedDBPrefixRange([this.namespace, rebuild.bookId]),
      );
      await transaction.deleteFromIndex(
        "batchRecords",
        "byScope",
        indexedDBPrefixRange([this.namespace, BATCH_COLLECTION, rebuild.bookId]),
      );
      for (const posting of prepared) await insertPosting(transaction, this.namespace, posting);
      for (const entry of replayRecords) {
        await insertIndexedDBBatchRecord(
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
      const projectionRevision = await incrementIndexedDBRevision(
        transaction, this.namespace, REVISION_COLLECTION, rebuild.bookId,
      );
      return Object.freeze({
        outcome: "rebuilt",
        projectionRevision,
        postingCount: prepared.length,
      });
    });
  }
}

async function insertPosting(
  transaction: IndexedDBTransaction,
  namespace: string,
  posting: GeneralLedgerPosting,
): Promise<void> {
  await transaction.add("generalLedgerPostings", {
    namespace,
    bookId: posting.bookId,
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    accountingPeriodId: posting.accountingPeriodId,
    accountId: posting.accountId,
    accountingDate: posting.accountingDate,
    lineNumber: posting.lineNumber,
    payloadJson: encodeIndexedDBSnapshot(posting),
  } satisfies PostingRow);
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

function isValidLedgerPosting(posting: GeneralLedgerPosting, bookId: LedgerBookId, sourceBatchId?: string): boolean {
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
    (posting.journalType === "reversal" ? posting.reversalOfJournalId !== undefined : posting.reversalOfJournalId === undefined) &&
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

function assertPostingRowIdentity(row: PostingRow, posting: GeneralLedgerPosting): void {
  if (posting.bookId !== row.bookId || posting.journalId !== row.journalId ||
      posting.journalLineId !== row.journalLineId ||
      posting.id.journalId !== row.journalId || posting.id.journalLineId !== row.journalLineId ||
      posting.accountingDate !== row.accountingDate ||
      posting.accountingPeriodId !== row.accountingPeriodId ||
      posting.accountId !== row.accountId || posting.lineNumber !== row.lineNumber) {
    throw new AccountingPersistenceConflictError("IndexedDB General Ledger posting payload does not match its indexed storage identity.", {
      bookId: row.bookId,
      journalId: row.journalId,
      journalLineId: row.journalLineId,
    });
  }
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
  try { parsed = JSON.parse(value) as unknown; }
  catch { throw new AccountingPersistenceCursorError("General Ledger query cursor contains an invalid sort key."); }
  if (parsed === null || typeof parsed !== "object") throw new AccountingPersistenceCursorError("General Ledger query cursor contains an invalid sort key.");
  const record = parsed as Record<string, unknown>;
  if (typeof record.accountingDate !== "string" || typeof record.journalId !== "string" ||
      !Number.isSafeInteger(record.lineNumber) || Number(record.lineNumber) < 1) {
    throw new AccountingPersistenceCursorError("General Ledger query cursor contains an invalid sort key.");
  }
  return {
    accountingDate: record.accountingDate,
    journalId: record.journalId,
    lineNumber: record.lineNumber as number,
  };
}

function isAfterPosting(
  row: PostingRow,
  cursor: { readonly accountingDate: string; readonly journalId: string; readonly lineNumber: number },
): boolean {
  return row.accountingDate > cursor.accountingDate ||
    (row.accountingDate === cursor.accountingDate && row.journalId > cursor.journalId) ||
    (row.accountingDate === cursor.accountingDate && row.journalId === cursor.journalId && row.lineNumber > cursor.lineNumber);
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

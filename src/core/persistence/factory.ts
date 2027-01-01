import { MajikMoney } from "@thezelijah/majik-money";
import {
  prepareGeneralLedgerProjectionBatch,
  prepareGeneralLedgerRebuild,
  commitGeneralLedgerProjectionBatch,
  calculateAccountBalance,
} from "../domains/general-ledger/projection.js";
import { GeneralLedgerValidationError } from "../domains/general-ledger/errors.js";
import { calculateTrialBalance } from "../domains/trial-balance/calculation.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "./errors.js";
import { InMemoryAdapter } from "./in-memory-adapter.js";
import { createInMemoryReportingPersistenceAdapter } from "./reporting-snapshots.js";
import { createInMemoryJurisdictionPackPersistenceAdapter } from "./jurisdiction-pack-snapshots.js";
import type {
  AccountingPersistenceAdapter,
  AccountingStore,
  AccountingStoreOptions,
  AccountingPage,
  GeneralLedgerQueryFilter,
  GeneralLedgerAccountBalanceQuery,
} from "./types.js";
import type { JournalEntry, JournalPostingCommitResult } from "../domains/journal-accounting/types.js";
import type { GeneralLedgerPosting, GeneralLedgerProjectionCommitResult, GeneralLedgerRebuildResult, LedgerAccountBalance } from "../domains/general-ledger/types.js";
import type { TrialBalance, TrialBalanceQuery } from "../domains/trial-balance/types.js";
import type { LedgerBookId } from "../domains/accounting-foundations/types.js";

const STORE_PAGE_SIZE = 500;
const MAX_STORE_JOURNAL_HISTORY = 500_000;
const MAX_STORE_LEDGER_POSTINGS = 1_000_000;

/**
 * Creates an Accounting Store over a caller-supplied provider or a fresh in-memory adapter.
 *
 * The returned store exposes provider-neutral journal and General Ledger repositories
 * plus safe orchestration for projection, rebuild, and Trial Balance queries. Each
 * call without an adapter creates isolated memory; there is no process-global singleton.
 *
 * @param options Optional custom composite persistence adapter.
 */
export function createAccountingStore(options: AccountingStoreOptions = {}): AccountingStore {
  const adapter = options.adapter ?? new InMemoryAdapter();
  const reporting = adapter.reporting ?? createInMemoryReportingPersistenceAdapter();
  const jurisdictionPacks = adapter.jurisdictionPacks ?? createInMemoryJurisdictionPackPersistenceAdapter();

  const projectJournalBatch = async (
    result: JournalPostingCommitResult,
  ): Promise<GeneralLedgerProjectionCommitResult> => {
    const firstJournal = result.journals[0];
    if (firstJournal === undefined) {
      throw new GeneralLedgerValidationError([{
        code: "required",
        path: "journals",
        message: "A journal commit result must contain at least one posted journal to project.",
      }]);
    }
    const bookId = firstJournal.bookId;
    const sourceRevision = await adapter.journals.getRevision(bookId);
    const history = await readAllJournals(adapter, bookId);
    const revisionAfterRead = await adapter.journals.getRevision(bookId);
    if (sourceRevision !== revisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history changed while the General Ledger projection was being prepared.", {
        bookId,
        sourceRevision,
        revisionAfterRead,
      });
    }
    const batch = prepareGeneralLedgerProjectionBatch(result, history);
    return commitGeneralLedgerProjectionBatch(batch, adapter.generalLedger);
  };

  const rebuildGeneralLedger = async (
    bookId: LedgerBookId,
  ): Promise<GeneralLedgerRebuildResult> => {
    const sourceRevision = await adapter.journals.getRevision(bookId);
    const projectionRevision = await adapter.generalLedger.getProjectionRevision(bookId);
    const history = await readAllJournals(adapter, bookId);
    const revisionAfterRead = await adapter.journals.getRevision(bookId);
    if (sourceRevision !== revisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history changed while the General Ledger rebuild was being prepared.", {
        bookId,
        sourceRevision,
        revisionAfterRead,
      });
    }
    const rebuild = prepareGeneralLedgerRebuild(history, bookId, sourceRevision);
    return adapter.generalLedger.replaceProjection({
      rebuild,
      expectedProjectionRevision: projectionRevision,
    });
  };

  const getAccountBalance = async (
    input: GeneralLedgerAccountBalanceQuery,
  ): Promise<LedgerAccountBalance> => {
    const bookId = input.context.ledgerBook.id;
    const [journalRevision, projectionRevision] = await Promise.all([
      adapter.journals.getRevision(bookId),
      adapter.generalLedger.getProjectionRevision(bookId),
    ]);
    const [journalHistory, allPostings] = await Promise.all([
      readAllJournals(adapter, bookId),
      readAllPostings(adapter, { bookId }),
    ]);
    const [journalRevisionAfterRead, projectionRevisionAfterRead] = await Promise.all([
      adapter.journals.getRevision(bookId),
      adapter.generalLedger.getProjectionRevision(bookId),
    ]);
    if (journalRevision !== journalRevisionAfterRead ||
        projectionRevision !== projectionRevisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history or General Ledger changed while the account balance history was being read.", {
        bookId,
        journalRevision,
        journalRevisionAfterRead,
        projectionRevision,
        projectionRevisionAfterRead,
      });
    }
    assertGeneralLedgerProjectionComplete(bookId, journalHistory, allPostings);
    const selectedPostings = allPostings.filter((posting) =>
      posting.accountId === input.accountId &&
      (input.accountingPeriodId === undefined || posting.accountingPeriodId === input.accountingPeriodId) &&
      (input.accountingDateFromInclusive === undefined ||
        posting.accountingDate >= input.accountingDateFromInclusive) &&
      (input.accountingDateToExclusive === undefined ||
        posting.accountingDate < input.accountingDateToExclusive) &&
      (input.dimensionFilters === undefined || input.dimensionFilters.every((filter) =>
        posting.dimensions.some((assignment) =>
          assignment.dimensionId === filter.dimensionId && assignment.valueCode === filter.valueCode))));
    return calculateAccountBalance(
      selectedPostings,
      input.context.ledgerBook.functionalCurrencyCode,
    );
  };

  const queryTrialBalance = async (
    input: TrialBalanceQuery,
  ): Promise<TrialBalance> => {
    const bookId = input.context.ledgerBook.id;
    const [journalRevision, projectionRevision] = await Promise.all([
      adapter.journals.getRevision(bookId),
      adapter.generalLedger.getProjectionRevision(bookId),
    ]);
    const [journalHistory, postings] = await Promise.all([
      readAllJournals(adapter, bookId),
      readAllPostings(adapter, { bookId }),
    ]);
    const [journalRevisionAfterRead, projectionRevisionAfterRead] = await Promise.all([
      adapter.journals.getRevision(bookId),
      adapter.generalLedger.getProjectionRevision(bookId),
    ]);
    if (journalRevision !== journalRevisionAfterRead ||
        projectionRevision !== projectionRevisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history or General Ledger changed while the Trial Balance history was being read.", {
        bookId,
        journalRevision,
        journalRevisionAfterRead,
        projectionRevision,
        projectionRevisionAfterRead,
      });
    }
    assertGeneralLedgerProjectionComplete(bookId, journalHistory, postings);
    return calculateTrialBalance({ ...input, postings });
  };

  return Object.freeze({
    adapter,
    reporting,
    jurisdictionPacks,
    journals: adapter.journals,
    generalLedger: adapter.generalLedger,
    periods: adapter.periods,
    projectJournalBatch,
    rebuildGeneralLedger,
    getAccountBalance,
    queryTrialBalance,
  });
}

function assertGeneralLedgerProjectionComplete(
  bookId: LedgerBookId,
  journalHistory: readonly JournalEntry[],
  postings: readonly GeneralLedgerPosting[],
): void {
  const expected = new Map<string, { readonly journal: JournalEntry; readonly line: JournalEntry["lines"][number] }>();
  const journalsById = new Map(journalHistory.map((journal) => [journal.id, journal] as const));
  for (const journal of journalHistory) {
    if (journal.bookId !== bookId) {
      throw new AccountingPersistenceConflictError("Journal repository returned a journal from another ledger book.", {
        expectedBookId: bookId,
        journalId: journal.id,
        actualBookId: journal.bookId,
      });
    }
    if (journal.status !== "posted" && journal.status !== "reversed") continue;
    if (journal.posting === undefined) {
      throw new AccountingPersistenceConflictError("Posted journal history is missing posting metadata.", {
        bookId,
        journalId: journal.id,
      });
    }
    for (const line of journal.lines) {
      const key = ledgerSourceKey(journal.id, line.id);
      if (expected.has(key)) {
        throw new AccountingPersistenceConflictError("Journal history contains a duplicate posted journal-line identity.", {
          bookId,
          journalId: journal.id,
          journalLineId: line.id,
        });
      }
      expected.set(key, { journal, line });
    }
  }

  const actual = new Set<string>();
  for (const posting of postings) {
    const key = ledgerSourceKey(posting.journalId, posting.journalLineId);
    const source = expected.get(key);
    if (posting.bookId !== bookId || source === undefined || actual.has(key)) {
      throw new AccountingPersistenceConflictError("General Ledger contains an orphan, duplicate, or cross-book posting.", {
        bookId,
        journalId: posting.journalId,
        journalLineId: posting.journalLineId,
        postingBookId: posting.bookId,
      });
    }
    actual.add(key);
    const { journal, line } = source;
    const journalPosting = journal.posting;
    if (posting.journalType === "reversal") {
      const original = posting.reversalOfJournalId === undefined
        ? undefined
        : journalsById.get(posting.reversalOfJournalId);
      if (original === undefined ||
          original.status !== "reversed" ||
          original.reversedByJournalId !== posting.journalId) {
        throw new AccountingPersistenceConflictError("A reversal ledger posting must link to its current reversed original journal snapshot.", {
          bookId,
          journalId: posting.journalId,
          originalJournalId: posting.reversalOfJournalId,
        });
      }
    }
    if (journalPosting === undefined ||
        !(line.amount instanceof MajikMoney) ||
        !(posting.amount instanceof MajikMoney) ||
        posting.id.journalId !== posting.journalId ||
        posting.id.journalLineId !== posting.journalLineId ||
        posting.entityId !== journal.entityId ||
        posting.accountingBasisId !== journal.accountingBasisId ||
        posting.accountingPeriodId !== journal.accountingPeriodId ||
        posting.chartOfAccountsId !== journal.chartOfAccountsId ||
        posting.accountId !== line.accountId ||
        posting.lineNumber !== line.lineNumber ||
        posting.side !== line.side ||
        posting.description !== line.description ||
        posting.accountingDate !== journal.accountingDate ||
        posting.journalType !== journal.journalType ||
        posting.reversalOfJournalId !== journal.reversalOfJournalId ||
        posting.currencyCode !== line.amount.currency.code ||
        posting.amount.currency.code !== line.amount.currency.code ||
        posting.amount.toMinorBigInt() !== line.amount.toMinorBigInt() ||
        posting.sourceJournalBatchId !== journalPosting.batchId ||
        posting.sourceJournalRequestFingerprint !== journalPosting.requestFingerprint ||
        posting.postedAt !== journalPosting.postedAt ||
        posting.postedBy.id !== journalPosting.postedBy.id ||
        posting.postedBy.kind !== journalPosting.postedBy.kind ||
        posting.postedBy.displayName !== journalPosting.postedBy.displayName ||
        !sameDimensionAssignments(posting.dimensions, line.dimensions ?? [])) {
      throw new AccountingPersistenceConflictError("General Ledger posting does not match its authoritative posted journal line.", {
        bookId,
        journalId: journal.id,
        journalLineId: line.id,
      });
    }
  }

  if (actual.size !== expected.size) {
    throw new AccountingPersistenceConflictError("General Ledger projection is incomplete; every posted journal line must have exactly one ledger posting.", {
      bookId,
      expectedPostingCount: expected.size,
      actualPostingCount: actual.size,
    });
  }
}

function ledgerSourceKey(journalId: string, journalLineId: string): string {
  return journalId + "\u0000" + journalLineId;
}

function sameDimensionAssignments(
  left: GeneralLedgerPosting["dimensions"],
  right: NonNullable<JournalEntry["lines"][number]["dimensions"]>,
): boolean {
  return left.length === right.length && left.every((assignment, index) => {
    const expected = right[index];
    return expected !== undefined &&
      assignment.dimensionId === expected.dimensionId &&
      assignment.valueCode === expected.valueCode &&
      assignment.valueLabel === expected.valueLabel;
  });
}

async function readAllJournals(
  adapter: AccountingPersistenceAdapter,
  bookId: LedgerBookId,
): Promise<readonly JournalEntry[]> {
  const items: JournalEntry[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingPage<JournalEntry> = await adapter.journals.queryJournals({
      bookId,
      limit: STORE_PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > MAX_STORE_JOURNAL_HISTORY) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "journalHistory",
        message: `Full General Ledger projection history may contain at most ${MAX_STORE_JOURNAL_HISTORY} journals per store operation.`,
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

async function readAllPostings(
  adapter: AccountingPersistenceAdapter,
  filter: Omit<GeneralLedgerQueryFilter, "limit" | "cursor">,
): Promise<readonly GeneralLedgerPosting[]> {
  const items: GeneralLedgerPosting[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingPage<GeneralLedgerPosting> = await adapter.generalLedger.queryPostings({
      ...filter,
      limit: STORE_PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > MAX_STORE_LEDGER_POSTINGS) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "generalLedgerHistory",
        message: `Trial Balance history may contain at most ${MAX_STORE_LEDGER_POSTINGS} postings per store operation.`,
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

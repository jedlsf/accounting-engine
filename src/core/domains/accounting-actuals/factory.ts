import { AccountingConflictError } from "../common/errors.js";
import { isValidAccountingDate } from "../common/validation.js";
import { prepareGeneralLedgerRebuild } from "../general-ledger/projection.js";
import { calculateTrialBalance } from "../trial-balance/calculation.js";
import { AccountingActualsValidationError } from "./errors.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { JournalEntry } from "../journal-accounting/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { AccountingActualsQuery, AccountingActualsSnapshot } from "./types.js";
import { ACCOUNTING_ACTUALS_LIMITS } from "./types.js";
import { AccountingStore } from "../../persistence/index.js";


/** Minimal paginated read contract consumed from the persistence/application boundary. */
interface AccountingActualsPage<T> {
  readonly items: readonly T[];
  readonly nextCursor?: string;
}

/** Narrow read-only port; the domain does not depend on a persistence implementation. */
interface AccountingActualsStore {
  readonly journals: {
    getRevision(bookId: AccountingActualsSnapshot["bookId"]): Promise<number>;
    queryJournals(filter: {
      readonly bookId: AccountingActualsSnapshot["bookId"];
      readonly limit?: number;
      readonly cursor?: string;
    }): Promise<AccountingActualsPage<JournalEntry>>;
  };
  readonly generalLedger: {
    getProjectionRevision(bookId: AccountingActualsSnapshot["bookId"]): Promise<number>;
    queryPostings(filter: {
      readonly bookId: AccountingActualsSnapshot["bookId"];
      readonly limit?: number;
      readonly cursor?: string;
    }): Promise<AccountingActualsPage<GeneralLedgerPosting>>;
  };
}

/**
 * Reads a consistent, complete posted-actuals snapshot from an Accounting Store.
 *
 * The operation reads complete journal and General Ledger histories under stable
 * source/projection revisions, rebuilds the expected projection in memory, and
 * rejects missing, orphaned, duplicated, or mismatched ledger facts.
 *
 * @param store Provider-neutral Accounting Store.
 * @param query Explicit context, chart, as-of date, and Trial Balance stage.
 * @returns Frozen actuals with exact Trial Balance amounts and source lineage.
 * @throws AccountingActualsValidationError If the requested scope is invalid or exceeds bounds.
 * @throws AccountingConflictError If the read changes during pagination or the ledger differs from journals.
 */
export async function readAccountingActuals(
  store: AccountingActualsStore,
  query: AccountingActualsQuery,
): Promise<AccountingActualsSnapshot> {
  const inputIssues: AccountingValidationIssue[] = [];
  if (!isValidAccountingDate(query.asOfDate)) {
    inputIssues.push({
      code: "invalid-format",
      path: "asOfDate",
      message: "Accounting Actuals requires a valid explicit as-of date.",
    });
  } else if (query.asOfDate < query.context.accountingPeriod.startDateInclusive ||
      query.asOfDate >= query.context.accountingPeriod.endDateExclusive) {
    inputIssues.push({
      code: "out-of-range",
      path: "asOfDate",
      message: "As-of date must fall inside the explicitly selected accounting period.",
    });
  }
  if (!["unadjusted", "adjusted", "post-closing"].includes(query.stage)) {
    inputIssues.push({
      code: "unsupported-value",
      path: "stage",
      message: "Accounting Actuals stage must be unadjusted, adjusted, or post-closing.",
    });
  }
  if (query.chart.bookId !== query.context.ledgerBook.id) {
    inputIssues.push({
      code: "inconsistent",
      path: "chart.bookId",
      message: "Chart version must belong to the explicitly selected ledger book.",
    });
  }
  if (inputIssues.length > 0) throw new AccountingActualsValidationError(inputIssues);

  const bookId = query.context.ledgerBook.id;
  const [sourceHistoryRevision, projectionRevision] = await Promise.all([
    store.journals.getRevision(bookId),
    store.generalLedger.getProjectionRevision(bookId),
  ]);
  const [journals, persistedPostings] = await Promise.all([
    readJournalHistory(store, bookId),
    readLedgerHistory(store, bookId),
  ]);
  const [sourceHistoryRevisionAfterRead, projectionRevisionAfterRead] = await Promise.all([
    store.journals.getRevision(bookId),
    store.generalLedger.getProjectionRevision(bookId),
  ]);
  if (sourceHistoryRevision !== sourceHistoryRevisionAfterRead ||
      projectionRevision !== projectionRevisionAfterRead) {
    throw new AccountingConflictError(
      "Journal history or General Ledger changed while Accounting Actuals were being read.",
      {
        bookId,
        sourceHistoryRevision,
        sourceHistoryRevisionAfterRead,
        projectionRevision,
        projectionRevisionAfterRead,
      },
    );
  }

  const rebuild = prepareGeneralLedgerRebuild(journals, bookId, sourceHistoryRevision);
  assertProjectionMatches(rebuild.postings, persistedPostings, bookId);
  const trialBalance = calculateTrialBalance({
    context: query.context,
    chart: query.chart,
    asOfDate: query.asOfDate,
    stage: query.stage,
    includeZeroBalances: true,
    postings: rebuild.postings,
  });
  const asOfPostings = rebuild.postings.filter((posting) => posting.accountingDate <= query.asOfDate);
  return Object.freeze({
    entityId: query.context.entity.id,
    bookId,
    accountingBasisId: query.context.accountingBasis.id,
    accountingPeriodId: query.context.accountingPeriod.id,
    periodStartDateInclusive: query.context.accountingPeriod.startDateInclusive,
    periodEndDateExclusive: query.context.accountingPeriod.endDateExclusive,
    asOfDate: query.asOfDate,
    stage: query.stage,
    chartOfAccounts: Object.freeze({ id: query.chart.id, version: query.chart.version }),
    trialBalance,
    postings: Object.freeze(asOfPostings),
    sourceHistoryRevision,
    projectionRevision,
    sourceHistoryFingerprint: rebuild.sourceHistoryFingerprint,
    complete: true,
    reconciliationStatus: "reconciled",
  });
}

async function readJournalHistory(
  store: AccountingStore,
  bookId: AccountingActualsSnapshot["bookId"],
): Promise<readonly JournalEntry[]> {
  const items: JournalEntry[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingActualsPage<JournalEntry> = await store.journals.queryJournals({
      bookId,
      limit: ACCOUNTING_ACTUALS_LIMITS.pageSize,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > ACCOUNTING_ACTUALS_LIMITS.maxJournalSnapshots) {
      throw new AccountingActualsValidationError([{
        code: "resource-limit",
        path: "journalHistory",
        message: "Accounting Actuals exceeds the maximum journal-history size.",
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

async function readLedgerHistory(
  store: AccountingStore,
  bookId: AccountingActualsSnapshot["bookId"],
): Promise<readonly GeneralLedgerPosting[]> {
  const items: GeneralLedgerPosting[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingActualsPage<GeneralLedgerPosting> = await store.generalLedger.queryPostings({
      bookId,
      limit: ACCOUNTING_ACTUALS_LIMITS.pageSize,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > ACCOUNTING_ACTUALS_LIMITS.maxLedgerPostings) {
      throw new AccountingActualsValidationError([{
        code: "resource-limit",
        path: "generalLedgerHistory",
        message: "Accounting Actuals exceeds the maximum General Ledger history size.",
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

function assertProjectionMatches(
  expected: readonly GeneralLedgerPosting[],
  actual: readonly GeneralLedgerPosting[],
  bookId: AccountingActualsSnapshot["bookId"],
): void {
  if (expected.length !== actual.length) {
    throw new AccountingConflictError(
      "General Ledger is incomplete relative to authoritative posted journal history.",
      { bookId, expectedPostingCount: expected.length, actualPostingCount: actual.length },
    );
  }
  const bySource = new Map(actual.map((posting) => [
    `${posting.journalId}\u0000${posting.journalLineId}`,
    posting,
  ]));
  if (bySource.size !== actual.length) {
    throw new AccountingConflictError("General Ledger contains duplicate journal-line identities.", { bookId });
  }
  for (const expectedPosting of expected) {
    const key = `${expectedPosting.journalId}\u0000${expectedPosting.journalLineId}`;
    const actualPosting = bySource.get(key);
    if (actualPosting === undefined || postingSignature(expectedPosting) !== postingSignature(actualPosting)) {
      throw new AccountingConflictError(
        "General Ledger posting does not match its authoritative posted journal line.",
        { bookId, journalId: expectedPosting.journalId, journalLineId: expectedPosting.journalLineId },
      );
    }
  }
}

function postingSignature(posting: GeneralLedgerPosting): string {
  return JSON.stringify({
    id: posting.id,
    entityId: posting.entityId,
    bookId: posting.bookId,
    accountingBasisId: posting.accountingBasisId,
    accountingPeriodId: posting.accountingPeriodId,
    chartOfAccountsId: posting.chartOfAccountsId,
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    journalType: posting.journalType,
    reversalOfJournalId: posting.reversalOfJournalId ?? null,
    effectiveJournalType: posting.effectiveJournalType,
    accountingDate: posting.accountingDate,
    accountId: posting.accountId,
    lineNumber: posting.lineNumber,
    side: posting.side,
    amountMinorUnits: posting.amount.toMinorString(),
    currencyCode: posting.currencyCode,
    description: posting.description ?? null,
    dimensions: posting.dimensions,
    sourceJournalBatchId: posting.sourceJournalBatchId,
    sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
    postedAt: posting.postedAt,
    postedBy: posting.postedBy,
  });
}

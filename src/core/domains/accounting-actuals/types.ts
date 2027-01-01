import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { AccountingDate } from "../common/types.js";
import type {
  AccountingContext,
  AccountingEntityId,
  AccountingBasisId,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { ChartOfAccountsDefinition } from "../chart-of-accounts/types.js";
import type { TrialBalance, TrialBalanceStage } from "../trial-balance/types.js";

/** Reproducible, complete posted-actuals snapshot for one explicit book scope. */
export interface AccountingActualsSnapshot {
  /** Legal entity represented by this snapshot. */
  readonly entityId: AccountingEntityId;
  /** Ledger book represented by this snapshot. */
  readonly bookId: LedgerBookId;
  /** Accounting basis represented by this snapshot. */
  readonly accountingBasisId: AccountingBasisId;
  /** Explicit accounting period represented by the balance projection. */
  readonly accountingPeriodId: AccountingContext["accountingPeriod"]["id"];
  /** Inclusive start of the selected accounting period. */
  readonly periodStartDateInclusive: AccountingDate;
  /** Exclusive end of the selected accounting period. */
  readonly periodEndDateExclusive: AccountingDate;
  /** Explicit as-of date; no current-date default is applied. */
  readonly asOfDate: AccountingDate;
  /** Unadjusted, adjusted, or post-closing actuals stage. */
  readonly stage: TrialBalanceStage;
  /** Exact chart version used for the balances. */
  readonly chartOfAccounts: Pick<ChartOfAccountsDefinition, "id" | "version">;
  /** Complete Trial Balance, including zero-balance postable accounts. */
  readonly trialBalance: TrialBalance;
  /** Posted ledger facts through the as-of date, retaining reversal and source lineage. */
  readonly postings: readonly GeneralLedgerPosting[];
  /** Journal history revision captured for the snapshot. */
  readonly sourceHistoryRevision: number;
  /** Derived General Ledger projection revision captured for the snapshot. */
  readonly projectionRevision: number;
  /** Stable canonical source-history payload; not a cryptographic digest. */
  readonly sourceHistoryFingerprint: string;
  /** True only after source journal history and the General Ledger projection matched exactly. */
  readonly complete: true;
  /** Reconciliation result between authoritative posted journal lines and the projection. */
  readonly reconciliationStatus: "reconciled";
}

/** Explicit scope required to read Accounting Actuals; no filters or defaults are accepted. */
export interface AccountingActualsQuery {
  /** Fully resolved entity, book, accounting basis, and period context. */
  readonly context: AccountingContext;
  /** Exact chart version applicable to the selected period. */
  readonly chart: ChartOfAccountsDefinition;
  /** Inclusive as-of date within the selected accounting period. */
  readonly asOfDate: AccountingDate;
  /** Explicit Trial Balance stage. */
  readonly stage: TrialBalanceStage;
}

/** Resource bounds applied while reading complete journal and ledger histories. */
export const ACCOUNTING_ACTUALS_LIMITS = Object.freeze({
  /** Maximum authoritative journal snapshots read in one query. */
  maxJournalSnapshots: 500_000,
  /** Maximum General Ledger postings read in one query. */
  maxLedgerPostings: 1_000_000,
  /** Page size used for stable repository reads. */
  pageSize: 500,
});

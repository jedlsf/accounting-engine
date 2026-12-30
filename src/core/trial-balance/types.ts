import type { MajikMoney } from "@thezelijah/majik-money";
import type {
  AccountingDate,
  AccountingCurrencyCode,
} from "../common/types.js";
import type {
  AccountingDimensionAssignment,
  AccountingDimensionId,
  AccountingPeriodId,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { AccountingContext } from "../accounting-foundations/types.js";
import type { ChartOfAccountsDefinition, AccountDefinition } from "../chart-of-accounts/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";

/** Accounting stage represented by a Trial Balance projection. */
export type TrialBalanceStage = "unadjusted" | "adjusted" | "post-closing";

/** One optional dimension value in a grouped Trial Balance row. */
export interface TrialBalanceDimensionValue {
  /** Dimension definition represented by this grouping column. */
  readonly dimensionId: AccountingDimensionId;
  /** Selected value code; null represents an unassigned dimension. */
  readonly valueCode: string | null;
  /** Display label copied from the matching ledger assignment, when present. */
  readonly valueLabel?: string;
}

/** Scope metadata retained so downstream reports can detect partial Trial Balance inputs. */
export interface TrialBalanceQueryScope {
  /** True when the caller restricted the calculation to explicit account IDs. */
  readonly accountFilterApplied: boolean;
  /** Number of dimension predicates applied to the calculation. */
  readonly dimensionFilterCount: number;
  /** Dimensions used to group output rows; grouping does not reduce source coverage. */
  readonly groupByDimensionIds: readonly AccountingDimensionId[];
  /** Whether postable accounts with no included activity were added as zero rows. */
  readonly includeZeroBalances: boolean;
}

/** Input for a deterministic Trial Balance calculation. */
export interface TrialBalanceQuery {
  /** Fully resolved accounting context for the selected book and period. */
  readonly context: AccountingContext;
  /** Chart version applicable to the selected reporting period. */
  readonly chart: ChartOfAccountsDefinition;
  /** Inclusive date through which current-period activity is included. */
  readonly asOfDate: AccountingDate;
  /** Unadjusted, adjusted, or post-closing balance stage. */
  readonly stage: TrialBalanceStage;
  /** Optional account restriction. */
  readonly accountIds?: readonly AccountDefinition["id"][];
  /** Every assignment must match for a posting to be included. */
  readonly dimensionFilters?: readonly AccountingDimensionAssignment[];
  /** Dimensions to split each account row by; missing assignments form an unassigned bucket. */
  readonly groupByDimensionIds?: readonly AccountingDimensionId[];
  /** Include accounts with no activity/balance; defaults to false. */
  readonly includeZeroBalances?: boolean;
}

/** Complete inputs for the pure Trial Balance calculation, including source ledger history. */
export interface TrialBalanceCalculationInput extends TrialBalanceQuery {
  /** Complete relevant ledger history from the book, including pre-period postings. */
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Account-level Trial Balance row with opening, movement, and ending positions. */
export interface TrialBalanceRow {
  /** Account identifier from the selected chart. */
  readonly accountId: AccountDefinition["id"];
  /** Account code in the selected chart. */
  readonly accountCode: string;
  /** Account name in the selected chart. */
  readonly accountName: string;
  /** Account type from the selected chart. */
  readonly accountType: AccountDefinition["accountType"];
  /** Normal balance from the selected chart; presentation does not change the computed side. */
  readonly normalBalance: AccountDefinition["normalBalance"];
  /** Selected dimension grouping values; empty when no dimension grouping is requested. */
  readonly dimensions: readonly TrialBalanceDimensionValue[];
  /** Net opening debit balance before the selected period. */
  readonly openingDebitBalance: MajikMoney;
  /** Net opening credit balance before the selected period. */
  readonly openingCreditBalance: MajikMoney;
  /** Debit movements within the selected period through asOfDate. */
  readonly periodDebitMovements: MajikMoney;
  /** Credit movements within the selected period through asOfDate. */
  readonly periodCreditMovements: MajikMoney;
  /** Ending debit balance at asOfDate. */
  readonly debitBalance: MajikMoney;
  /** Ending credit balance at asOfDate. */
  readonly creditBalance: MajikMoney;
  /** Signed exact minor-unit ending position: debit minus credit. */
  readonly netBalanceMinorUnits: string;
}

/** Immutable Trial Balance projection for one book, period, stage, and date. */
export interface TrialBalance {
  /** Ledger book represented by this Trial Balance. */
  readonly bookId: LedgerBookId;
  /** Accounting period represented by this Trial Balance. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** First included current-period date. */
  readonly periodStartDateInclusive: AccountingDate;
  /** Exclusive end date of the accounting period. */
  readonly periodEndDateExclusive: AccountingDate;
  /** Last included current-period date. */
  readonly asOfDate: AccountingDate;
  /** Trial Balance stage used for classification. */
  readonly stage: TrialBalanceStage;
  /** Functional currency of the ledger book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Deterministically ordered account/dimension rows. */
  readonly rows: readonly TrialBalanceRow[];
  /** Sum of all ending debit balances. */
  readonly totalDebitBalance: MajikMoney;
  /** Sum of all ending credit balances. */
  readonly totalCreditBalance: MajikMoney;
  /** True only when debit and credit ending totals are exactly equal. */
  readonly balanced: boolean;
  /** Number of source General Ledger postings included in this projection. */
  readonly includedPostingCount: number;
  /** Immutable query options required to assess whether the result is complete for reporting. */
  readonly queryScope: TrialBalanceQueryScope;
}

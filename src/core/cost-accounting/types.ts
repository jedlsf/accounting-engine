import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Explicit accounting classification for posted cost accounts. */
export type CostAccountCategory = "direct" | "indirect" | "fixed" | "variable" | "cost-of-sales" | "work-in-progress" | "other";

/** Account mapping used to classify actual posted cost balances. */
export interface CostAccountClassification {
  /** Account whose posted lines are included. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Caller-selected cost category. */
  readonly category: CostAccountCategory;
  /** Debit or credit side that increases the classified cost. */
  readonly positiveSide: "debit" | "credit";
  /** Provenance for the mapping decision. */
  readonly provenance: SubledgerProvenance;
}

/** Journal-line source retained by an actual cost result. */
export interface CostSourceLine {
  readonly journalId: GeneralLedgerPosting["journalId"];
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  readonly postingBatchId: GeneralLedgerPosting["sourceJournalBatchId"];
  readonly accountingDate: AccountingDate;
  readonly side: GeneralLedgerPosting["side"];
  readonly signedAmountMinorUnits: string;
  readonly sourceFingerprint: string;
}

/** Actual posted cost total for one account and classification. */
export interface CostAccountingRow {
  readonly accountId: AccountingIdentifier<"account">;
  readonly category: CostAccountCategory;
  readonly currencyCode: GeneralLedgerPosting["currencyCode"];
  readonly signedAmountMinorUnits: string;
  readonly sources: readonly CostSourceLine[];
}

/** Complete request for an actual posted-cost report. */
export interface CostAccountingReportInput {
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  readonly classifications: readonly CostAccountClassification[];
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Actual cost report with ledger-line provenance. */
export interface CostAccountingReport {
  readonly bookId: LedgerBookId;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  readonly rows: readonly CostAccountingRow[];
}

/** Comparison of caller-supplied standard and actual costs in one currency. */
export interface CostVarianceInput {
  /** Standard or target cost obtained from a separately approved costing source. */
  readonly standardCost: MajikMoney;
  /** Actual posted cost amount obtained from the ledger-derived cost report. */
  readonly actualCost: MajikMoney;
  /** Provenance for the standard-cost source and version. */
  readonly standardCostProvenance: SubledgerProvenance;
}

/** Exact variance between actual and standard cost; positive means actual exceeds standard. */
export interface CostVariance {
  readonly currencyCode: CostVarianceInput["actualCost"]["currency"]["code"];
  readonly standardCostMinorUnits: string;
  readonly actualCostMinorUnits: string;
  readonly varianceMinorUnits: string;
  readonly standardCostProvenance: SubledgerProvenance;
}

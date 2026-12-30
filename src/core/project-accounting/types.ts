import type { AccountingDate, AccountingIdentifier, AccountingCurrencyCode } from "../common/types.js";
import type { AccountingDimensionId, AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Explicit classification for one project-account posting. */
export type ProjectAccountCategory = "revenue" | "direct-cost" | "indirect-cost" | "work-in-progress";

/** Project mapping to one controlled accounting dimension value. */
export interface AccountingProjectReference {
  /** Stable project identifier. */
  readonly id: string;
  /** Project code and name captured for accounting reports. */
  readonly code: string;
  readonly name: string;
  /** Ledger book and legal entity in which the project is tracked. */
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  /** Dimension used to associate General Ledger postings with the project. */
  readonly dimensionId: AccountingDimensionId;
  readonly dimensionValueCode: string;
  /** Optional external project-management system reference. */
  readonly sourceReference?: string;
  /** Version of the project-to-dimension mapping. */
  readonly version: number;
  /** Provenance for the mapping and its effective source. */
  readonly provenance: SubledgerProvenance;
}

/** Explicit account classification for a project financial view. */
export interface ProjectAccountClassification {
  /** GL account whose postings are included. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Project performance category for that account. */
  readonly category: ProjectAccountCategory;
  /** Debit or credit side that contributes a positive amount. */
  readonly positiveSide: "debit" | "credit";
  /** Source reference for the classification rule. */
  readonly provenance: SubledgerProvenance;
}

/** Source line retained by a project accounting view. */
export interface ProjectSourceLine {
  /** Original posted journal identity. */
  readonly journalId: GeneralLedgerPosting["journalId"];
  /** Original posted journal line identity. */
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  /** Source atomic posting batch. */
  readonly postingBatchId: GeneralLedgerPosting["sourceJournalBatchId"];
  /** Accounting date of the posting. */
  readonly accountingDate: AccountingDate;
  /** Classified account and journal side. */
  readonly accountId: AccountingIdentifier<"account">;
  readonly category: ProjectAccountCategory;
  readonly side: GeneralLedgerPosting["side"];
  /** Signed amount according to the classification's positive side. */
  readonly signedAmountMinorUnits: string;
  /** Source journal request fingerprint. */
  readonly sourceFingerprint: string;
}

/** Immutable project-level actual financial position with posting provenance. */
export interface ProjectAccountingView {
  readonly project: AccountingProjectReference;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  readonly currencyCode: AccountingCurrencyCode;
  readonly revenueMinorUnits: string;
  readonly directCostMinorUnits: string;
  readonly indirectCostMinorUnits: string;
  readonly workInProgressMinorUnits: string;
  /** Revenue less direct and indirect costs, excluding WIP. */
  readonly contributionMinorUnits: string;
  /** All included source journal lines. */
  readonly sources: readonly ProjectSourceLine[];
}

/** Complete request for a project-level actual accounting view. */
export interface ProjectAccountingViewInput {
  readonly project: AccountingProjectReference;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  /** Functional currency expected for all matching project postings, including an empty period. */
  readonly currencyCode: AccountingCurrencyCode;
  readonly classifications: readonly ProjectAccountClassification[];
  readonly postings: readonly GeneralLedgerPosting[];
}

import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingDimensionId, AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Management view category; internal classification is explicit and is not inferred from account type. */
export type ManagementAccountCategory = "revenue" | "expense" | "cost" | "asset" | "liability" | "equity" | "other";

/** Management responsibility-center kind. */
export type ManagementCenterKind = "cost" | "profit" | "responsibility";

/** Versioned management center mapping to a controlled accounting dimension value. */
export interface ManagementCenter {
  /** Stable center identifier. */
  readonly id: string;
  /** Display code and label captured for the report. */
  readonly code: string;
  readonly name: string;
  /** Type of internal accountability center. */
  readonly kind: ManagementCenterKind;
  /** Dimension assignment used to select posted ledger lines. */
  readonly dimensionId: AccountingDimensionId;
  readonly dimensionValueCode: string;
  /** Monotonic center-definition version. */
  readonly version: number;
  /** Provenance for the center mapping. */
  readonly provenance: SubledgerProvenance;
}

/** Explicit account-to-management classification and positive presentation side. */
export interface ManagementAccountClassification {
  /** Account from the selected chart version. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Management category assigned by the caller. */
  readonly category: ManagementAccountCategory;
  /** Side that contributes a positive amount to this category. */
  readonly positiveSide: "debit" | "credit";
  /** Source reference for the classification decision. */
  readonly provenance: SubledgerProvenance;
}

/** Journal-line source retained by a management accounting result. */
export interface ManagementSourceLine {
  /** Original journal identity. */
  readonly journalId: GeneralLedgerPosting["journalId"];
  /** Original journal-line identity. */
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  /** Atomic posting batch identity. */
  readonly postingBatchId: GeneralLedgerPosting["sourceJournalBatchId"];
  /** Date used for accounting-period inclusion. */
  readonly accountingDate: AccountingDate;
  /** Account and side of the original line. */
  readonly accountId: GeneralLedgerPosting["accountId"];
  readonly side: GeneralLedgerPosting["side"];
  /** Signed amount in minor units using the classification's positive side. */
  readonly signedAmountMinorUnits: string;
  /** Source journal payload fingerprint. */
  readonly sourceFingerprint: string;
}

/** One account/category row in an immutable management view. */
export interface ManagementAccountingRow {
  /** Management center represented by the row. */
  readonly center: ManagementCenter;
  /** Classified General Ledger account. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Explicit management category. */
  readonly category: ManagementAccountCategory;
  /** Functional currency of the selected ledger book. */
  readonly currencyCode: GeneralLedgerPosting["currencyCode"];
  /** Signed total in minor units; positive side follows the classification. */
  readonly signedAmountMinorUnits: string;
  /** Exact posted source lines contributing to the amount. */
  readonly sources: readonly ManagementSourceLine[];
}

/** Complete request for a provenance-preserving management view. */
export interface ManagementAccountingViewInput {
  /** Accounting context to which every source posting must belong. */
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  /** Selected fiscal window; period end is exclusive. */
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  /** Last included date inside the selected window. */
  readonly asOfDate: AccountingDate;
  /** Dimension that assigns postings to management centers. */
  readonly dimensionId: AccountingDimensionId;
  /** Explicit center definitions for dimension values. */
  readonly centers: readonly ManagementCenter[];
  /** Explicit account classification and positive-side configuration. */
  readonly classifications: readonly ManagementAccountClassification[];
  /** Complete relevant General Ledger history for the selected scope. */
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Immutable management accounting projection with traceable posting sources. */
export interface ManagementAccountingView {
  /** Selected book and reporting period. */
  readonly bookId: LedgerBookId;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  /** Deterministically ordered rows. */
  readonly rows: readonly ManagementAccountingRow[];
  /** Number of source General Ledger postings represented. */
  readonly includedPostingCount: number;
}

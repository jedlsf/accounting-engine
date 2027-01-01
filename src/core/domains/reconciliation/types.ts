import type { AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import type { AccountingCurrencyCode, AccountingDate, AccountingIdentifier, AccountingInstant } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingActualsSnapshot } from "../accounting-actuals/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { FinancialStatementMappingSet, FinancialStatementProjection, FinancialStatementType } from "../financial-reporting/types.js";
import type { AccountingSourceReference as SourceReference } from "../common/audit.js";
import type { DisclosureAssembly } from "../notes-and-disclosures/types.js";
import type { TrialBalance } from "../trial-balance/types.js";
import type { BankStatementImport } from "../cash-and-bank-accounting/types.js";
import type { OpenItemSnapshot, SubledgerControlBalance } from "../subledger-accounting/types.js";
import type { InventoryValuationSnapshot } from "../inventory-accounting/types.js";
import type { DepreciationSchedule, FixedAssetRecord } from "../fixed-asset-accounting/types.js";

/** Stable identifier for one immutable reconciliation run. */
export type ReconciliationRunId = AccountingIdentifier<"reconciliation-run">;

/** Accounting source domains accepted by the unified reconciliation workflow. */
export type ReconciliationSourceDomain =
  | "bank-statement"
  | "accounts-receivable"
  | "accounts-payable"
  | "subledger-control"
  | "fixed-assets"
  | "inventory"
  | "trial-balance"
  | "financial-reporting"
  | "external-subledger";

/** Source-side representation of the balance/control being reconciled. */
export type ReconciliationMode = "ending-balance" | "period-movement";

/** Explicit accounting scope shared by the source snapshot and verified actuals. */
export interface ReconciliationScope {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly accountingPeriodId: AccountingPeriodId;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  readonly currencyCode: AccountingCurrencyCode;
}

/** Versioned source snapshot descriptor for one reconciliation run. */
export interface ReconciliationSourceSnapshot {
  readonly id: string;
  readonly domain: ReconciliationSourceDomain;
  /** Optional external extraction adapter identity retained with the reconciliation run. */
  readonly adapter?: {
    readonly id: string;
    readonly version: string;
  };
  readonly source: AccountingSourceReference;
  readonly sourceRevision: string;
  readonly sourceFingerprint: string;
  readonly capturedAt: AccountingInstant;
  readonly complete: boolean;
}

/** Normalized debit-positive/credit-negative source item. */
export interface ReconciliationSourceItem {
  readonly id: string;
  readonly accountId: AccountingIdentifier<"account">;
  readonly accountingDate: AccountingDate;
  readonly currencyCode: AccountingCurrencyCode;
  readonly signedMinorUnits: string;
  readonly source: AccountingSourceReference;
  readonly sourceFingerprint: string;
  /** Exact caller-supplied match key; never inferred from narrative or amount. */
  readonly matchingReference?: string;
}

/** Explicit external matching key associated with one immutable ledger journal line. */
export interface ReconciliationLedgerMatchingReference {
  readonly journalId: GeneralLedgerPosting["journalId"];
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  readonly matchingReference: string;
}

/** Complete input to one immutable reconciliation run. */
export interface ReconciliationRunInput {
  readonly id: ReconciliationRunId;
  readonly version: number;
  readonly scope: ReconciliationScope;
  readonly mode: ReconciliationMode;
  readonly sourceSnapshot: ReconciliationSourceSnapshot;
  readonly sourceItems: readonly ReconciliationSourceItem[];
  /** This must be produced by readAccountingActuals; it is not a caller-set completeness flag. */
  readonly ledgerHistory: AccountingActualsSnapshot;
  readonly ledgerMatchingReferences?: readonly ReconciliationLedgerMatchingReference[];
  readonly audit: AccountingAuditMetadata;
}

/** Plain immutable ledger line retained in a reconciliation result. */
export interface ReconciliationLedgerLine {
  readonly journalId: GeneralLedgerPosting["journalId"];
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  readonly postingBatchId: GeneralLedgerPosting["sourceJournalBatchId"];
  readonly accountId: GeneralLedgerPosting["accountId"];
  readonly accountingDate: AccountingDate;
  readonly currencyCode: AccountingCurrencyCode;
  readonly signedMinorUnits: string;
  readonly sourceFingerprint: string;
  readonly matchingReference?: string;
}

/** Account-level exact amount comparison. */
export interface ReconciliationAccountResult {
  readonly accountId: AccountingIdentifier<"account">;
  readonly currencyCode: AccountingCurrencyCode;
  readonly sourceMinorUnits: string;
  readonly ledgerMinorUnits: string;
  readonly varianceMinorUnits: string;
  readonly status: "reconciled" | "out-of-balance";
  readonly sourceItemCount: number;
  readonly ledgerLineCount: number;
}

/** One deterministic one-to-one match between a source item and a GL line. */
export interface ReconciliationMatch {
  readonly sourceItemId: string;
  readonly journalId: GeneralLedgerPosting["journalId"];
  readonly journalLineId: GeneralLedgerPosting["journalLineId"];
  readonly matchingReference: string;
}

/** Machine-readable issue that requires reconciliation review. */
export interface ReconciliationException {
  readonly code:
    | "source-without-ledger-match"
    | "ledger-without-source-match"
    | "ambiguous-matching-reference"
    | "matching-reference-value-mismatch";
  readonly sourceItemId?: string;
  readonly journalId?: GeneralLedgerPosting["journalId"];
  readonly journalLineId?: GeneralLedgerPosting["journalLineId"];
  readonly matchingReference: string;
  readonly message: string;
}

/** Overall workflow state; no automatic adjustment or posting is implied. */
export type ReconciliationRunStatus = "reconciled" | "out-of-balance" | "requires-review" | "incomplete";

/** Counts retained by a reconciliation run. */
export interface ReconciliationRunSummary {
  readonly sourceItemCount: number;
  readonly ledgerLineCount: number;
  readonly matchedCount: number;
  readonly accountCount: number;
  readonly exceptionCount: number;
  readonly matchingAssessment: "not-requested" | "performed";
}

/** Immutable reconciliation run, retaining both source snapshots and every exception. */
export interface ReconciliationRun {
  readonly id: ReconciliationRunId;
  readonly version: number;
  readonly scope: ReconciliationScope;
  readonly mode: ReconciliationMode;
  readonly sourceSnapshot: ReconciliationSourceSnapshot;
  readonly sourceItems: readonly ReconciliationSourceItem[];
  readonly ledgerLines: readonly ReconciliationLedgerLine[];
  readonly matches: readonly ReconciliationMatch[];
  readonly accounts: readonly ReconciliationAccountResult[];
  readonly exceptions: readonly ReconciliationException[];
  readonly status: ReconciliationRunStatus;
  readonly inputComplete: boolean;
  readonly summary: ReconciliationRunSummary;
  readonly ledgerHistory: Pick<AccountingActualsSnapshot, "sourceHistoryRevision" | "projectionRevision" | "sourceHistoryFingerprint" | "complete" | "reconciliationStatus" | "stage" | "chartOfAccounts">;
  readonly audit: AccountingAuditMetadata;
}

/** One statement-line discrepancy from a Trial Balance comparison. */
export interface FinancialStatementLineVariance {
  readonly statementType: FinancialStatementType;
  readonly lineId: string;
  readonly lineCode: string;
  /** Null when one or more mapped source accounts are absent from the full Trial Balance. */
  readonly expectedMinorUnits: string | null;
  readonly actualMinorUnits: string;
  /** Null when the expected value cannot be fully recomputed. */
  readonly varianceMinorUnits: string | null;
  /** Missing chart accounts that prevented a complete recomputation. */
  readonly missingAccountIds?: readonly AccountingIdentifier<"account">[];
}

/** Statement-level reconciliation status; externally sourced detail stays unassessed. */
export interface FinancialStatementColumnReconciliation {
  readonly status: "reconciled" | "out-of-balance" | "partially-reconciled";
  readonly comparedLineCount: number;
  readonly unassessedLineCount: number;
  readonly variances: readonly FinancialStatementLineVariance[];
}

/** Existing first-party source snapshots accepted by the normalization adapters. */
export type BankStatementReconciliationSource = BankStatementImport;
export type OpenItemReconciliationSource = OpenItemSnapshot<"accounts-receivable"> | OpenItemSnapshot<"accounts-payable">;
export type TrialBalanceReconciliationSource = TrialBalance;
export type InventoryReconciliationSource = InventoryValuationSnapshot;
export interface FixedAssetReconciliationSource {
  readonly asset: FixedAssetRecord;
  readonly depreciationSchedule?: DepreciationSchedule;
  readonly asOfDate: AccountingDate;
}
export type ReconciliationStatementSource = FinancialStatementProjection;
export type ReconciliationMappingSource = FinancialStatementMappingSet;
export type ReconciliationDisclosureSource = DisclosureAssembly;
export type ReconciliationSubledgerControlSource = SubledgerControlBalance;
export type ReconciliationSourceRecordReference = SourceReference;

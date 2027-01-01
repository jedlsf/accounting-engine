import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingActorReference, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingInstant, AccountingCurrencyCode, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { JournalEntryId, JournalLineId, JournalPostingBatchId } from "../journal-accounting/types.js";

/** Accounting domains that can produce subledger facts or management projections. */
export type AccountingSubledgerDomain =
  | "accounts-receivable"
  | "accounts-payable"
  | "cash-and-bank-accounting"
  | "fixed-asset-accounting"
  | "inventory-accounting"
  | "revenue-recognition"
  | "expense-accounting"
  | "management-accounting"
  | "cost-accounting"
  | "project-accounting"
  | "foreign-currency-accounting"
  | "lease-accounting"
  | "financial-instrument-accounting"
  | "tax-accounting"
  | "intercompany-accounting"
  | "consolidation-accounting"
  | "fund-accounting"
  | "nonprofit-accounting"
  | "cooperative-accounting"
  | "government-accounting"
  | "specialized-industry-accounting";

/** Immutable provenance for one source-owned record or event captured by an accounting subledger. */
export interface SubledgerProvenance {
  /** Stable reference to the application or external system that owns the source record. */
  readonly source: AccountingSourceReference;
  /** Stable identifier of the captured source record. */
  readonly recordId: string;
  /** Positive source version or snapshot sequence. */
  readonly recordVersion: number;
  /** Stable event identifier used for retry and duplicate detection. */
  readonly eventId: string;
  /** Caller-computed fingerprint of the captured source payload. */
  readonly sourceFingerprint: string;
  /** RFC 3339 capture timestamp with an explicit timezone. */
  readonly capturedAt: AccountingInstant;
  /** Actor or integration that captured the source record. */
  readonly capturedBy: AccountingActorReference;
  /** Optional correlation identifier shared by related source events. */
  readonly correlationId?: string;
}

/** Signed source-side balance for one subledger control account at a stated date. */
export interface SubledgerControlBalance {
  /** Subledger whose balance is being reconciled. */
  readonly domain: AccountingSubledgerDomain;
  /** Ledger book in which the control account is maintained. */
  readonly bookId: LedgerBookId;
  /** Legal entity owning the book. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** General Ledger account configured as this subledger's control account. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** Functional currency of the selected ledger book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Inclusive date through which the subledger balance was calculated. */
  readonly asOfDate: AccountingDate;
  /** Signed debit-positive/credit-negative balance in exact minor units. */
  readonly balanceMinorUnits: string;
  /** Number of source records contributing to the position. */
  readonly sourceRecordCount: number;
  /** Stable fingerprint of the complete source snapshot used for the balance. */
  readonly sourceFingerprint: string;
  /** Source records retained to explain the aggregate balance. */
  readonly sourceReferences: readonly SubledgerProvenance[];
}

/** Source journal line identity retained by a subledger posting link. */
export interface SubledgerJournalLineReference {
  /** Posted journal aggregate that owns the accounting fact. */
  readonly journalId: JournalEntryId;
  /** Posted journal line represented by the subledger event. */
  readonly journalLineId: JournalLineId;
  /** Atomic journal batch that committed the source journal. */
  readonly postingBatchId: JournalPostingBatchId;
}

/** Provenance bridge between a subledger source event and an immutable General Ledger line. */
export interface SubledgerJournalLink {
  /** Subledger domain that initiated the accounting event. */
  readonly domain: AccountingSubledgerDomain;
  /** Book receiving the accounting effect. */
  readonly bookId: LedgerBookId;
  /** Entity whose book receives the effect. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Explicit control or posting account receiving the line. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Debit or credit side of the posted amount. */
  readonly side: "debit" | "credit";
  /** Positive posting magnitude represented by MajikMoney. */
  readonly amount: MajikMoney;
  /** Functional currency of the book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Date used to include this fact in accounting-period balances. */
  readonly accountingDate: AccountingDate;
  /** Immutable source journal identity. */
  readonly journal: SubledgerJournalLineReference;
  /** Original source event provenance. */
  readonly provenance: SubledgerProvenance;
  /** Stable snapshot of the source journal posting request. */
  readonly journalRequestFingerprint: string;
  /** RFC 3339 time at which the source journal was posted. */
  readonly postedAt: AccountingInstant;
  /** Actor that committed the posting. */
  readonly postedBy: AccountingActorReference;
}

/** General Ledger source identity retained in a reconciliation result. */
export interface ReconciledLedgerSource {
  /** Journal that generated the ledger line. */
  readonly journalId: JournalEntryId;
  /** Source line identity within the journal. */
  readonly journalLineId: JournalLineId;
  /** Atomic journal posting batch. */
  readonly postingBatchId: JournalPostingBatchId;
  /** Date on which the ledger line affects accounting balances. */
  readonly accountingDate: AccountingDate;
  /** Original posting side. */
  readonly side: "debit" | "credit";
  /** Exact amount in minor units. */
  readonly amountMinorUnits: string;
  /** Fingerprint of the source journal request. */
  readonly sourceFingerprint: string;
}

/** Reconciliation outcome for one subledger-to-control-account comparison. */
export interface SubledgerControlReconciliation {
  /** Source subledger position used in the comparison. */
  readonly subledger: SubledgerControlBalance;
  /** Signed subledger balance in debit-positive/credit-negative minor units. */
  readonly subledgerBalanceMinorUnits: string;
  /** Signed General Ledger balance in debit-positive/credit-negative minor units. */
  readonly generalLedgerBalanceMinorUnits: string;
  /** General Ledger balance minus subledger balance, in minor units. */
  readonly varianceMinorUnits: string;
  /** Matched only when both balances are exactly equal. */
  readonly status: "reconciled" | "out-of-balance";
  /** Number of General Ledger postings included. */
  readonly ledgerPostingCount: number;
  /** Journal-level source lineage for the General Ledger amount. */
  readonly ledgerSources: readonly ReconciledLedgerSource[];
}

/** Input to the provider-neutral control-account reconciliation calculation. */
export interface SubledgerReconciliationInput {
  /** Independently calculated subledger positions, one per control account. */
  readonly balances: readonly SubledgerControlBalance[];
  /** Complete relevant immutable General Ledger history, including opening balances. */
  readonly postings: readonly import("../general-ledger/types.js").GeneralLedgerPosting[];
  /** Last accounting date included in both sides of the comparison. */
  readonly asOfDate: AccountingDate;
}

/** Positive open-item balance captured from a customer or supplier document. */
export interface OpenItemAllocation {
  /** Stable settlement-allocation event identifier. */
  readonly id: string;
  /** Caller-defined key used to make settlement retries idempotent. */
  readonly idempotencyKey: string;
  /** Positive amount allocated to this open item. */
  readonly amount: MajikMoney;
  /** Settlement accounting date supplied by the caller. */
  readonly settlementDate: AccountingDate;
  /** External settlement reference, such as a receipt or payment identifier. */
  readonly settlementReference: string;
  /** Source-system event provenance. */
  readonly provenance: SubledgerProvenance;
}

/** Open customer or supplier balance owned by an AR/AP accounting subledger. */
export interface OpenItemSnapshot<Domain extends "accounts-receivable" | "accounts-payable"> {
  /** Stable identifier of the accounting-side open item. */
  readonly id: string;
  /** Distinguishes receivable and payable control semantics. */
  readonly domain: Domain;
  /** Ledger book containing the control account. */
  readonly bookId: LedgerBookId;
  /** Legal entity owning the document balance. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** GL control account assigned by the consuming chart configuration. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** Stable reference to the customer or supplier master record, which remains external. */
  readonly partyReference: AccountingSourceReference;
  /** External invoice, credit-note, or payable document reference. */
  readonly documentReference: string;
  /** Document date, retained separately from accounting and due dates. */
  readonly documentDate: AccountingDate;
  /** Contractual or caller-supplied due date for aging. */
  readonly dueDate: AccountingDate;
  /** Original recognized document amount. */
  readonly originalAmount: MajikMoney;
  /** Remaining unallocated balance. */
  readonly outstandingAmount: MajikMoney;
  /** Functional currency of the ledger book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Current accounting-side settlement state. */
  readonly status: "open" | "partially-settled" | "settled";
  /** Append-only receipt/payment allocation events. */
  readonly allocations: readonly OpenItemAllocation[];
  /** Original document capture provenance. */
  readonly provenance: SubledgerProvenance;
  /** Monotonic snapshot version, incremented after each accepted allocation. */
  readonly version: number;
}

/** Input used to create an accounts receivable or payable open item. */
export interface OpenItemInput {
  /** Stable identifier of the accounting-side open item. */
  readonly id: string;
  /** Ledger book containing the control account. */
  readonly bookId: LedgerBookId;
  /** Legal entity owning the document balance. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Explicit control account from the selected chart version. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** External customer or supplier reference. */
  readonly partyReference: AccountingSourceReference;
  /** External invoice, credit-note, or payable document reference. */
  readonly documentReference: string;
  /** Source document date. */
  readonly documentDate: AccountingDate;
  /** Caller-supplied due date. */
  readonly dueDate: AccountingDate;
  /** Positive original amount represented by MajikMoney. */
  readonly amount: MajikMoney;
  /** Source document provenance. */
  readonly provenance: SubledgerProvenance;
}

/** Caller-supplied allocation event applied to an open item. */
export interface OpenItemAllocationInput {
  /** Stable allocation event identifier. */
  readonly id: string;
  /** Stable idempotency key within this open item. */
  readonly idempotencyKey: string;
  /** Positive amount to allocate; implicit currency conversion is not supported. */
  readonly amount: MajikMoney;
  /** Date on which the settlement is accounted for. */
  readonly settlementDate: AccountingDate;
  /** Reference to the external receipt, payment, or settlement record. */
  readonly settlementReference: string;
  /** Immutable source event provenance. */
  readonly provenance: SubledgerProvenance;
}

/** Result from applying a settlement allocation to an immutable open-item snapshot. */
export interface OpenItemAllocationResult<Domain extends "accounts-receivable" | "accounts-payable"> {
  /** Updated or previously committed open-item snapshot. */
  readonly item: OpenItemSnapshot<Domain>;
  /** Whether the event changed the snapshot or replayed an identical allocation. */
  readonly outcome: "allocated" | "replayed";
}

/** Aging buckets for one currency, calculated as of a caller-supplied date. */
export interface OpenItemAgingBuckets {
  /** Outstanding amount due after the as-of date or due on the as-of date. */
  readonly notDue: MajikMoney;
  /** Outstanding amount overdue by 1 through 30 calendar days. */
  readonly days1To30: MajikMoney;
  /** Outstanding amount overdue by 31 through 60 calendar days. */
  readonly days31To60: MajikMoney;
  /** Outstanding amount overdue by 61 through 90 calendar days. */
  readonly days61To90: MajikMoney;
  /** Outstanding amount overdue by more than 90 calendar days. */
  readonly over90Days: MajikMoney;
}

/** Aggregated aging result for one currency and subledger domain. */
export interface OpenItemAgingSummary {
  /** Subledger whose items were aged. */
  readonly domain: "accounts-receivable" | "accounts-payable";
  /** Functional or transaction currency for this bucket set. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Aging buckets contain positive outstanding magnitudes. */
  readonly buckets: OpenItemAgingBuckets;
  /** Count of open items included in the result. */
  readonly openItemCount: number;
  /** Last date included in the aging calculation. */
  readonly asOfDate: AccountingDate;
}

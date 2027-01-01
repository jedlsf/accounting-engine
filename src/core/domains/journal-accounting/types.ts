import type { MajikMoney } from "@thezelijah/majik-money";
import type {
  AccountingActorReference,
  AccountingAuditMetadata,
  AccountingSourceReference,
} from "../common/audit.js";
import type {
  AccountingDate,
  AccountingIdentifier,
  AccountingInstant,
  AccountingCurrencyCode,
} from "../common/types.js";
import type {
  AccountingContext,
  AccountingDimensionAssignment,
  AccountingDimensionDefinition,
  AccountingPeriodId,
  AccountingEntityId,
  AccountingBasisId,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { ChartOfAccountsDefinition } from "../chart-of-accounts/types.js";

/** Branded identifier for one immutable journal entry aggregate. */
export type JournalEntryId = AccountingIdentifier<"journal">;

/** Branded identifier for one line within a journal entry. */
export type JournalLineId = AccountingIdentifier<"journal-line">;

/** Branded identifier for one atomic posting batch. */
export type JournalPostingBatchId = AccountingIdentifier<"posting-batch">;

/** Debit or credit side of one journal line. */
export type JournalLineSide = "debit" | "credit";

/** Accounting purpose of a journal entry; recognition policy is supplied elsewhere. */
export type JournalEntryType =
  | "general"
  | "adjusting"
  | "opening"
  | "closing"
  | "reversal"
  | "system";

/** Current workflow projection for a journal entry. */
export type JournalStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "posted"
  | "rejected"
  | "reversed";

/** One monetary journal line with an explicit posting account and debit/credit side. */
export interface JournalLine {
  /** Stable line identifier within the journal. */
  readonly id: JournalLineId;
  /** One-based, unique line sequence within the journal. */
  readonly lineNumber: number;
  /** Postable account from the journal's selected chart version. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Debit or credit classification; amount itself is always a positive magnitude. */
  readonly side: JournalLineSide;
  /** Exact currency-bearing amount represented by MajikMoney. */
  readonly amount: MajikMoney;
  /** Optional explanatory line description. */
  readonly description?: string;
  /** Optional dimension assignments captured for this line. */
  readonly dimensions?: readonly AccountingDimensionAssignment[];
  /** Original line identifier when this line is part of a reversal. */
  readonly reversesLineId?: JournalLineId;
}

/** Lifecycle event names retained as immutable journal history. */
export type JournalLifecycleEventType =
  | "created"
  | "submitted"
  | "approved"
  | "rejected"
  | "reopened"
  | "posted"
  | "reversed";

/** Append-only audit event describing a journal lifecycle transition. */
export interface JournalLifecycleEvent {
  /** Event category. */
  readonly type: JournalLifecycleEventType;
  /** Previous status; omitted only for the creation event. */
  readonly fromStatus?: JournalStatus;
  /** Status established by this event. */
  readonly toStatus: JournalStatus;
  /** RFC 3339 timestamp with an explicit timezone. */
  readonly occurredAt: AccountingInstant;
  /** Actor responsible for the transition. */
  readonly actor: AccountingActorReference;
  /** Optional review or workflow explanation. */
  readonly reason?: string;
  /** Related journal, for reversal lifecycle events. */
  readonly relatedJournalId?: JournalEntryId;
  /** Posting batch associated with a posted event. */
  readonly postingBatchId?: JournalPostingBatchId;
}

/** Durable posting metadata attached only after the posting port commits a batch. */
export interface JournalPostingMetadata {
  /** Batch that atomically committed this journal. */
  readonly batchId: JournalPostingBatchId;
  /** Idempotency key used by the adapter within the ledger book. */
  readonly idempotencyKey: string;
  /** Canonical request fingerprint stored by the adapter for replay detection. */
  readonly requestFingerprint: string;
  /** RFC 3339 posting timestamp with an explicit timezone. */
  readonly postedAt: AccountingInstant;
  /** Actor or service that requested posting. */
  readonly postedBy: AccountingActorReference;
}

/** Immutable journal entry and its current lifecycle projection. */
export interface JournalEntry {
  /** Stable journal identifier supplied by the caller. */
  readonly id: JournalEntryId;
  /** Entity whose ledger contains the journal. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the journal. */
  readonly bookId: LedgerBookId;
  /** Accounting basis selected for the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Accounting period in which the entry is recorded. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Versioned chart used to resolve all line accounts. */
  readonly chartOfAccountsId: AccountingIdentifier<"chart">;
  /** Type of journal; this does not infer recognition or framework treatment. */
  readonly journalType: JournalEntryType;
  /** Accounting date used for period inclusion and posting. */
  readonly accountingDate: AccountingDate;
  /** Optional date shown on the originating document. */
  readonly documentDate?: AccountingDate;
  /** Optional date on which the source transaction occurred. */
  readonly transactionDate?: AccountingDate;
  /** Optional effective date when distinct from the accounting date. */
  readonly effectiveDate?: AccountingDate;
  /** Concise journal-level explanation. */
  readonly memo: string;
  /** Optional caller-supplied journal reference or number. */
  readonly reference?: string;
  /** Journal lines; each amount is a positive MajikMoney value. */
  readonly lines: readonly JournalLine[];
  /** Optional source transaction reference, distinct from creation audit provenance. */
  readonly sourceTransactionReference?: AccountingSourceReference;
  /** Original journal identifier for a reversal entry. */
  readonly reversalOfJournalId?: JournalEntryId;
  /** Reversal journal that counteracts this posted journal, once confirmed. */
  readonly reversedByJournalId?: JournalEntryId;
  /** Current workflow projection. Posted accounting content is never rewritten. */
  readonly status: JournalStatus;
  /** Monotonic aggregate snapshot version, incremented for each lifecycle transition. */
  readonly version: number;
  /** Creation provenance retained for the life of the journal. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only creation, review, posting, and reversal history. */
  readonly lifecycleEvents: readonly JournalLifecycleEvent[];
  /** Posting information; exists only after a posting batch commits. */
  readonly posting?: JournalPostingMetadata;
}

/** Caller-provided journal fields; status, version, and lifecycle history are engine-owned. */
export type JournalEntryInput = Omit<
  JournalEntry,
  "status" | "version" | "lifecycleEvents" | "reversedByJournalId" | "posting"
>;

/** Context and chart version required to validate a journal before submission or posting. */
export interface JournalValidationContext {
  /** Fully resolved entity/book/basis/period context. */
  readonly context: AccountingContext;
  /** Chart version effective for the journal's accounting date. */
  readonly chart: ChartOfAccountsDefinition;
  /** Optional dimension definitions used to validate line-level controlled values. */
  readonly dimensionDefinitions?: readonly AccountingDimensionDefinition[];
}

/** Optional stricter checks applied at submission, approval, and posting boundaries. */
export interface JournalValidationOptions {
  /** Require at least two journal lines. */
  readonly requireMinimumLines?: boolean;
  /** Require exact equality between total debit and total credit. */
  readonly requireBalanced?: boolean;
}

/** Exact totals calculated without converting monetary amounts to JavaScript numbers. */
export interface JournalBalanceSummary {
  /** Functional currency of the journal's ledger book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Sum of debit line amounts as MajikMoney. */
  readonly debitTotal: MajikMoney;
  /** Sum of credit line amounts as MajikMoney. */
  readonly creditTotal: MajikMoney;
  /** True only when debit and credit totals are exactly equal in minor units. */
  readonly balanced: boolean;
}

/** Actor and timestamp supplied for a lifecycle transition. */
export interface JournalLifecycleCommand {
  /** Actor that performed the transition. */
  readonly actor: AccountingActorReference;
  /** RFC 3339 timestamp with an explicit timezone. */
  readonly occurredAt: AccountingInstant;
  /** Optional reason required for rejection and reopening. */
  readonly reason?: string;
}

/** Caller fields for constructing a reversal journal from a previously posted journal. */
export interface CreateReversalJournalInput {
  /** New identifier for the reversing journal. */
  readonly id: JournalEntryId;
  /** New line identifiers, in the same order as the original journal lines. */
  readonly lineIds: readonly JournalLineId[];
  /** Accounting date for the reversal. */
  readonly accountingDate: AccountingDate;
  /** Optional document date for the reversal. */
  readonly documentDate?: AccountingDate;
  /** Creation audit metadata supplied by the caller. */
  readonly audit: AccountingAuditMetadata;
  /** Optional explanatory memo; defaults to a reference to the original journal. */
  readonly memo?: string;
  /** Optional caller-supplied reference. */
  readonly reference?: string;
}

/** One approved journal together with the context used to validate it for posting. */
export interface JournalPostingItem {
  /** Approved journal snapshot to be posted. */
  readonly journal: JournalEntry;
  /** Selected entity, book, basis, and period context. */
  readonly context: AccountingContext;
  /** Effective account chart for the journal's accounting date. */
  readonly chart: ChartOfAccountsDefinition;
  /** Optional controlled dimension catalogue for line validation. */
  readonly dimensionDefinitions?: readonly AccountingDimensionDefinition[];
  /** Original posted journal when this item is a reversal; updated atomically with the reversal. */
  readonly reversesJournal?: JournalEntry;
  /** Approved period-adjustment authorization that permits posting after cutoff or during soft close. */
  readonly periodAdjustmentAuthorizationId?: AccountingIdentifier<"period-authorization">;
  /** Approved close checklist that permits a closing journal during soft close. */
  readonly periodCloseChecklistId?: AccountingIdentifier<"period-checklist">;
}

/** Caller request for one atomic, idempotent posting batch. */
export interface JournalPostingBatchInput {
  /** Stable posting batch identifier. */
  readonly id: JournalPostingBatchId;
  /** Stable idempotency key, unique within the target ledger book. */
  readonly idempotencyKey: string;
  /** RFC 3339 timestamp at which this posting command is requested. */
  readonly occurredAt: AccountingInstant;
  /** Actor or service requesting the posting batch. */
  readonly actor: AccountingActorReference;
  /** Source provenance for the batch command. */
  readonly source: AccountingSourceReference;
  /** Journals and their authoritative validation contexts. */
  readonly items: readonly JournalPostingItem[];
}

/** Period-scoped authorization references retained in the atomic posting request. */
export interface JournalPeriodPostingReference {
  /** Journal to which the authorization references apply. */
  readonly journalId: JournalEntryId;
  /** Optional approved adjustment authorization. */
  readonly adjustmentAuthorizationId?: AccountingIdentifier<"period-authorization">;
  /** Optional approved close checklist. */
  readonly closeChecklistId?: AccountingIdentifier<"period-checklist">;
}

/** Fully validated batch containing immutable posted journal snapshots awaiting atomic persistence. */
export interface PreparedJournalPostingBatch {
  /** Stable posting batch identifier. */
  readonly id: JournalPostingBatchId;
  /** Ledger book shared by every journal in the batch. */
  readonly bookId: LedgerBookId;
  /** Accounting period shared by every journal in the batch. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Idempotency key unique within the ledger book. */
  readonly idempotencyKey: string;
  /** Stable canonical request representation; not a cryptographic digest. */
  readonly requestFingerprint: string;
  /** RFC 3339 batch request timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Actor or service requesting the batch. */
  readonly actor: AccountingActorReference;
  /** Source provenance for the batch. */
  readonly source: AccountingSourceReference;
  /** Immutable journal snapshots in posted state, in request order. */
  readonly journals: readonly JournalEntry[];
  /** Original journal snapshots transitioned to reversed state in the same atomic commit. */
  readonly reversedOriginals: readonly JournalEntry[];
  /** Period-policy references to be checked atomically by the persistence adapter. */
  readonly periodPostingReferences: readonly JournalPeriodPostingReference[];
}

/** Outcome returned by an adapter after atomically committing or replaying a batch. */
export interface JournalPostingCommitResult {
  /** Whether new records were committed or an identical prior request was replayed. */
  readonly outcome: "committed" | "replayed";
  /** Batch identifier resolved by the adapter. */
  readonly batchId: JournalPostingBatchId;
  /** Fingerprint that was committed or matched during replay. */
  readonly requestFingerprint: string;
  /** Persisted posted journal snapshots in the original batch order. */
  readonly journals: readonly JournalEntry[];
  /** Persisted original journal snapshots updated to reversed state in the same transaction. */
  readonly reversedOriginals: readonly JournalEntry[];
}

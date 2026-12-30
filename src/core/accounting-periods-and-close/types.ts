import type { AccountingActorReference, AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier, AccountingInstant } from "../common/types.js";
import type { AccountingPeriodReference, LedgerBookId } from "../accounting-foundations/types.js";

/** Identifier for a versioned period-control aggregate. */
export type AccountingPeriodControlId = AccountingIdentifier<"period-control">;
/** Identifier for a period-scoped adjustment authorization. */
export type PeriodAdjustmentAuthorizationId = AccountingIdentifier<"period-authorization">;
/** Identifier for a close checklist. */
export type PeriodCloseChecklistId = AccountingIdentifier<"period-checklist">;
/** Identifier for a recurring journal schedule. */
export type RecurringJournalScheduleId = AccountingIdentifier<"recurring-journal-schedule">;

/** Operational status independent of the immutable foundation period reference. */
export type AccountingPeriodStatus = "open" | "soft-closed" | "closed";

/** Explicit time-based posting cutoffs; omitted means no time cutoff is configured. */
export interface AccountingPeriodCutoffPolicy {
  /** Ordinary posting is rejected after this RFC 3339 instant. */
  readonly normalPostingCutoffAt?: AccountingInstant;
  /** Adjustment approval and posting are rejected after this RFC 3339 instant. */
  readonly adjustmentCutoffAt?: AccountingInstant;
}

/** One append-only period lifecycle event. */
export interface AccountingPeriodLifecycleEvent {
  /** Transition action. */
  readonly type: "created" | "soft-closed" | "closed" | "reopened";
  /** Previous state; omitted only on creation. */
  readonly fromStatus?: AccountingPeriodStatus;
  /** Resulting state. */
  readonly toStatus: AccountingPeriodStatus;
  /** Event timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Responsible actor. */
  readonly actor: AccountingActorReference;
  /** Reason retained for close/reopen audit. */
  readonly reason?: string;
  /** Approved checklist used for a hard close. */
  readonly closeChecklistId?: PeriodCloseChecklistId;
  /** External authorization reference for reopening. */
  readonly authorizationSource?: AccountingSourceReference;
}

/** Versioned operational control for one immutable foundation period. */
export interface AccountingPeriodControl {
  /** Stable control ID. */
  readonly id: AccountingPeriodControlId;
  /** Target ledger book. */
  readonly bookId: LedgerBookId;
  /** Immutable period definition from Accounting Foundations. */
  readonly period: AccountingPeriodReference;
  /** Current operational state. */
  readonly status: AccountingPeriodStatus;
  /** Explicit time-based posting cutoffs. */
  readonly cutoffs: AccountingPeriodCutoffPolicy;
  /** Positive monotonic version. */
  readonly version: number;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only control events. */
  readonly events: readonly AccountingPeriodLifecycleEvent[];
}

/** Metadata for a period-control transition. */
export interface AccountingPeriodCommand {
  /** Actor performing the action. */
  readonly actor: AccountingActorReference;
  /** RFC 3339 timestamp with explicit timezone. */
  readonly occurredAt: AccountingInstant;
  /** Required explanation for close and reopen. */
  readonly reason?: string;
  /** Approved close checklist required for hard close. */
  readonly closeChecklist?: PeriodCloseChecklist;
  /** Source authorization required for reopen. */
  readonly authorizationSource?: AccountingSourceReference;
}

/** One task in a close checklist. */
export interface PeriodCloseChecklistItem {
  /** Unique stable ID within the checklist. */
  readonly id: string;
  /** Human-readable task. */
  readonly description: string;
  /** Whether this task blocks submission. */
  readonly required: boolean;
  /** Current task state. */
  readonly status: "pending" | "completed" | "waived";
  /** Evidence references required for completion. */
  readonly evidence?: readonly AccountingSourceReference[];
  /** Reason required for a waiver. */
  readonly waiverReason?: string;
  /** Actor responsible for the latest task action. */
  readonly updatedBy?: AccountingActorReference;
  /** Timestamp of the latest task action. */
  readonly updatedAt?: AccountingInstant;
}

/** One independent close-checklist approval. */
export interface PeriodCloseApproval {
  /** Approving actor. */
  readonly actor: AccountingActorReference;
  /** Approval timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Review explanation. */
  readonly reason: string;
}

/** One append-only close-checklist workflow event. */
export interface PeriodCloseChecklistEvent {
  /** Event action. */
  readonly type: "created" | "item-completed" | "item-waived" | "submitted" | "approved" | "rejected";
  /** Event timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Responsible actor. */
  readonly actor: AccountingActorReference;
  /** Associated task when relevant. */
  readonly itemId?: string;
  /** Optional event reason. */
  readonly reason?: string;
}

/** Close checklist workflow state. */
export type PeriodCloseChecklistStatus = "open" | "submitted" | "approved" | "rejected";

/** Versioned checklist of required work and evidence for one book/period. */
export interface PeriodCloseChecklist {
  /** Stable checklist identifier. */
  readonly id: PeriodCloseChecklistId;
  /** Target ledger book. */
  readonly bookId: LedgerBookId;
  /** Target period. */
  readonly periodId: AccountingPeriodReference["id"];
  /** Checklist task snapshots. */
  readonly items: readonly PeriodCloseChecklistItem[];
  /** Number of distinct approvals required. */
  readonly minimumApprovals: number;
  /** Current checklist state. */
  readonly status: PeriodCloseChecklistStatus;
  /** Distinct recorded approvals. */
  readonly approvals: readonly PeriodCloseApproval[];
  /** Positive monotonic version. */
  readonly version: number;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only events. */
  readonly events: readonly PeriodCloseChecklistEvent[];
}

/** Input for creating a close checklist; tasks begin pending. */
export type PeriodCloseChecklistInput = Omit<PeriodCloseChecklist, "status" | "approvals" | "version" | "events" | "items"> & {
  /** Tasks to include; every new task begins pending and has no evidence or waiver. */
  readonly items: readonly Pick<PeriodCloseChecklistItem, "id" | "description" | "required">[];
};

/** Adjustment category; it does not imply recognition or measurement rules. */
export type PeriodAdjustmentKind = "accrual" | "deferral" | "correction" | "late-entry" | "manual" | "reversal" | "closing";
/** Approval status for a requested period adjustment. */
export type PeriodAdjustmentAuthorizationStatus = "pending" | "approved" | "rejected";

/** One append-only authorization decision event. */
export interface PeriodAdjustmentAuthorizationEvent {
  /** Event action. */
  readonly type: "created" | "approved" | "rejected";
  /** Event timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Responsible actor. */
  readonly actor: AccountingActorReference;
  /** Decision reason. */
  readonly reason: string;
}

/** Permission to post specifically identified journals into an adjustment window. */
export interface PeriodAdjustmentAuthorization {
  /** Stable authorization ID. */
  readonly id: PeriodAdjustmentAuthorizationId;
  /** Target book. */
  readonly bookId: LedgerBookId;
  /** Target period. */
  readonly periodId: AccountingPeriodReference["id"];
  /** Adjustment intent. */
  readonly kind: PeriodAdjustmentKind;
  /** Exact journal IDs authorized by this record. */
  readonly journalIds: readonly AccountingIdentifier<"journal">[];
  /** Business reason. */
  readonly reason: string;
  /** Original/source date for a late entry, when applicable. */
  readonly sourceAccountingDate?: AccountingDate;
  /** Original/source period, when applicable. */
  readonly sourcePeriodId?: AccountingPeriodReference["id"];
  /** Supporting evidence. */
  readonly evidence: readonly AccountingSourceReference[];
  /** Current decision. */
  readonly status: PeriodAdjustmentAuthorizationStatus;
  /** Positive monotonic version. */
  readonly version: number;
  /** Creation audit metadata. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only request and decision events. */
  readonly events: readonly PeriodAdjustmentAuthorizationEvent[];
}

/** Input for requesting an adjustment authorization. */
export type PeriodAdjustmentAuthorizationInput = Omit<PeriodAdjustmentAuthorization, "status" | "version" | "events">;

/** Calendar recurrence frequency. */
export type RecurringJournalFrequency = "daily" | "weekly" | "monthly" | "quarterly" | "annually";
/** Behavior when the preferred day does not exist in a target month/year. */
export type RecurrenceMonthEndPolicy = "clamp-to-last-day" | "skip";
/** Recurring schedule lifecycle state. */
export type RecurringJournalScheduleStatus = "active" | "paused" | "completed";

/** One append-only recurring-schedule lifecycle event. */
export interface RecurringJournalScheduleEvent {
  /** Event action. */
  readonly type: "created" | "paused" | "resumed" | "completed";
  /** Event timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Responsible actor. */
  readonly actor: AccountingActorReference;
  /** Optional reason. */
  readonly reason?: string;
}

/** Recurring schedule referring to an application-owned journal template. */
export interface RecurringJournalSchedule {
  /** Stable schedule identifier. */
  readonly id: RecurringJournalScheduleId;
  /** Target book. */
  readonly bookId: LedgerBookId;
  /** Source-system reference to the journal template; the template is not copied into this aggregate. */
  readonly templateReference: string;
  /** Calendar frequency. */
  readonly frequency: RecurringJournalFrequency;
  /** Positive interval. */
  readonly interval: number;
  /** First candidate date, inclusive. */
  readonly startDate: AccountingDate;
  /** Exclusive schedule end date. */
  readonly endDateExclusive?: AccountingDate;
  /** Explicit rule for a missing calendar day. */
  readonly monthEndPolicy: RecurrenceMonthEndPolicy;
  /** Current lifecycle state. */
  readonly status: RecurringJournalScheduleStatus;
  /** Positive monotonic version. */
  readonly version: number;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only lifecycle history. */
  readonly events: readonly RecurringJournalScheduleEvent[];
}

/** Input for creating a recurring schedule. */
export type RecurringJournalScheduleInput = Omit<RecurringJournalSchedule, "status" | "version" | "events">;

/** Deterministic candidate occurrence; generation never creates or posts a journal. */
export interface RecurringJournalOccurrence {
  /** Owning schedule. */
  readonly scheduleId: RecurringJournalScheduleId;
  /** Stable occurrence idempotency key. */
  readonly occurrenceKey: string;
  /** Candidate accounting date. */
  readonly accountingDate: AccountingDate;
}

/** Maximum occurrences returned by a single generation request. */
export const MAX_RECURRING_OCCURRENCES_PER_REQUEST = 500;

/** Data required to enforce one journal's period policy at commit time. */
export interface PeriodPostingPolicyInput {
  /** Journal identity and classification relevant to posting permissions. */
  readonly journal: {
    readonly id: AccountingIdentifier<"journal">;
    readonly bookId: LedgerBookId;
    readonly accountingPeriodId: AccountingPeriodReference["id"];
    readonly accountingDate: AccountingDate;
    readonly journalType: "general" | "adjusting" | "opening" | "closing" | "reversal" | "system";
  };
  /** Posting batch timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Current period control, read inside the atomic commit. */
  readonly control?: AccountingPeriodControl;
  /** Approved authorization referenced by this journal. */
  readonly adjustmentAuthorization?: PeriodAdjustmentAuthorization;
  /** Approved checklist referenced by this journal. */
  readonly closeChecklist?: PeriodCloseChecklist;
}

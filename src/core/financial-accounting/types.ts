import type { AccountingActorReference, AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier, AccountingInstant } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";

/** Stable identifier for one immutable accounting-policy reference. */
export type AccountingPolicyReferenceId = AccountingIdentifier<"accounting-policy">;
/** Policy domain addressed by a reference. */
export type AccountingPolicyKind = "recognition" | "measurement";
/** Lifecycle status for a policy reference. */
export type AccountingPolicyStatus = "draft" | "approved" | "superseded";

/** Explicit approval or supersession decision attached to a policy reference. */
export interface AccountingPolicyApproval {
  /** Decision timestamp with explicit timezone. */
  readonly approvedAt: AccountingInstant;
  /** Actor who made the decision. */
  readonly approvedBy: AccountingActorReference;
  /** Required explanation of the decision. */
  readonly reason: string;
}

/** Immutable lifecycle event for one accounting policy reference. */
export interface AccountingPolicyLifecycleEvent {
  /** Event type. */
  readonly type: "created" | "approved" | "superseded";
  /** Event timestamp. */
  readonly occurredAt: AccountingInstant;
  /** Actor responsible for the event. */
  readonly actor: AccountingActorReference;
  /** Decision reason; omitted only for creation. */
  readonly reason?: string;
}

/** Caller-supplied, effective-dated recognition or measurement policy reference. */
export interface AccountingPolicyReference {
  /** Stable policy reference identifier. */
  readonly id: AccountingPolicyReferenceId;
  /** Legal entity to which the policy applies. */
  readonly entityId: AccountingEntityId;
  /** Ledger book to which the policy applies. */
  readonly bookId: LedgerBookId;
  /** Accounting basis to which the policy applies. */
  readonly accountingBasisId: AccountingBasisId;
  /** Recognition or measurement policy category. */
  readonly kind: AccountingPolicyKind;
  /** Caller-defined stable subject code, such as revenue or lease-liability. */
  readonly subjectCode: string;
  /** Human-readable policy title. */
  readonly title: string;
  /** Optional explanation; policy contents remain outside this record. */
  readonly description?: string;
  /** Authoritative policy source reference. */
  readonly policySource: AccountingSourceReference;
  /** Optional references to framework adoption or source material. */
  readonly frameworkReferences: readonly AccountingSourceReference[];
  /** Inclusive first accounting date when the policy applies. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive date on which the policy stops applying. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Current approval lifecycle status. */
  readonly status: AccountingPolicyStatus;
  /** Positive immutable reference version. */
  readonly version: number;
  /** Latest approval or supersession decision; absent while draft. */
  readonly approval?: AccountingPolicyApproval;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
  /** Append-only lifecycle event history. */
  readonly events: readonly AccountingPolicyLifecycleEvent[];
}

/** Input for a new policy reference; factory creates version one in draft state. */
export type AccountingPolicyReferenceInput = Omit<
  AccountingPolicyReference,
  "status" | "version" | "approval" | "events"
>;

/** Query used to resolve exactly one approved and effective policy reference. */
export interface AccountingPolicyResolutionQuery {
  /** Exact entity scope. */
  readonly entityId: AccountingEntityId;
  /** Exact ledger-book scope. */
  readonly bookId: LedgerBookId;
  /** Exact accounting-basis scope. */
  readonly accountingBasisId: AccountingBasisId;
  /** Caller-defined policy subject. */
  readonly subjectCode: string;
  /** Recognition or measurement policy category. */
  readonly kind: AccountingPolicyKind;
  /** Date for effective-range matching. */
  readonly asOfDate: AccountingDate;
}

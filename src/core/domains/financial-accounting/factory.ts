import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { parseAccountingInstant } from "../common/audit.js";
import { AccountingPolicyResolutionError, AccountingPolicyTransitionError, AccountingPolicyValidationError } from "./errors.js";
import { validateAccountingPolicyReference } from "./validation.js";
import type {
  AccountingPolicyApproval,
  AccountingPolicyLifecycleEvent,
  AccountingPolicyReference,
  AccountingPolicyReferenceInput,
  AccountingPolicyResolutionQuery,
} from "./types.js";

/** Creates an immutable version-one draft policy reference from caller-supplied policy metadata. */
export function createAccountingPolicyReference(input: AccountingPolicyReferenceInput): AccountingPolicyReference {
  const event: AccountingPolicyLifecycleEvent = {
    type: "created",
    occurredAt: parseAccountingInstant(input.audit.createdAt),
    actor: input.audit.createdBy,
  };
  const reference: AccountingPolicyReference = {
    id: input.id,
    entityId: input.entityId,
    bookId: input.bookId,
    accountingBasisId: input.accountingBasisId,
    kind: input.kind,
    subjectCode: input.subjectCode,
    title: input.title,
    ...(input.description === undefined ? {} : { description: input.description }),
    policySource: input.policySource,
    frameworkReferences: input.frameworkReferences,
    effectiveFrom: input.effectiveFrom,
    ...(input.effectiveToExclusive === undefined ? {} : { effectiveToExclusive: input.effectiveToExclusive }),
    status: "draft",
    version: 1,
    audit: input.audit,
    events: [event],
  };
  if (!isAccountingIdentifier(input.id)) {
    throw new AccountingPolicyValidationError([{ code: "invalid-format", path: "id", message: "Policy reference identifier is malformed." }]);
  }
  const issues = validateAccountingPolicyReference(reference);
  if (issues.length > 0) throw new AccountingPolicyValidationError(issues);
  return cloneAndFreeze(reference);
}

/** Approves a draft policy reference with an explicit actor, timestamp, and reason. */
export function approveAccountingPolicyReference(
  reference: AccountingPolicyReference,
  approval: AccountingPolicyApproval,
): AccountingPolicyReference {
  assertTransition(reference, "draft", approval);
  const next: AccountingPolicyReference = {
    ...reference,
    status: "approved",
    version: reference.version + 1,
    approval,
    events: [...reference.events, {
      type: "approved",
      occurredAt: approval.approvedAt,
      actor: approval.approvedBy,
      reason: approval.reason,
    }],
  };
  return validateAndFreeze(next);
}

/** Supersedes an approved policy reference while retaining its history and decision record. */
export function supersedeAccountingPolicyReference(
  reference: AccountingPolicyReference,
  approval: AccountingPolicyApproval,
): AccountingPolicyReference {
  assertTransition(reference, "approved", approval);
  const next: AccountingPolicyReference = {
    ...reference,
    status: "superseded",
    version: reference.version + 1,
    approval,
    events: [...reference.events, {
      type: "superseded",
      occurredAt: approval.approvedAt,
      actor: approval.approvedBy,
      reason: approval.reason,
    }],
  };
  return validateAndFreeze(next);
}

/** Resolves one exact-scope approved policy effective for the requested accounting date. */
export function resolveAccountingPolicyReference(
  policies: readonly AccountingPolicyReference[],
  query: AccountingPolicyResolutionQuery,
): AccountingPolicyReference {
  const matches = policies.filter((policy) =>
    policy.entityId === query.entityId &&
    policy.bookId === query.bookId &&
    policy.accountingBasisId === query.accountingBasisId &&
    policy.subjectCode === query.subjectCode &&
    policy.kind === query.kind &&
    policy.status === "approved" &&
    policy.effectiveFrom <= query.asOfDate &&
    (policy.effectiveToExclusive === undefined || query.asOfDate < policy.effectiveToExclusive));
  if (matches.length !== 1) {
    throw new AccountingPolicyResolutionError(matches.length, {
      entityId: query.entityId,
      bookId: query.bookId,
      accountingBasisId: query.accountingBasisId,
      subjectCode: query.subjectCode,
      kind: query.kind,
      asOfDate: query.asOfDate,
    });
  }
  const match = matches[0];
  if (match === undefined) throw new AccountingPolicyResolutionError(0, { subjectCode: query.subjectCode });
  const issues = validateAccountingPolicyReference(match);
  if (issues.length > 0) throw new AccountingPolicyValidationError(issues);
  return cloneAndFreeze(match);
}

function assertTransition(
  reference: AccountingPolicyReference,
  expectedStatus: "draft" | "approved",
  approval: AccountingPolicyApproval,
): void {
  if (reference.status !== expectedStatus) {
    throw new AccountingPolicyTransitionError(
      "Only a " + expectedStatus + " policy reference can receive this decision.",
      reference.id,
    );
  }
  if (!approval.approvedBy.id.trim() || !approval.reason.trim()) {
    throw new AccountingPolicyValidationError([{
      code: "required",
      path: "approval",
      message: "Decision actor and reason are required.",
    }]);
  }
  const previous = reference.events[reference.events.length - 1];
  if (previous !== undefined && Date.parse(approval.approvedAt) < Date.parse(previous.occurredAt)) {
    throw new AccountingPolicyTransitionError("Policy lifecycle events must be chronological.", reference.id);
  }
}

function validateAndFreeze(reference: AccountingPolicyReference): AccountingPolicyReference {
  const issues = validateAccountingPolicyReference(reference);
  if (issues.length > 0) throw new AccountingPolicyValidationError(issues);
  return cloneAndFreeze(reference);
}

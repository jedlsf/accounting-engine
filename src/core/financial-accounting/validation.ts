import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
  validateAuditMetadata,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AccountingPolicyReference } from "./types.js";

/** Validates policy identity, scope, dates, source references, lifecycle, and audit history. */
export function validateAccountingPolicyReference(
  reference: AccountingPolicyReference,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(reference.id)) add(issues, "invalid-format", "id", "Policy reference identifier is malformed.");
  if (!isAccountingIdentifier(reference.entityId)) add(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  if (!isAccountingIdentifier(reference.bookId)) add(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(reference.accountingBasisId)) add(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!["recognition", "measurement"].includes(reference.kind)) add(issues, "unsupported-value", "kind", "Policy kind must be recognition or measurement.");
  if (!isNonEmptyString(reference.subjectCode, 128)) add(issues, "required", "subjectCode", "Subject code is required and must not exceed 128 characters.");
  if (!isNonEmptyString(reference.title, 256)) add(issues, "required", "title", "Policy title is required and must not exceed 256 characters.");
  if (reference.description !== undefined && !isNonEmptyString(reference.description, 2_000)) {
    add(issues, "invalid-value", "description", "Description must be non-empty and at most 2,000 characters.");
  }
  validateSource(reference.policySource, "policySource", issues);
  if (reference.frameworkReferences.length > 50) add(issues, "resource-limit", "frameworkReferences", "A policy may include at most 50 framework references.");
  reference.frameworkReferences.forEach((source, index) => validateSource(source, "frameworkReferences[" + index + "]", issues));
  if (!isValidAccountingDate(reference.effectiveFrom)) add(issues, "invalid-format", "effectiveFrom", "Effective-from date must be a valid accounting date.");
  if (reference.effectiveToExclusive !== undefined &&
      (!isValidAccountingDate(reference.effectiveToExclusive) || reference.effectiveToExclusive <= reference.effectiveFrom)) {
    add(issues, "inconsistent", "effectiveToExclusive", "Exclusive effective-to date must be valid and later than effective-from.");
  }
  if (!isPositiveSafeInteger(reference.version)) add(issues, "out-of-range", "version", "Policy version must be a positive safe integer.");
  if (!["draft", "approved", "superseded"].includes(reference.status)) add(issues, "unsupported-value", "status", "Policy status is unsupported.");
  if (reference.events.length !== reference.version || reference.events[0]?.type !== "created") {
    add(issues, "inconsistent", "events", "Policy version must equal its event count and begin with creation.");
  }
  const expectedEventTypes = reference.status === "draft"
    ? ["created"]
    : reference.status === "approved"
      ? ["created", "approved"]
      : ["created", "approved", "superseded"];
  if (reference.events.length !== expectedEventTypes.length ||
      reference.events.some((event, index) => event.type !== expectedEventTypes[index])) {
    add(issues, "inconsistent", "events", "Policy events must follow the exact created → approved → superseded lifecycle sequence.");
  }
  if (reference.status === "draft" && reference.approval !== undefined) {
    add(issues, "inconsistent", "status", "Draft policies cannot contain an approval decision.");
  }
  if (reference.status !== "draft" && reference.approval === undefined) {
    add(issues, "required", "approval", "Approved and superseded policies require a recorded decision.");
  }
  if (reference.approval !== undefined) validateApproval(reference.approval, "approval", issues);
  const times = reference.events.map((event) => event.occurredAt);
  times.forEach((value, index) => {
    if (!isValidAccountingInstant(value)) add(issues, "invalid-format", "events[" + index + "].occurredAt", "Event timestamp must be RFC 3339 with timezone.");
    if (index > 0 && Date.parse(value) < Date.parse(times[index - 1] ?? value)) {
      add(issues, "inconsistent", "events[" + index + "].occurredAt", "Policy lifecycle events must be chronological.");
    }
  });
  const createdEvent = reference.events[0];
  if (createdEvent !== undefined &&
      (createdEvent.occurredAt !== reference.audit.createdAt ||
       createdEvent.actor.id !== reference.audit.createdBy.id ||
       createdEvent.actor.kind !== reference.audit.createdBy.kind)) {
    add(issues, "inconsistent", "events[0]", "Creation event must match the aggregate creation audit metadata.");
  }
  const decisionEvent = reference.events[reference.events.length - 1];
  if (reference.approval !== undefined && decisionEvent !== undefined &&
      (decisionEvent.occurredAt !== reference.approval.approvedAt ||
       decisionEvent.actor.id !== reference.approval.approvedBy.id ||
       decisionEvent.actor.kind !== reference.approval.approvedBy.kind ||
       decisionEvent.reason !== reference.approval.reason)) {
    add(issues, "inconsistent", "approval", "Latest decision metadata must match the final lifecycle event.");
  }
  issues.push(...validateAuditMetadata(reference.audit, "audit"));
  return Object.freeze(issues);
}

function validateApproval(
  approval: NonNullable<AccountingPolicyReference["approval"]>,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isValidAccountingInstant(approval.approvedAt)) add(issues, "invalid-format", path + ".approvedAt", "Decision timestamp must be RFC 3339 with timezone.");
  if (!isNonEmptyString(approval.approvedBy.id, 128)) add(issues, "required", path + ".approvedBy.id", "Decision actor identifier is required.");
  if (!["user", "system", "service", "integration"].includes(approval.approvedBy.kind)) add(issues, "unsupported-value", path + ".approvedBy.kind", "Decision actor kind is unsupported.");
  if (!isNonEmptyString(approval.reason, 1_000)) add(issues, "required", path + ".reason", "Decision reason is required and must not exceed 1,000 characters.");
}

function validateSource(
  source: { readonly system: string; readonly type: string; readonly identifier: string; readonly version?: string },
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(source.system, 128)) add(issues, "required", path + ".system", "Source system is required and bounded.");
  if (!isNonEmptyString(source.type, 128)) add(issues, "required", path + ".type", "Source type is required and bounded.");
  if (!isNonEmptyString(source.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (source.version !== undefined && !isNonEmptyString(source.version, 128)) add(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded.");
}
function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}

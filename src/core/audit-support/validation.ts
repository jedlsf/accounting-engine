import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  addValidationIssue,
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
  validateAuditMetadata,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AuditEvidenceRegisterInput } from "./types.js";
import { AUDIT_SUPPORT_LIMITS } from "./types.js";

const ACTOR_KINDS = ["user", "system", "service", "integration"] as const;
const REQUEST_STATUSES = ["open", "responded", "closed"] as const;
const FINDING_SEVERITIES = ["low", "moderate", "high", "critical"] as const;
const FINDING_STATUSES = ["open", "responded", "resolved", "accepted"] as const;
const ADJUSTMENT_STATUSES = ["proposed", "accepted", "rejected", "posted"] as const;
const OPINION_TYPES = ["unmodified", "qualified", "adverse", "disclaimer", "other"] as const;

/** Validates the complete evidence register, its cross-references, and resource bounds. */
export function validateAuditEvidenceRegisterInput(
  input: AuditEvidenceRegisterInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) {
    addValidationIssue(issues, "required", "input", "Audit evidence register input must be an object.");
    return Object.freeze(issues);
  }

  if (!isCanonicalIdentifier(input.id)) {
    addValidationIssue(issues, "invalid-format", "id", "Audit evidence register identifier is malformed.");
  }
  if (!isPositiveSafeInteger(input.version)) {
    addValidationIssue(issues, "out-of-range", "version", "Register version must be a positive safe integer.");
  }
  if (!isCanonicalIdentifier(input.entityId)) {
    addValidationIssue(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  }

  if (!isRecord(input.period)) {
    addValidationIssue(issues, "required", "period", "An explicit reporting period is required.");
  } else {
    const start = input.period.startDateInclusive;
    const end = input.period.endDateExclusive;
    const validStart = typeof start === "string" && isValidAccountingDate(start);
    const validEnd = typeof end === "string" && isValidAccountingDate(end);
    if (!validStart) addValidationIssue(issues, "invalid-format", "period.startDateInclusive", "Period start must be a valid accounting date.");
    if (!validEnd) addValidationIssue(issues, "invalid-format", "period.endDateExclusive", "Exclusive period end must be a valid accounting date.");
    if (validStart && validEnd && start >= end) {
      addValidationIssue(issues, "inconsistent", "period", "Period start must precede its exclusive end.");
    }
  }

  validateSource(input.reportReference, "reportReference", issues);
  if (!isRecord(input.audit) || !isRecord(input.audit.createdBy) || !isRecord(input.audit.source)) {
    addValidationIssue(issues, "required", "audit", "Register creation provenance, actor, and source are required.");
  } else {
    issues.push(...validateAuditMetadata(input.audit));
  }

  const requestIds = new Set<string>();
  const findingIds = new Set<string>();
  const allIds = new Set<string>();
  validateCollection(input.requests, "requests", AUDIT_SUPPORT_LIMITS.maxRequests, issues, (entry, index) => {
    const path = `requests[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Audit request must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (isCanonicalIdentifier(entry.id)) requestIds.add(entry.id);
    if (!isBoundedString(entry.externalReference, 256)) addValidationIssue(issues, "required", path + ".externalReference", "External request reference is required and bounded.");
    if (!isBoundedString(entry.description, AUDIT_SUPPORT_LIMITS.maxTextLength)) addValidationIssue(issues, "required", path + ".description", "Request description is required and bounded.");
    validateSource(entry.source, path + ".source", issues);
    validateActor(entry.requestedBy, path + ".requestedBy", issues);
    validateInstant(entry.requestedAt, path + ".requestedAt", issues);
    if (entry.dueAt !== undefined) {
      validateInstant(entry.dueAt, path + ".dueAt", issues);
      if (typeof entry.requestedAt === "string" && isValidAccountingInstant(entry.requestedAt)
        && typeof entry.dueAt === "string" && isValidAccountingInstant(entry.dueAt)
        && Date.parse(entry.dueAt) < Date.parse(entry.requestedAt)) {
        addValidationIssue(issues, "inconsistent", path + ".dueAt", "Request due time cannot precede its recorded request time.");
      }
    }
    if (!isOneOf(entry.status, REQUEST_STATUSES)) addValidationIssue(issues, "unsupported-value", path + ".status", "Request status is not supported.");
  });

  validateCollection(input.schedules, "schedules", AUDIT_SUPPORT_LIMITS.maxSchedules, issues, (entry, index) => {
    const path = `schedules[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Audit schedule reference must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (!isBoundedString(entry.title, AUDIT_SUPPORT_LIMITS.maxTitleLength)) addValidationIssue(issues, "required", path + ".title", "Schedule title is required and bounded.");
    validateSource(entry.source, path + ".source", issues);
    validateActor(entry.preparedBy, path + ".preparedBy", issues);
    validateInstant(entry.preparedAt, path + ".preparedAt", issues);
  });

  validateCollection(input.workingPapers, "workingPapers", AUDIT_SUPPORT_LIMITS.maxWorkingPapers, issues, (entry, index) => {
    const path = `workingPapers[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Working-paper reference must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (!isBoundedString(entry.title, AUDIT_SUPPORT_LIMITS.maxTitleLength)) addValidationIssue(issues, "required", path + ".title", "Working-paper title is required and bounded.");
    validateSource(entry.source, path + ".source", issues);
    validateActor(entry.preparedBy, path + ".preparedBy", issues);
    validateInstant(entry.preparedAt, path + ".preparedAt", issues);
    if ((entry.reviewedBy === undefined) !== (entry.reviewedAt === undefined)) {
      addValidationIssue(issues, "inconsistent", path + ".review", "Reviewer identity and timestamp must be supplied together.");
    }
    if (entry.reviewedBy !== undefined) validateActor(entry.reviewedBy, path + ".reviewedBy", issues);
    if (entry.reviewedAt !== undefined) validateInstant(entry.reviewedAt, path + ".reviewedAt", issues);
  });

  validateCollection(input.findings, "findings", AUDIT_SUPPORT_LIMITS.maxFindings, issues, (entry, index) => {
    const path = `findings[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Audit finding must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (isCanonicalIdentifier(entry.id)) findingIds.add(entry.id);
    if (!isOneOf(entry.severity, FINDING_SEVERITIES)) addValidationIssue(issues, "unsupported-value", path + ".severity", "Finding severity is not supported.");
    if (!isOneOf(entry.status, FINDING_STATUSES)) addValidationIssue(issues, "unsupported-value", path + ".status", "Finding status is not supported.");
    if (!isBoundedString(entry.description, AUDIT_SUPPORT_LIMITS.maxTextLength)) addValidationIssue(issues, "required", path + ".description", "Finding description is required and bounded.");
    validateSources(entry.sourceReferences, path + ".sourceReferences", issues);
    validateInstant(entry.recordedAt, path + ".recordedAt", issues);
  });

  validateCollection(input.proposedAdjustments, "proposedAdjustments", AUDIT_SUPPORT_LIMITS.maxAdjustments, issues, (entry, index) => {
    const path = `proposedAdjustments[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Proposed audit adjustment must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (entry.findingId !== undefined && !isCanonicalIdentifier(entry.findingId)) {
      addValidationIssue(issues, "invalid-format", path + ".findingId", "Finding identifier is malformed.");
    }
    if (entry.findingId !== undefined && typeof entry.findingId === "string" && !findingIds.has(entry.findingId)) {
      addValidationIssue(issues, "missing-reference", path + ".findingId", "Adjustment finding must exist in this register.");
    }
    if (!isBoundedString(entry.description, AUDIT_SUPPORT_LIMITS.maxTextLength)) addValidationIssue(issues, "required", path + ".description", "Adjustment description is required and bounded.");
    validateSource(entry.source, path + ".source", issues);
    if (!isOneOf(entry.status, ADJUSTMENT_STATUSES)) addValidationIssue(issues, "unsupported-value", path + ".status", "Adjustment status is not supported.");
    if (entry.status === "posted" && entry.postingReference === undefined) {
      addValidationIssue(issues, "required", path + ".postingReference", "Posted adjustments require an external posting reference.");
    } else if (entry.status !== "posted" && entry.postingReference !== undefined) {
      addValidationIssue(issues, "inconsistent", path + ".postingReference", "A posting reference is allowed only when the adjustment status is posted.");
    }
    if (entry.postingReference !== undefined) validateSource(entry.postingReference, path + ".postingReference", issues);
  });

  validateCollection(input.responses, "responses", AUDIT_SUPPORT_LIMITS.maxResponses, issues, (entry, index) => {
    const path = `responses[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Management response must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    const hasRequest = entry.requestId !== undefined;
    const hasFinding = entry.findingId !== undefined;
    if (!hasRequest && !hasFinding) addValidationIssue(issues, "required", path, "A response must identify its related request, finding, or both.");
    if (hasRequest && !isCanonicalIdentifier(entry.requestId)) addValidationIssue(issues, "invalid-format", path + ".requestId", "Request identifier is malformed.");
    else if (hasRequest && typeof entry.requestId === "string" && !requestIds.has(entry.requestId)) addValidationIssue(issues, "missing-reference", path + ".requestId", "Response request must exist in this register.");
    if (hasFinding && !isCanonicalIdentifier(entry.findingId)) addValidationIssue(issues, "invalid-format", path + ".findingId", "Finding identifier is malformed.");
    else if (hasFinding && typeof entry.findingId === "string" && !findingIds.has(entry.findingId)) addValidationIssue(issues, "missing-reference", path + ".findingId", "Response finding must exist in this register.");
    validateActor(entry.respondedBy, path + ".respondedBy", issues);
    validateInstant(entry.respondedAt, path + ".respondedAt", issues);
    if (!isBoundedString(entry.response, AUDIT_SUPPORT_LIMITS.maxTextLength)) addValidationIssue(issues, "required", path + ".response", "Response content is required and bounded.");
    validateSources(entry.sourceReferences, path + ".sourceReferences", issues);
  });

  validateCollection(input.opinionEvidence, "opinionEvidence", AUDIT_SUPPORT_LIMITS.maxOpinionEvidence, issues, (entry, index) => {
    const path = `opinionEvidence[${index}]`;
    if (!isRecord(entry)) {
      addValidationIssue(issues, "required", path, "Auditor opinion evidence must be an object.");
      return;
    }
    validateUniqueId(entry.id, path + ".id", allIds, issues);
    if (!isBoundedString(entry.auditorName, 256)) addValidationIssue(issues, "required", path + ".auditorName", "Externally attributed auditor name is required and bounded.");
    if (!isBoundedString(entry.organization, 256)) addValidationIssue(issues, "required", path + ".organization", "Externally attributed organization is required and bounded.");
    if (!isOneOf(entry.opinionType, OPINION_TYPES)) addValidationIssue(issues, "unsupported-value", path + ".opinionType", "Opinion type is not supported.");
    validateInstant(entry.signedAt, path + ".signedAt", issues);
    validateSource(entry.source, path + ".source", issues);
  });

  return Object.freeze(issues);
}

function validateCollection(
  value: unknown,
  path: string,
  maximum: number,
  issues: AccountingValidationIssue[],
  validateEntry: (entry: unknown, index: number) => void,
): void {
  if (!Array.isArray(value)) {
    addValidationIssue(issues, "required", path, "Evidence collection must be an array.");
    return;
  }
  if (value.length > maximum) {
    addValidationIssue(issues, "resource-limit", path, "Evidence collection exceeds its supported maximum.");
  }
  value.slice(0, maximum).forEach(validateEntry);
}

function validateUniqueId(
  value: unknown,
  path: string,
  allIds: Set<string>,
  issues: AccountingValidationIssue[],
): void {
  if (!isCanonicalIdentifier(value)) {
    addValidationIssue(issues, "invalid-format", path, "Evidence identifier is malformed.");
    return;
  }
  if (allIds.has(value)) addValidationIssue(issues, "duplicate", path, "Evidence identifiers must be unique within the register.");
  allIds.add(value);
}

function validateSource(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    addValidationIssue(issues, "required", path, "External source reference must be an object.");
    return;
  }
  if (!isBoundedString(value.system, 128)) addValidationIssue(issues, "required", path + ".system", "Source system is required and bounded.");
  if (!isBoundedString(value.type, 128)) addValidationIssue(issues, "required", path + ".type", "Source type is required and bounded.");
  if (!isBoundedString(value.identifier, 256)) addValidationIssue(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (value.version !== undefined && !isBoundedString(value.version, 128)) {
    addValidationIssue(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded when supplied.");
  }
}

function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    addValidationIssue(issues, "required", path, "Actor reference must be an object.");
    return;
  }
  if (!isBoundedString(value.id, 128)) addValidationIssue(issues, "required", path + ".id", "Actor identifier is required and bounded.");
  if (!isOneOf(value.kind, ACTOR_KINDS)) addValidationIssue(issues, "unsupported-value", path + ".kind", "Actor kind is not supported.");
  if (value.displayName !== undefined && !isBoundedString(value.displayName, 256)) {
    addValidationIssue(issues, "invalid-value", path + ".displayName", "Actor display name must be non-empty and bounded when supplied.");
  }
}

function validateInstant(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (typeof value !== "string" || !isValidAccountingInstant(value)) {
    addValidationIssue(issues, "invalid-format", path, "Timestamp must be valid RFC 3339 with an explicit timezone.");
  }
}

function validateSources(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!Array.isArray(value)) {
    addValidationIssue(issues, "required", path, "Source references must be an array.");
    return;
  }
  if (value.length > AUDIT_SUPPORT_LIMITS.maxSourceReferencesPerEntry) {
    addValidationIssue(issues, "resource-limit", path, "Record contains too many source references.");
  }
  value.slice(0, AUDIT_SUPPORT_LIMITS.maxSourceReferencesPerEntry).forEach((source, index) => {
    validateSource(source, `${path}[${index}]`, issues);
  });
}

function isOneOf<Value extends string>(
  value: unknown,
  values: readonly Value[],
): value is Value {
  return typeof value === "string" && values.some((candidate) => candidate === value);
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && isNonEmptyString(value, maximum);
}

function isCanonicalIdentifier(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() && isAccountingIdentifier(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

import type { AccountingAuditMetadata } from "./audit.js";
import { parseAccountingDate } from "./dates.js";
import type {
  AccountingValidationIssue,
  AccountingValidationIssueCode,
} from "./types.js";

/** Adds a validation issue without throwing, preserving a stable issue order. */
export function addValidationIssue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssueCode,
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

/** Returns true when a value is a non-empty, trimmed string within the supplied limit. */
export function isNonEmptyString(value: string, maxLength: number): boolean {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

/** Validates a positive safe-integer version or sequence. */
export function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

/** Validates an ISO date-only value using QuantiFi's public parser. */
export function isValidAccountingDate(value: string): boolean {
  try {
    parseAccountingDate(value);
    return true;
  } catch {
    return false;
  }
}

/** Validates an RFC 3339 timestamp with a timezone designator or UTC offset. */
export function isValidAccountingInstant(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (match === null) return false;
  if (!isValidAccountingDate(match[1] ?? "")) return false;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (match[7] !== undefined) {
    const offsetHour = Number(match[7]);
    const offsetMinute = Number(match[8]);
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) {
      return false;
    }
  }
  return Number.isFinite(Date.parse(value));
}

/** Validates required actor/source audit fields without inspecting unrelated domain data. */
export function validateAuditMetadata(
  audit: AccountingAuditMetadata,
  path = "audit",
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isValidAccountingInstant(audit.createdAt)) {
    addValidationIssue(issues, "invalid-format", `${path}.createdAt`, "Creation timestamp must be a valid RFC 3339 timestamp with an explicit timezone.");
  }
  if (!isNonEmptyString(audit.createdBy.id, 128)) {
    addValidationIssue(issues, "required", `${path}.createdBy.id`, "Actor identifier is required and must not exceed 128 characters.");
  }
  if (!["user", "system", "service", "integration"].includes(audit.createdBy.kind)) {
    addValidationIssue(issues, "unsupported-value", `${path}.createdBy.kind`, "Actor kind is not supported.");
  }
  if (!isNonEmptyString(audit.source.system, 128)) {
    addValidationIssue(issues, "required", `${path}.source.system`, "Source system is required.");
  }
  if (!isNonEmptyString(audit.source.type, 128)) {
    addValidationIssue(issues, "required", `${path}.source.type`, "Source type is required.");
  }
  if (!isNonEmptyString(audit.source.identifier, 256)) {
    addValidationIssue(issues, "required", `${path}.source.identifier`, "Source identifier is required.");
  }
  if (audit.correlationId !== undefined && !isNonEmptyString(audit.correlationId, 128)) {
    addValidationIssue(issues, "invalid-value", `${path}.correlationId`, "Correlation identifier must be non-empty and at most 128 characters.");
  }
  return issues;
}

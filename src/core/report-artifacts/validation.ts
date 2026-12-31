import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { ReportArtifactInput } from "./types.js";

/** Validates a report-artifact manifest without accessing the external file store. */
export function validateReportArtifactInput(input: ReportArtifactInput): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) {
    return Object.freeze([issue("required", "input", "Artifact input must be an object.")]);
  }
  if (!isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Report-artifact ID is malformed.");
  if (!Number.isSafeInteger(input.version) || input.version < 1) add(issues, "out-of-range", "version", "Artifact version must be a positive safe integer.");
  if (!["financial-statement-projection", "disclosure-assembly", "disclosure-coverage-assessment", "audit-evidence-register", "mis-report", "reconciliation-run"].includes(input.kind)) {
    add(issues, "unsupported-value", "kind", "Artifact kind is unsupported.");
  }
  if (!["pdf", "xlsx", "csv", "json", "xml", "html"].includes(input.format)) {
    add(issues, "unsupported-value", "format", "Artifact format is unsupported.");
  }

  const scope = input.scope;
  if (!isRecord(scope)) {
    add(issues, "required", "scope", "Artifact accounting scope is required.");
  } else {
    if (!isAccountingIdentifier(scope.entityId) || !isAccountingIdentifier(scope.bookId) ||
        !isAccountingIdentifier(scope.accountingBasisId) || !isAccountingIdentifier(scope.accountingPeriodId)) {
      add(issues, "invalid-format", "scope", "Artifact accounting scope contains a malformed identifier.");
    }
    if (!isValidAccountingDate(scope.periodStartDateInclusive) ||
        !isValidAccountingDate(scope.periodEndDateExclusive) ||
        !isValidAccountingDate(scope.asOfDate)) {
      add(issues, "invalid-format", "scope", "Artifact reporting dates are invalid.");
    } else if (scope.periodStartDateInclusive >= scope.periodEndDateExclusive ||
        scope.asOfDate < scope.periodStartDateInclusive ||
        scope.asOfDate >= scope.periodEndDateExclusive) {
      add(issues, "inconsistent", "scope", "Artifact as-of date must be inside the selected reporting period.");
    }
  }

  if (!Array.isArray(input.sourceSnapshots) || input.sourceSnapshots.length === 0) {
    add(issues, "required", "sourceSnapshots", "At least one exact source snapshot is required.");
  } else if (input.sourceSnapshots.length > 100) {
    add(issues, "resource-limit", "sourceSnapshots", "An artifact may reference at most 100 source snapshots.");
  }
  const sourceKeys = new Set<string>();
  for (const [index, source] of (Array.isArray(input.sourceSnapshots) ? input.sourceSnapshots : []).slice(0, 100).entries()) {
    const path = `sourceSnapshots[${index}]`;
    if (!isRecord(source)) {
      add(issues, "required", path, "Source snapshot entry must be an object.");
      continue;
    }
    const key = `${String(source.kind)}\u0000${String(source.id)}\u0000${String(source.version)}`;
    if (sourceKeys.has(key)) add(issues, "duplicate", path, "Artifact source snapshot references must be unique.");
    sourceKeys.add(key);
    if (typeof source.id !== "string" || !isNonEmptyString(source.id, 256) ||
        typeof source.version !== "number" || !Number.isSafeInteger(source.version) || source.version < 1) {
      add(issues, "invalid-value", path, "Source snapshot ID and positive version are required.");
    }
    if (typeof source.fingerprint !== "string" || !isNonEmptyString(source.fingerprint, 256)) add(issues, "required", path + ".fingerprint", "Source snapshot fingerprint is required.");
    validateSource(source.source, path + ".source", issues, true);
  }

  if (!isRecord(input.renderer) ||
      !isNonEmptyString(input.renderer.name, 128) ||
      !isNonEmptyString(input.renderer.version, 128)) {
    add(issues, "required", "renderer", "Renderer name and version are required.");
  }
  if (!isRecord(input.content)) {
    add(issues, "required", "content", "Artifact content metadata is required.");
  } else {
    if (!isNonEmptyString(input.content.mediaType, 128)) add(issues, "required", "content.mediaType", "Artifact MIME type is required.");
    if (!Number.isSafeInteger(input.content.byteLength) || input.content.byteLength < 1) {
      add(issues, "out-of-range", "content.byteLength", "Artifact byte length must be a positive safe integer.");
    }
    if (typeof input.content.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(input.content.sha256)) {
      add(issues, "invalid-format", "content.sha256", "Artifact digest must be a 64-character lower-case SHA-256 hexadecimal value.");
    }
  }

  validateSource(input.storageReference, "storageReference", issues, true);
  if (!isValidAccountingInstant(input.generatedAt)) add(issues, "invalid-format", "generatedAt", "Artifact generation timestamp is invalid.");
  validateActor(input.generatedBy, "generatedBy", issues);
  if (!isRecord(input.audit)) {
    add(issues, "required", "audit", "Manifest audit provenance is required.");
  } else {
    if (!isValidAccountingInstant(input.audit.createdAt)) add(issues, "invalid-format", "audit.createdAt", "Creation timestamp is invalid.");
    validateActor(input.audit.createdBy, "audit.createdBy", issues);
    validateSource(input.audit.source, "audit.source", issues, false);
    if (isValidAccountingInstant(input.generatedAt) && isValidAccountingInstant(input.audit.createdAt) &&
        input.audit.createdAt < input.generatedAt) {
      add(issues, "inconsistent", "audit.createdAt", "Manifest creation cannot precede artifact generation.");
    }
  }
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateSource(
  value: unknown,
  path: string,
  issues: AccountingValidationIssue[],
  requireVersion: boolean,
): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Source reference is required.");
    return;
  }
  if (typeof value.system !== "string" || !isNonEmptyString(value.system, 128)) add(issues, "required", path + ".system", "Source system is required.");
  if (typeof value.type !== "string" || !isNonEmptyString(value.type, 128)) add(issues, "required", path + ".type", "Source type is required.");
  if (typeof value.identifier !== "string" || !isNonEmptyString(value.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required.");
  if (requireVersion && (typeof value.version !== "string" || !isNonEmptyString(value.version, 128))) add(issues, "required", path + ".version", "Exact external source version is required.");
}
function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Actor reference is required.");
    return;
  }
  if (typeof value.id !== "string" || !isNonEmptyString(value.id, 128)) add(issues, "required", path + ".id", "Actor identifier is required.");
  if (!["user", "system", "service", "integration"].includes(String(value.kind))) {
    add(issues, "unsupported-value", path + ".kind", "Actor kind is unsupported.");
  }
}
function issue(code: AccountingValidationIssue["code"], path: string, message: string): AccountingValidationIssue {
  return { code, path, message };
}
function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push(issue(code, path, message));
}

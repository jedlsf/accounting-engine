import type { AccountingAuditMetadata } from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { createJurisdictionRegistry } from "./factory.js";
import { JurisdictionPackValidationError } from "./errors.js";
import type { JurisdictionRegistrySnapshot } from "./wave-f-types.js";

/** Creates a versioned immutable wrapper around a fully validated jurisdiction registry. */
export function createJurisdictionRegistrySnapshot(
  input: JurisdictionRegistrySnapshot,
): JurisdictionRegistrySnapshot {
  const issues = validateJurisdictionRegistrySnapshotInput(input);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  const registry = createJurisdictionRegistry(input.registry);
  return cloneAndFreeze({ ...input, registry });
}

/** Validates the wrapper identity, nested jurisdiction registry, and creation audit. */
export function validateJurisdictionRegistrySnapshotInput(
  input: JurisdictionRegistrySnapshot,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) {
    return Object.freeze([issue("required", "input", "Jurisdiction registry snapshot must be an object.")]);
  }
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) {
    add(issues, "invalid-format", "id", "Jurisdiction registry snapshot identifier is malformed.");
  }
  if (typeof input.version !== "number" || !isPositiveSafeInteger(input.version)) {
    add(issues, "out-of-range", "version", "Jurisdiction registry snapshot version must be positive.");
  }
  if (!isRecord(input.registry) || !Array.isArray(input.registry.jurisdictions) ||
      !Array.isArray(input.registry.relationships)) {
    add(issues, "required", "registry", "A jurisdiction registry with definition and relationship arrays is required.");
  } else {
    try {
      createJurisdictionRegistry(input.registry);
    } catch (error) {
      if (error instanceof JurisdictionPackValidationError) {
        issues.push(...error.issues.map((item) => ({
          ...item,
          path: "registry." + item.path,
        })));
      } else {
        add(issues, "invalid-value", "registry", "Nested jurisdiction registry failed validation.");
      }
    }
  }
  validateAudit(input.audit, "audit", issues);
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function validateAudit(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Creation audit metadata is required.");
    return;
  }
  if (typeof value.createdAt !== "string" || !isValidAccountingInstant(value.createdAt)) {
    add(issues, "invalid-format", path + ".createdAt", "Creation timestamp is invalid.");
  }
  if (!isRecord(value.createdBy) ||
      typeof value.createdBy.id !== "string" || !isNonEmptyString(value.createdBy.id, 128) ||
      typeof value.createdBy.kind !== "string" ||
      !["user", "system", "service", "integration"].includes(value.createdBy.kind)) {
    add(issues, "invalid-value", path + ".createdBy", "Creation actor reference is invalid.");
  }
  if (!isRecord(value.source) ||
      typeof value.source.system !== "string" || !isNonEmptyString(value.source.system, 128) ||
      typeof value.source.type !== "string" || !isNonEmptyString(value.source.type, 128) ||
      typeof value.source.identifier !== "string" || !isNonEmptyString(value.source.identifier, 256) ||
      (value.source.version !== undefined &&
       (typeof value.source.version !== "string" || !isNonEmptyString(value.source.version, 128)))) {
    add(issues, "invalid-value", path + ".source", "Creation source reference is invalid.");
  }
  if (isRecord(value) && value.correlationId !== undefined &&
      (typeof value.correlationId !== "string" || !isNonEmptyString(value.correlationId, 128))) {
    add(issues, "invalid-value", path + ".correlationId", "Correlation ID must be non-empty and bounded.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function issue(code: AccountingValidationIssue["code"], path: string, message: string): AccountingValidationIssue {
  return { code, path, message };
}

function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push(issue(code, path, message));
}

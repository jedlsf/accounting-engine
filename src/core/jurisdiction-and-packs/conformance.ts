import type { AccountingAuditMetadata } from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { JurisdictionPackValidationError } from "./errors.js";
import type {
  AuthoritySourceVersionReference,
  PackConformanceAssessment,
  PackConformanceAssessmentInput,
  PackConformanceSuite,
} from "./wave-f-types.js";

/** Bounds for fixture suites and observed conformance evidence. */
export const PACK_CONFORMANCE_LIMITS = Object.freeze({
  maxFixtures: 2_000,
  maxSourceReferences: 100,
  maxTextLength: 2_000,
});

/** Validates and freezes an exact pack/version fixture suite. */
export function createPackConformanceSuite(input: PackConformanceSuite): PackConformanceSuite {
  const issues = validatePackConformanceSuite(input);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  return cloneAndFreeze(input);
}

/** Validates a conformance suite without executing its fixtures. */
export function validatePackConformanceSuite(input: PackConformanceSuite): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) return Object.freeze([issue("required", "input", "Conformance suite must be an object.")]);
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Conformance suite identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Conformance suite version must be positive.");
  if (typeof input.packId !== "string" || !isAccountingIdentifier(input.packId)) add(issues, "invalid-format", "packId", "Exact pack identifier is malformed.");
  if (!isPositiveSafeInteger(input.packVersion)) add(issues, "out-of-range", "packVersion", "Exact pack version must be positive.");
  if (!isNonEmptyString(input.packCode, 128)) add(issues, "required", "packCode", "Pack code is required.");
  if (!isRecord(input.authorityRegistry) || typeof input.authorityRegistry.id !== "string" ||
      !isAccountingIdentifier(input.authorityRegistry.id) || typeof input.authorityRegistry.version !== "number" ||
      !isPositiveSafeInteger(input.authorityRegistry.version)) {
    add(issues, "invalid-value", "authorityRegistry", "Suite must reference an exact authority registry ID/version.");
  }
  if (!Array.isArray(input.fixtures) || input.fixtures.length === 0 ||
      input.fixtures.length > PACK_CONFORMANCE_LIMITS.maxFixtures) {
    add(issues, "resource-limit", "fixtures", "Suite must contain between 1 and 2,000 fixtures.");
  }
  const fixtureIds = new Set<string>();
  if (Array.isArray(input.fixtures)) {
    input.fixtures.forEach((fixture, index) => {
      const path = `fixtures[${index}]`;
      if (!isRecord(fixture)) {
        add(issues, "required", path, "Conformance fixture must be an object.");
        return;
      }
      if (typeof fixture.id !== "string" || !isNonEmptyString(fixture.id, 128)) add(issues, "required", path + ".id", "Fixture ID is required.");
      if (typeof fixture.id === "string") {
        if (fixtureIds.has(fixture.id)) add(issues, "duplicate", path + ".id", "Fixture IDs must be unique.");
        fixtureIds.add(fixture.id);
      }
      if (typeof fixture.capability !== "string" || !isNonEmptyString(fixture.capability, 128)) add(issues, "required", path + ".capability", "Fixture capability code is required.");
      if (typeof fixture.description !== "string" || !isNonEmptyString(fixture.description, PACK_CONFORMANCE_LIMITS.maxTextLength)) {
        add(issues, "required", path + ".description", "Fixture description is required and bounded.");
      }
      if (!isFingerprint(fixture.inputFingerprint)) add(issues, "invalid-format", path + ".inputFingerprint", "Input fingerprint must be a lower-case SHA-256 value.");
      if (!isFingerprint(fixture.expectedResultFingerprint)) add(issues, "invalid-format", path + ".expectedResultFingerprint", "Expected result fingerprint must be a lower-case SHA-256 value.");
      validateSourceRefs(fixture.authoritySources, path + ".authoritySources", issues);
      validateTextArray(fixture.limitations, path + ".limitations", issues);
    });
  }
  validateSourceRefs(input.authoritySources, "authoritySources", issues);
  validateActor(input.createdBy, "createdBy", issues);
  if (!isValidAccountingInstant(input.createdAt)) add(issues, "invalid-format", "createdAt", "Suite creation timestamp is invalid.");
  validateTextArray(input.limitations, "limitations", issues);
  validateAudit(input.audit, "audit", issues);
  return Object.freeze(issues.map((item) => Object.freeze(item)));
}

/**
 * Compares observations produced by a caller's test runner with one declared suite.
 * This function does not execute code or certify a framework/regulator pack.
 */
export function assessPackConformance(input: PackConformanceAssessmentInput): PackConformanceAssessment {
  const issues = validatePackConformanceAssessmentInput(input);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);

  const observations = new Map(input.observations.map((observation) => [observation.fixtureId, observation] as const));
  const fixtureResults = input.suite.fixtures.map((fixture) => {
    const observation = observations.get(fixture.id);
    if (observation === undefined) {
      return Object.freeze({
        fixtureId: fixture.id,
        status: "not-run" as const,
        expectedResultFingerprint: fixture.expectedResultFingerprint,
      });
    }
    return Object.freeze({
      fixtureId: fixture.id,
      status: observation.actualResultFingerprint === fixture.expectedResultFingerprint ? "passed" as const : "failed" as const,
      expectedResultFingerprint: fixture.expectedResultFingerprint,
      actualResultFingerprint: observation.actualResultFingerprint,
      executedAt: observation.executedAt,
      evidence: observation.evidence,
    });
  });
  const passedCount = fixtureResults.filter((result) => result.status === "passed").length;
  const failedCount = fixtureResults.filter((result) => result.status === "failed").length;
  const notRunCount = fixtureResults.filter((result) => result.status === "not-run").length;
  const status = failedCount > 0 ? "failed" : notRunCount > 0 ? "incomplete" : "passed";

  return cloneAndFreeze({
    id: input.id,
    version: input.version,
    suite: Object.freeze({ id: input.suite.id, version: input.suite.version }),
    pack: Object.freeze({
      id: input.suite.packId,
      version: input.suite.packVersion,
      code: input.suite.packCode,
    }),
    status,
    fixtureResults,
    summary: Object.freeze({
      fixtureCount: fixtureResults.length,
      passedCount,
      failedCount,
      notRunCount,
    }),
    claimBoundary: "declared-fixture-set-only",
    audit: input.audit,
  });
}

/** Validates the recorded observations supplied by a fixture runner. */
export function validatePackConformanceAssessmentInput(
  input: PackConformanceAssessmentInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) return Object.freeze([issue("required", "input", "Conformance assessment input must be an object.")]);
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Assessment identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Assessment version must be positive.");
  if (!isRecord(input.suite)) {
    add(issues, "required", "suite", "Conformance suite is required.");
  } else {
    issues.push(...validatePackConformanceSuite(input.suite).map((item) => ({
      ...item,
      path: "suite." + item.path,
    })));
  }
  if (!Array.isArray(input.observations)) {
    add(issues, "required", "observations", "Observations must be an array.");
  } else if (Array.isArray(input.suite?.fixtures) && input.observations.length > input.suite.fixtures.length) {
    add(issues, "resource-limit", "observations", "Observation count cannot exceed the declared fixture count.");
  }
  const seen = new Set<string>();
  if (Array.isArray(input.observations)) {
    input.observations.forEach((observation, index) => {
      const path = `observations[${index}]`;
      if (!isRecord(observation)) {
        add(issues, "required", path, "Conformance observation must be an object.");
        return;
      }
      if (typeof observation.fixtureId !== "string" || !isNonEmptyString(observation.fixtureId, 128)) add(issues, "required", path + ".fixtureId", "Observation fixture ID is required.");
      if (typeof observation.fixtureId === "string") {
        if (seen.has(observation.fixtureId)) add(issues, "duplicate", path + ".fixtureId", "Only one observation per fixture may be recorded.");
        seen.add(observation.fixtureId);
      }
      if (!isFingerprint(observation.actualResultFingerprint)) add(issues, "invalid-format", path + ".actualResultFingerprint", "Observed fingerprint must be a lower-case SHA-256 value.");
      if (typeof observation.executedAt !== "string" || !isValidAccountingInstant(observation.executedAt)) add(issues, "invalid-format", path + ".executedAt", "Fixture execution timestamp is invalid.");
      validateSource(observation.evidence, path + ".evidence", issues);
      if (isRecord(input.suite) && Array.isArray(input.suite.fixtures) &&
          !input.suite.fixtures.some((fixture) => isRecord(fixture) && fixture.id === observation.fixtureId)) {
        add(issues, "missing-reference", path + ".fixtureId", "Observation does not identify a fixture in the selected suite.");
      }
    });
  }
  validateAudit(input.audit, "audit", issues);
  if (isRecord(input.audit) && typeof input.audit.createdAt === "string" && isValidAccountingInstant(input.audit.createdAt)) {
    if (isRecord(input.suite) && typeof input.suite.createdAt === "string" && isValidAccountingInstant(input.suite.createdAt) &&
        input.suite.createdAt > input.audit.createdAt) {
      add(issues, "inconsistent", "suite.createdAt", "Conformance assessment cannot predate suite creation.");
    }
    if (Array.isArray(input.observations)) {
      input.observations.forEach((observation, index) => {
        if (isRecord(observation) && typeof observation.executedAt === "string" &&
            isValidAccountingInstant(observation.executedAt) && observation.executedAt > input.audit.createdAt) {
          add(issues, "inconsistent", `observations[${index}].executedAt`, "Fixture execution cannot occur after assessment creation.");
        }
      });
    }
  }
  return Object.freeze(issues.map((item) => Object.freeze(item)));
}

function validateSourceRefs(
  values: readonly AuthoritySourceVersionReference[],
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!Array.isArray(values) || values.length === 0 || values.length > PACK_CONFORMANCE_LIMITS.maxSourceReferences) {
    add(issues, "resource-limit", path, "At least one and at most 100 exact authority sources are required.");
    return;
  }
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (!isRecord(value) || typeof value.id !== "string" || !isAccountingIdentifier(value.id) ||
        typeof value.version !== "number" || !isPositiveSafeInteger(value.version)) {
      add(issues, "invalid-value", `${path}[${index}]`, "Source reference must contain an exact ID and positive version.");
      return;
    }
    const key = `${value.id}@${value.version}`;
    if (seen.has(key)) add(issues, "duplicate", `${path}[${index}]`, "Exact source references must be unique.");
    seen.add(key);
  });
}

function validateSource(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value) || typeof value.system !== "string" || !isNonEmptyString(value.system, 128) ||
      typeof value.type !== "string" || !isNonEmptyString(value.type, 128) ||
      typeof value.identifier !== "string" || !isNonEmptyString(value.identifier, 256) ||
      (value.version !== undefined && (typeof value.version !== "string" || !isNonEmptyString(value.version, 128)))) {
    add(issues, "invalid-value", path, "Source evidence reference is invalid.");
  }
}

function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value) || typeof value.id !== "string" || !isNonEmptyString(value.id, 128) ||
      typeof value.kind !== "string" || !["user", "system", "service", "integration"].includes(value.kind)) {
    add(issues, "invalid-value", path, "Actor reference is invalid.");
  }
}

function validateTextArray(values: readonly string[], path: string, issues: AccountingValidationIssue[]): void {
  if (!Array.isArray(values) || values.length > 100) {
    add(issues, "resource-limit", path, "Text list must be an array of at most 100 entries.");
    return;
  }
  values.forEach((value, index) => {
    if (!isNonEmptyString(value, PACK_CONFORMANCE_LIMITS.maxTextLength)) {
      add(issues, "invalid-value", `${path}[${index}]`, "Text entry must be non-empty and bounded.");
    }
  });
}

function validateAudit(value: AccountingAuditMetadata, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Audit metadata is required.");
    return;
  }
  if (typeof value.createdAt !== "string" || !isValidAccountingInstant(value.createdAt)) add(issues, "invalid-format", path + ".createdAt", "Audit timestamp is invalid.");
  validateActor(value.createdBy, path + ".createdBy", issues);
  validateSource(value.source, path + ".source", issues);
}

function isFingerprint(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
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

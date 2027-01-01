import { isAccountingIdentifier } from "../common/identifiers.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { JurisdictionPackValidationError } from "./errors.js";
import type {
  AuthoritySourceRecord,
  AuthoritySourceRegistry,
  AuthoritySourceVersionReference,
} from "./framework-governance-types.js";

/** Bounds for source-registry payloads and text fields. */
export const AUTHORITY_SOURCE_LIMITS = Object.freeze({
  maxRecords: 5_000,
  maxRelationshipsPerRecord: 100,
  maxKeyDatesPerRecord: 100,
  maxLimitationsPerRecord: 100,
  maxUrlLength: 2_048,
  maxTitleLength: 512,
});

/** Creates an immutable registry after validating exact versions and official URL hosts. */
export function createAuthoritySourceRegistry(input: AuthoritySourceRegistry): AuthoritySourceRegistry {
  const issues: AccountingValidationIssue[] = [];
  if (input === undefined || input === null || typeof input !== "object") {
    throw new JurisdictionPackValidationError([issue("required", "input", "Authority-source registry must be an object.")]);
  }
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Authority-source registry identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Registry version must be positive.");
  if (typeof input.reviewedAt !== "string" || !isValidAccountingDate(input.reviewedAt)) add(issues, "invalid-format", "reviewedAt", "Registry review date is invalid.");
  if (!Array.isArray(input.records) || input.records.length === 0 || input.records.length > AUTHORITY_SOURCE_LIMITS.maxRecords) {
    add(issues, "resource-limit", "records", "Registry must contain between 1 and 5,000 source records.");
  }
  if (!Array.isArray(input.records)) {
    add(issues, "required", "records", "Source records must be an array.");
  } else {
    const versions = new Set<string>();
    for (const [index, record] of input.records.slice(0, AUTHORITY_SOURCE_LIMITS.maxRecords).entries()) {
      const path = `records[${index}]`;
      if (!isRecord(record)) {
        add(issues, "required", path, "Authority source record must be an object.");
        continue;
      }
      validateRecordAtPath(record, path, issues);
      if (typeof record.sourceReviewedAt === "string" && typeof input.reviewedAt === "string" &&
          isValidAccountingDate(record.sourceReviewedAt) && isValidAccountingDate(input.reviewedAt) &&
          record.sourceReviewedAt > input.reviewedAt) {
        add(issues, "inconsistent", path + ".sourceReviewedAt", "A source record cannot be reviewed after the registry snapshot review date.");
      }
      const key = `${String(record.id)}\u0000${String(record.version)}`;
      if (versions.has(key)) add(issues, "duplicate", path, "Authority source ID/version pairs must be unique.");
      versions.add(key);
    }
    for (const [index, record] of input.records.slice(0, AUTHORITY_SOURCE_LIMITS.maxRecords).entries()) {
      if (!isRecord(record) || !Array.isArray(record.relationships)) continue;
      record.relationships.forEach((relationship, relationIndex) => {
        if (!isRecord(relationship) || !isRecord(relationship.target)) return;
        const target = relationship.target;
        if (typeof target.id !== "string" || !isAccountingIdentifier(target.id) ||
            typeof target.version !== "number" || !isPositiveSafeInteger(target.version)) {
          add(issues, "invalid-value", `records[${index}].relationships[${relationIndex}].target`, "Related source must identify an exact source ID/version.");
          return;
        }
        if (!versions.has(`${target.id}\u0000${target.version}`)) {
          add(issues, "missing-reference", `records[${index}].relationships[${relationIndex}].target`, "Related source must identify an exact record version in this registry.");
        }
      });
    }
  }
  validateAudit(input.audit, "audit", issues);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  return cloneAndFreeze(input);
}

/** Returns one exact authority source record; it never chooses the latest version. */
export function findAuthoritySource(
  registry: AuthoritySourceRegistry,
  reference: AuthoritySourceVersionReference,
): AuthoritySourceRecord | undefined {
  const validated = createAuthoritySourceRegistry(registry);
  return validated.records.find((record) => record.id === reference.id && record.version === reference.version);
}

/** Validates one official source record independently of registry relationship checks. */
export function validateAuthoritySourceRecord(
  record: unknown,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  validateAuthoritySourceRecordInner(record, "record", issues);
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function validateAuthoritySourceRecordInner(
  value: unknown,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Authority source record must be an object.");
    return;
  }
  const record = value;
  if (typeof record.id !== "string" || !isAccountingIdentifier(record.id)) add(issues, "invalid-format", path + ".id", "Authority source identifier is malformed.");
  if (typeof record.version !== "number" || !isPositiveSafeInteger(record.version)) add(issues, "out-of-range", path + ".version", "Authority source version must be positive.");
  if (typeof record.authorityCode !== "string" || !isNonEmptyString(record.authorityCode, 64)) add(issues, "required", path + ".authorityCode", "Authority code is required.");
  if (typeof record.authorityName !== "string" || !isNonEmptyString(record.authorityName, 256)) add(issues, "required", path + ".authorityName", "Authority name is required.");
  if (typeof record.instrumentKind !== "string" || !isNonEmptyString(record.instrumentKind, 128)) add(issues, "required", path + ".instrumentKind", "Instrument kind is required.");
  if (typeof record.instrumentReference !== "string" || !isNonEmptyString(record.instrumentReference, 256)) add(issues, "required", path + ".instrumentReference", "Instrument reference is required.");
  if (typeof record.title !== "string" || !isNonEmptyString(record.title, AUTHORITY_SOURCE_LIMITS.maxTitleLength)) add(issues, "required", path + ".title", "Instrument title is required and bounded.");
  if (typeof record.jurisdictionCode !== "string" || !isNonEmptyString(record.jurisdictionCode, 32)) add(issues, "required", path + ".jurisdictionCode", "Jurisdiction code is required.");
  if (typeof record.authorityHost !== "string" || !isNonEmptyString(record.authorityHost, 253) || !/^[a-z0-9.-]+$/.test(record.authorityHost)) {
    add(issues, "invalid-format", path + ".authorityHost", "Authority host must be a lowercase DNS hostname.");
  }
  validateOfficialUrl(record.officialUrl, record.authorityHost, path + ".officialUrl", issues);
  if (typeof record.datePosture !== "string" || ![
    "explicit-effective-window",
    "standard-or-instrument-specific",
    "source-as-of",
    "issue-date-only",
    "conflicting-publication-metadata",
    "not-stated",
  ].includes(record.datePosture)) add(issues, "unsupported-value", path + ".datePosture", "Authority-source date posture is unsupported.");
  validateOptionalDate(record.issueDate, path + ".issueDate", issues);
  validateOptionalDate(record.publicationDate, path + ".publicationDate", issues);
  validateOptionalDate(record.effectiveFrom, path + ".effectiveFrom", issues);
  validateOptionalDate(record.effectiveToExclusive, path + ".effectiveToExclusive", issues);
  validateOptionalDate(record.sourceAsOfDate, path + ".sourceAsOfDate", issues);
  if (typeof record.effectiveFrom === "string" && typeof record.effectiveToExclusive === "string" &&
      record.effectiveToExclusive <= record.effectiveFrom) {
    add(issues, "inconsistent", path + ".effectiveToExclusive", "Effective end must be later than effective start.");
  }
  if (record.datePosture === "explicit-effective-window" && record.effectiveFrom === undefined) {
    add(issues, "required", path + ".effectiveFrom", "An explicit effective-window source must state its start date.");
  }
  if (record.datePosture === "source-as-of" && record.sourceAsOfDate === undefined) {
    add(issues, "required", path + ".sourceAsOfDate", "Source-as-of posture requires an explicit as-of date.");
  }
  if (typeof record.currentness !== "string" || ![
    "not-asserted", "revalidation-required", "reviewed-current", "amended", "superseded", "historical",
  ].includes(record.currentness)) add(issues, "unsupported-value", path + ".currentness", "Source currentness status is unsupported.");
  if (typeof record.reviewLevel !== "string" || !["source-located", "source-reviewed", "professional-review-recorded"].includes(record.reviewLevel)) {
    add(issues, "unsupported-value", path + ".reviewLevel", "Source review level is unsupported.");
  }
  if (typeof record.sourceReviewedAt !== "string" || !isValidAccountingDate(record.sourceReviewedAt)) add(issues, "invalid-format", path + ".sourceReviewedAt", "Source review date is invalid.");
  validateActor(record.reviewedBy, path + ".reviewedBy", issues);
  if (record.reviewLevel === "professional-review-recorded" &&
      (record.professionalReviewEvidence === undefined || !isValidSourceReference(record.professionalReviewEvidence))) {
    add(issues, "required", path + ".professionalReviewEvidence", "Recorded professional review requires a source evidence reference.");
  }
  if (record.currentness === "reviewed-current" && record.reviewLevel !== "professional-review-recorded") {
    add(issues, "inconsistent", path + ".reviewLevel", "A source marked reviewed-current requires a separately recorded professional review and evidence reference.");
  }
  if (!Array.isArray(record.keyDates) || record.keyDates.length > AUTHORITY_SOURCE_LIMITS.maxKeyDatesPerRecord) {
    add(issues, "resource-limit", path + ".keyDates", "Key dates must be an array of at most 100 entries.");
  } else {
    record.keyDates.forEach((item, index) => {
      if (!isRecord(item) || typeof item.label !== "string" || !isNonEmptyString(item.label, 128) ||
          typeof item.date !== "string" || !isValidAccountingDate(item.date) ||
          typeof item.meaning !== "string" ||
          !["issued", "published", "adopted", "effective-from", "effective-to-exclusive", "early-application-from", "transition-deadline", "issuance-start", "source-as-of", "other"].includes(item.meaning)) {
        add(issues, "invalid-value", `${path}.keyDates[${index}]`, "Key-date entry must have a label, valid date, and supported meaning.");
      }
      if (isRecord(item) && item.note !== undefined &&
          (typeof item.note !== "string" || !isNonEmptyString(item.note, 1_000))) {
        add(issues, "invalid-value", `${path}.keyDates[${index}].note`, "Key-date note must be non-empty and bounded.");
      }
    });
  }
  if (!Array.isArray(record.relationships) || record.relationships.length > AUTHORITY_SOURCE_LIMITS.maxRelationshipsPerRecord) {
    add(issues, "resource-limit", path + ".relationships", "Source relationships must be an array of at most 100 entries.");
  } else {
    record.relationships.forEach((relationship, index) => {
      if (!isRecord(relationship) || typeof relationship.kind !== "string" || !["amends", "supersedes", "implements", "clarifies", "extends"].includes(relationship.kind)) {
        add(issues, "unsupported-value", `${path}.relationships[${index}]`, "Source relationship kind is unsupported.");
      } else if (!isRecord(relationship.target) ||
          typeof relationship.target.id !== "string" || !isAccountingIdentifier(relationship.target.id) ||
          typeof relationship.target.version !== "number" || !isPositiveSafeInteger(relationship.target.version)) {
        add(issues, "invalid-value", `${path}.relationships[${index}].target`, "Source relationship must reference an exact source ID/version.");
      } else if (relationship.target.id === record.id && relationship.target.version === record.version) {
        add(issues, "circular-reference", `${path}.relationships[${index}].target`, "A source record cannot relate to itself.");
      }
    });
  }
  if (!Array.isArray(record.limitations) || record.limitations.length > AUTHORITY_SOURCE_LIMITS.maxLimitationsPerRecord) {
    add(issues, "resource-limit", path + ".limitations", "Source limitations must be an array of at most 100 entries.");
  } else {
    record.limitations.forEach((item, index) => {
      if (typeof item !== "string" || !isNonEmptyString(item, 2_000)) add(issues, "invalid-value", `${path}.limitations[${index}]`, "Source limitation must be non-empty and bounded.");
    });
  }
  validateAudit(record.audit, path + ".audit", issues);
}

function validateRecordAtPath(
  record: unknown,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  validateAuthoritySourceRecordInner(record, path, issues);
}

function validateOfficialUrl(urlValue: unknown, authorityHost: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (typeof urlValue !== "string" || !isNonEmptyString(urlValue, AUTHORITY_SOURCE_LIMITS.maxUrlLength)) {
    add(issues, "required", path, "Official source URL is required and bounded.");
    return;
  }
  if (typeof authorityHost !== "string" || !isNonEmptyString(authorityHost, 253) || !/^[a-z0-9.-]+$/.test(authorityHost)) {
    add(issues, "invalid-format", path, "A valid declared authority host is required to validate the official URL.");
    return;
  }
  try {
    const url = new URL(urlValue);
    const host = url.hostname.toLowerCase();
    const expected = authorityHost.toLowerCase();
    const matches = host === expected || host.endsWith("." + expected);
    if (url.protocol !== "https:" || !matches || url.username.length > 0 || url.password.length > 0 || url.port.length > 0) {
      add(issues, "invalid-format", path, "Source URL must use HTTPS and the declared authority host or one of its subdomains.");
    }
  } catch {
    add(issues, "invalid-format", path, "Source URL must be a valid absolute HTTPS URL.");
  }
}

function validateOptionalDate(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (value !== undefined && (typeof value !== "string" || !isValidAccountingDate(value))) {
    add(issues, "invalid-format", path, "Optional source date is invalid.");
  }
}

function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value) || typeof value.id !== "string" || !isNonEmptyString(value.id, 128) ||
      typeof value.kind !== "string" || !["user", "system", "service", "integration"].includes(value.kind)) {
    add(issues, "invalid-value", path, "A valid source-review actor reference is required.");
  }
}

function validateAudit(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Audit metadata is required.");
    return;
  }
  if (typeof value.createdAt !== "string" || !isValidAccountingInstant(value.createdAt)) add(issues, "invalid-format", path + ".createdAt", "Audit timestamp is invalid.");
  validateActor(value.createdBy, path + ".createdBy", issues);
  if (!isValidSourceReference(value.source)) add(issues, "invalid-value", path + ".source", "Audit source reference is invalid.");
}

function isValidSourceReference(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return typeof value.system === "string" && isNonEmptyString(value.system, 128) &&
    typeof value.type === "string" && isNonEmptyString(value.type, 128) &&
    typeof value.identifier === "string" && isNonEmptyString(value.identifier, 256) &&
    (value.version === undefined || (typeof value.version === "string" && isNonEmptyString(value.version, 128)));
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

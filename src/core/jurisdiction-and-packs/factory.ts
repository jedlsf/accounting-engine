import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import type { AccountingSourceReference } from "../common/audit.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { JurisdictionPackValidationError } from "./errors.js";
import type {
  AccountingPackEvidence,
  AccountingPackManifest,
  AccountingPackSelection,
  AccountingPackSelectionQuery,
  JurisdictionDefinition,
  JurisdictionRegistry,
  JurisdictionRelationship,
  JurisdictionRelationshipQuery,
  JurisdictionResolutionQuery,
} from "./types.js";
import { JURISDICTION_AND_PACK_LIMITS } from "./types.js";

/**
 * Validates and returns a detached, immutable jurisdiction registry snapshot.
 * @param input Jurisdiction definitions and source-backed subject relationships.
 * @returns Frozen registry; versions and relationship dates are preserved exactly.
 * @throws JurisdictionPackValidationError If identity, hierarchy, dates, sources, or bounds are invalid.
 */
export function createJurisdictionRegistry(input: JurisdictionRegistry): JurisdictionRegistry {
  const issues: AccountingValidationIssue[] = [];
  if (input.jurisdictions.length < 1 ||
      input.jurisdictions.length > JURISDICTION_AND_PACK_LIMITS.maxJurisdictions) {
    add(issues, "resource-limit", "jurisdictions", "A registry must contain 1 to 5,000 jurisdiction definitions.");
  }
  if (input.relationships.length > JURISDICTION_AND_PACK_LIMITS.maxRelationships) {
    add(issues, "resource-limit", "relationships", "A registry may contain at most 20,000 relationships.");
  }
  const jurisdictionByVersion = new Map<string, JurisdictionDefinition>();
  const jurisdictionCodes = new Map<string, JurisdictionDefinition["id"]>();
  input.jurisdictions.forEach((jurisdiction, index) => {
    validateJurisdiction(jurisdiction, `jurisdictions[${index}]`, issues);
    const key = jurisdictionKey(jurisdiction.id, jurisdiction.version);
    if (jurisdictionByVersion.has(key)) add(issues, "duplicate", `jurisdictions[${index}]`, "Jurisdiction ID/version pairs must be unique.");
    jurisdictionByVersion.set(key, jurisdiction);
    const codeKey = [
      jurisdiction.parent?.id ?? "",
      jurisdiction.parent?.version ?? "",
      jurisdiction.kind,
      jurisdiction.code.trim().toUpperCase(),
    ].join("|");
    const priorCodeOwner = jurisdictionCodes.get(codeKey);
    if (priorCodeOwner !== undefined && priorCodeOwner !== jurisdiction.id) {
      add(issues, "duplicate", `jurisdictions[${index}].code`, "Jurisdiction codes must be unique within their exact parent and kind.");
    }
    jurisdictionCodes.set(codeKey, jurisdiction.id);
  });
  input.jurisdictions.forEach((jurisdiction, index) => {
    const path = `jurisdictions[${index}]`;
    if (jurisdiction.parent === undefined) {
      if (jurisdiction.kind !== "global") add(issues, "required", `${path}.parent`, "Only a global jurisdiction may omit its parent.");
      return;
    }
    if (jurisdiction.kind === "global") {
      add(issues, "inconsistent", `${path}.parent`, "A global jurisdiction must be a root.");
    }
    const parent = jurisdictionByVersion.get(jurisdictionKey(jurisdiction.parent.id, jurisdiction.parent.version));
    if (parent === undefined) {
      add(issues, "missing-reference", `${path}.parent`, "The exact parent jurisdiction version is not in this registry.");
      return;
    }
    if (!isValidRangeWithin(
      jurisdiction.effectiveFrom,
      jurisdiction.effectiveToExclusive,
      parent.effectiveFrom,
      parent.effectiveToExclusive,
    )) {
      add(issues, "out-of-range", `${path}.effectiveFrom`, "A child jurisdiction's effective range must fit inside its exact parent's range.");
    }
    const visited = new Set<string>([jurisdictionKey(jurisdiction.id, jurisdiction.version)]);
    let ancestor: JurisdictionDefinition | undefined = parent;
    while (ancestor !== undefined) {
      const ancestorKey = jurisdictionKey(ancestor.id, ancestor.version);
      if (visited.has(ancestorKey)) {
        add(issues, "circular-reference", `${path}.parent`, "Jurisdiction parent references must be acyclic.");
        break;
      }
      visited.add(ancestorKey);
      ancestor = ancestor.parent === undefined
        ? undefined
        : jurisdictionByVersion.get(jurisdictionKey(ancestor.parent.id, ancestor.parent.version));
    }
  });

  const relationshipIds = new Set<string>();
  input.relationships.forEach((relationship, index) => {
    const path = `relationships[${index}]`;
    validateRelationship(relationship, path, issues);
    if (relationshipIds.has(relationship.id)) add(issues, "duplicate", `${path}.id`, "Relationship identifiers must be unique.");
    relationshipIds.add(relationship.id);
    const jurisdiction = jurisdictionByVersion.get(jurisdictionKey(
      relationship.jurisdiction.id,
      relationship.jurisdiction.version,
    ));
    if (jurisdiction === undefined) {
      add(issues, "missing-reference", `${path}.jurisdiction`, "Relationship must identify an exact jurisdiction version in this registry.");
    } else if (!isValidRangeWithin(
      relationship.effectiveFrom,
      relationship.effectiveToExclusive,
      jurisdiction.effectiveFrom,
      jurisdiction.effectiveToExclusive,
    )) {
      add(issues, "out-of-range", `${path}.effectiveFrom`, "Relationship effective dates must fit inside the jurisdiction definition's effective range.");
    }
  });
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  return cloneAndFreeze(input);
}

/**
 * Resolves an exact jurisdiction version and its parent chain for one date.
 * @param registry Validated registry snapshot.
 * @param query Exact jurisdiction version and as-of date; no version fallback is applied.
 * @returns Frozen root-to-leaf jurisdiction path.
 * @throws JurisdictionPackValidationError If the version is missing, inactive, or the registry is invalid.
 */
export function resolveJurisdictionPath(
  registry: JurisdictionRegistry,
  query: JurisdictionResolutionQuery,
): readonly JurisdictionDefinition[] {
  const validatedRegistry = createJurisdictionRegistry(registry);
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(query.jurisdictionId)) add(issues, "invalid-format", "jurisdictionId", "Jurisdiction identifier is malformed.");
  if (!isPositiveSafeInteger(query.version)) add(issues, "out-of-range", "version", "Jurisdiction version must be positive.");
  if (!isValidAccountingDate(query.asOfDate)) add(issues, "invalid-format", "asOfDate", "As-of date must be a valid accounting date.");
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);

  const byVersion = new Map(validatedRegistry.jurisdictions.map((item) => [
    jurisdictionKey(item.id, item.version),
    item,
  ]));
  const leaf = byVersion.get(jurisdictionKey(query.jurisdictionId, query.version));
  if (leaf === undefined) {
    throw new JurisdictionPackValidationError([{
      code: "missing-reference",
      path: "jurisdictionId",
      message: "The exact jurisdiction ID/version is not registered.",
    }]);
  }
  const path: JurisdictionDefinition[] = [];
  let current: JurisdictionDefinition | undefined = leaf;
  while (current !== undefined) {
    if (!isDateInRange(query.asOfDate, current.effectiveFrom, current.effectiveToExclusive)) {
      throw new JurisdictionPackValidationError([{
        code: "out-of-range",
        path: "asOfDate",
        message: "The requested jurisdiction path is not effective on the selected date.",
      }]);
    }
    path.push(current);
    current = current.parent === undefined
      ? undefined
      : byVersion.get(jurisdictionKey(current.parent.id, current.parent.version));
  }
  return cloneAndFreeze(path.reverse());
}

/**
 * Returns every active jurisdiction assignment for the exact subject and date.
 * @param registry Validated registry snapshot.
 * @param query Exact subject identity and as-of date.
 * @returns Frozen set of all active assignments; multiple jurisdictions are retained.
 * @throws JurisdictionPackValidationError If the subject query or registry is invalid.
 */
export function resolveJurisdictionRelationships(
  registry: JurisdictionRegistry,
  query: JurisdictionRelationshipQuery,
): readonly JurisdictionRelationship[] {
  const validatedRegistry = createJurisdictionRegistry(registry);
  const issues: AccountingValidationIssue[] = [];
  if (!isSupportedSubjectKind(query.subjectKind)) add(issues, "unsupported-value", "subjectKind", "Subject kind is unsupported.");
  if (!isNonEmptyString(query.subjectId, 256)) add(issues, "required", "subjectId", "Subject identifier is required and bounded.");
  if (!isValidAccountingDate(query.asOfDate)) add(issues, "invalid-format", "asOfDate", "As-of date must be a valid accounting date.");
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  const active = validatedRegistry.relationships.filter((relationship) =>
    relationship.subjectKind === query.subjectKind &&
    relationship.subjectId === query.subjectId &&
    isDateInRange(query.asOfDate, relationship.effectiveFrom, relationship.effectiveToExclusive));
  return cloneAndFreeze(active);
}

/**
 * Validates and freezes one metadata-only accounting pack manifest.
 * @param input Versioned pack scope, authority, effective dates, declared topics, limitations, and evidence.
 * @returns Detached immutable manifest.
 * @throws JurisdictionPackValidationError If the manifest is malformed or out of bounds.
 */
export function createAccountingPackManifest(input: AccountingPackManifest): AccountingPackManifest {
  const issues: AccountingValidationIssue[] = [];
  validateManifest(input, issues);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  return cloneAndFreeze(input);
}

/**
 * Selects an exact pack version for an explicit period and caller-resolved scope.
 * @param manifests Candidate immutable manifests; only one exact ID/version may match.
 * @param query API version, jurisdiction ancestry, entity class, period, and optional industry are caller-supplied.
 * @returns Frozen historical selection snapshot, including transition-window overlap metadata.
 * @throws JurisdictionPackValidationError If the requested version, compatibility, scope, or dates do not match.
 */
export function selectAccountingPack(
  manifests: readonly AccountingPackManifest[],
  query: AccountingPackSelectionQuery,
): AccountingPackSelection {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(query.packId)) add(issues, "invalid-format", "packId", "Accounting-pack identifier is malformed.");
  if (!isPositiveSafeInteger(query.version)) add(issues, "out-of-range", "version", "Accounting-pack version must be positive.");
  if (!isNonEmptyString(query.accountingEngineApiVersion, 128)) add(issues, "required", "accountingEngineApiVersion", "Accounting Engine API contract version is required.");
  if (!isValidAccountingDate(query.reportingPeriodStartDate) ||
      !isValidAccountingDate(query.reportingPeriodEndDateExclusive) ||
      query.reportingPeriodEndDateExclusive <= query.reportingPeriodStartDate) {
    add(issues, "inconsistent", "reportingPeriodEndDateExclusive", "Reporting-period dates must form a valid inclusive-start/exclusive-end range.");
  }
  if (!isNonEmptyString(query.entityClass, 128)) add(issues, "required", "entityClass", "Entity class must be explicit.");
  if (!Array.isArray(query.jurisdictions) || query.jurisdictions.length < 1 ||
      query.jurisdictions.length > JURISDICTION_AND_PACK_LIMITS.maxJurisdictions) {
    add(issues, "resource-limit", "jurisdictions", "One to 5,000 caller-resolved jurisdiction versions are required.");
  }
  if (Array.isArray(query.jurisdictions)) {
    query.jurisdictions.forEach((scope, index) => validatePackJurisdictionScope(scope, `jurisdictions[${index}]`, issues));
  }
  if (query.industryCode !== undefined && !isNonEmptyString(query.industryCode, 128)) {
    add(issues, "invalid-value", "industryCode", "Industry code must be non-empty and bounded.");
  }
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);

  const matches = manifests.filter((manifest) =>
    manifest.id === query.packId && manifest.version === query.version);
  if (matches.length !== 1) {
    throw new JurisdictionPackValidationError([{
      code: matches.length === 0 ? "missing-reference" : "duplicate",
      path: "packId",
      message: matches.length === 0
        ? "The exact accounting-pack ID/version is not registered."
        : "More than one manifest uses the requested accounting-pack ID/version.",
    }]);
  }
  const manifest = matches[0];
  if (manifest === undefined) {
    throw new JurisdictionPackValidationError([{
      code: "missing-reference",
      path: "packId",
      message: "The exact accounting-pack ID/version is not registered.",
    }]);
  }
  validateManifest(manifest, issues);
  if (manifest.accountingEngineApiVersion !== query.accountingEngineApiVersion) {
    add(issues, "inconsistent", "accountingEngineApiVersion", "Pack manifest and consuming Accounting Engine API contract versions must match exactly.");
  }
  const periodFits = query.reportingPeriodStartDate >= manifest.effectiveFrom &&
    (manifest.effectiveToExclusive === undefined ||
      query.reportingPeriodEndDateExclusive <= manifest.effectiveToExclusive);
  if (!periodFits) add(issues, "out-of-range", "reportingPeriodStartDate", "The complete reporting period must fit inside the selected pack's effective range.");
  if (!manifest.entityClasses.includes(query.entityClass)) {
    add(issues, "unsupported-value", "entityClass", "The selected pack does not declare this entity class in scope.");
  }
  if (manifest.kind === "industry" &&
      (query.industryCode === undefined || !manifest.industryCodes.includes(query.industryCode))) {
    add(issues, "unsupported-value", "industryCode", "An industry pack requires an explicitly selected industry code within its declared scope.");
  }
  const requestedScopes = new Set(query.jurisdictions.map((scope) =>
    jurisdictionKey(scope.jurisdictionId, scope.jurisdictionVersion)));
  if (!manifest.jurisdictions.some((scope) =>
    requestedScopes.has(jurisdictionKey(scope.jurisdictionId, scope.jurisdictionVersion)))) {
    add(issues, "inconsistent", "jurisdictions", "No caller-resolved jurisdiction version matches the pack's declared scope.");
  }
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);

  const transitionWindowStatus = manifest.transitionFrom === undefined
    ? "not-declared"
    : manifest.transitionToExclusive !== undefined &&
        query.reportingPeriodStartDate < manifest.transitionToExclusive &&
        query.reportingPeriodEndDateExclusive > manifest.transitionFrom
      ? "intersects-window"
      : "outside-window";
  return cloneAndFreeze({
    manifest,
    selectedJurisdictions: query.jurisdictions,
    entityClass: query.entityClass,
    ...(query.industryCode === undefined ? {} : { industryCode: query.industryCode }),
    reportingPeriodStartDate: query.reportingPeriodStartDate,
    reportingPeriodEndDateExclusive: query.reportingPeriodEndDateExclusive,
    transitionWindowStatus,
  });
}

function validateJurisdiction(
  value: JurisdictionDefinition,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(value.id)) add(issues, "invalid-format", `${path}.id`, "Jurisdiction identifier is malformed.");
  if (!isNonEmptyString(value.code, 128)) add(issues, "required", `${path}.code`, "Jurisdiction code is required and bounded.");
  if (!isNonEmptyString(value.name, 256)) add(issues, "required", `${path}.name`, "Jurisdiction name is required and bounded.");
  if (!["global", "supranational", "country", "subnational", "territory", "local"].includes(value.kind)) {
    add(issues, "unsupported-value", `${path}.kind`, "Jurisdiction kind is unsupported.");
  }
  if (!isPositiveSafeInteger(value.version)) add(issues, "out-of-range", `${path}.version`, "Jurisdiction version must be positive.");
  if (!isValidAccountingDate(value.effectiveFrom)) add(issues, "invalid-format", `${path}.effectiveFrom`, "Effective-from date must be valid.");
  if (value.effectiveToExclusive !== undefined &&
      (!isValidAccountingDate(value.effectiveToExclusive) ||
        value.effectiveToExclusive <= value.effectiveFrom)) {
    add(issues, "inconsistent", `${path}.effectiveToExclusive`, "Exclusive effective-to date must be later than effective-from.");
  }
  if (value.parent !== undefined) validatePackJurisdictionScope(value.parent, `${path}.parent`, issues);
  if (!isNonEmptyString(value.authority, 256)) add(issues, "required", `${path}.authority`, "Jurisdiction authority is required.");
  if (!isValidAccountingDate(value.sourceReviewedAt)) add(issues, "invalid-format", `${path}.sourceReviewedAt`, "Source review date must be valid.");
  if (value.sourceReferences.length < 1 || value.sourceReferences.length > JURISDICTION_AND_PACK_LIMITS.maxReferences) {
    add(issues, "resource-limit", `${path}.sourceReferences`, "One to 100 jurisdiction source references are required.");
  }
  value.sourceReferences.forEach((source, index) => validateSource(source, `${path}.sourceReferences[${index}]`, issues));
}

function validateRelationship(
  value: JurisdictionRelationship,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(value.id)) add(issues, "invalid-format", `${path}.id`, "Relationship identifier is malformed.");
  if (!isSupportedSubjectKind(value.subjectKind)) add(issues, "unsupported-value", `${path}.subjectKind`, "Subject kind is unsupported.");
  if (!isNonEmptyString(value.subjectId, 256)) add(issues, "required", `${path}.subjectId`, "Subject identifier is required and bounded.");
  validatePackJurisdictionScope(value.jurisdiction, `${path}.jurisdiction`, issues);
  if (!isValidAccountingDate(value.effectiveFrom)) add(issues, "invalid-format", `${path}.effectiveFrom`, "Relationship effective-from date must be valid.");
  if (value.effectiveToExclusive !== undefined &&
      (!isValidAccountingDate(value.effectiveToExclusive) ||
        value.effectiveToExclusive <= value.effectiveFrom)) {
    add(issues, "inconsistent", `${path}.effectiveToExclusive`, "Relationship exclusive effective-to date must be later than effective-from.");
  }
  validateSource(value.source, `${path}.source`, issues);
}

function validateManifest(
  value: AccountingPackManifest,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(value.id)) add(issues, "invalid-format", "id", "Accounting-pack identifier is malformed.");
  if (!isNonEmptyString(value.code, 128)) add(issues, "required", "code", "Pack code is required and bounded.");
  if (!isNonEmptyString(value.name, 256)) add(issues, "required", "name", "Pack name is required and bounded.");
  if (!["accounting-framework", "local-adoption", "regulatory-prudential", "recordkeeping", "industry", "reporting-export"].includes(value.kind)) {
    add(issues, "unsupported-value", "kind", "Accounting-pack kind is unsupported.");
  }
  if (!isPositiveSafeInteger(value.version)) add(issues, "out-of-range", "version", "Pack version must be positive.");
  if (!isNonEmptyString(value.accountingEngineApiVersion, 128)) add(issues, "required", "accountingEngineApiVersion", "Exact Accounting Engine API contract version is required.");
  if (!isNonEmptyString(value.authority, 256)) add(issues, "required", "authority", "Pack authority is required.");
  if (value.jurisdictions.length < 1 || value.jurisdictions.length > JURISDICTION_AND_PACK_LIMITS.maxJurisdictions) {
    add(issues, "resource-limit", "jurisdictions", "A pack must declare 1 to 5,000 jurisdiction versions.");
  }
  value.jurisdictions.forEach((scope, index) => validatePackJurisdictionScope(scope, `jurisdictions[${index}]`, issues));
  validateUniqueStrings(value.entityClasses, "entityClasses", 100, 128, issues);
  validateUniqueStrings(value.industryCodes, "industryCodes", 100, 128, issues);
  if (value.kind === "industry" && value.industryCodes.length === 0) add(issues, "required", "industryCodes", "An industry pack must declare at least one industry code.");
  if (!isValidAccountingDate(value.effectiveFrom)) add(issues, "invalid-format", "effectiveFrom", "Pack effective-from date must be valid.");
  if (value.effectiveToExclusive !== undefined &&
      (!isValidAccountingDate(value.effectiveToExclusive) ||
        value.effectiveToExclusive <= value.effectiveFrom)) {
    add(issues, "inconsistent", "effectiveToExclusive", "Pack exclusive effective-to date must be later than effective-from.");
  }
  if ((value.transitionFrom === undefined) !== (value.transitionToExclusive === undefined)) {
    add(issues, "inconsistent", "transitionFrom", "Transition windows require both inclusive start and exclusive end dates.");
  }
  if (value.transitionFrom !== undefined && value.transitionToExclusive !== undefined &&
      (!isValidAccountingDate(value.transitionFrom) ||
        !isValidAccountingDate(value.transitionToExclusive) ||
        value.transitionToExclusive <= value.transitionFrom)) {
    add(issues, "inconsistent", "transitionToExclusive", "Transition window must be a valid inclusive-start/exclusive-end date range.");
  }
  validateUniqueStrings(value.declaredTopics, "declaredTopics", JURISDICTION_AND_PACK_LIMITS.maxManifestEntries, 256, issues);
  validateUniqueStrings(value.limitations, "limitations", JURISDICTION_AND_PACK_LIMITS.maxManifestEntries, 2_000, issues);
  if (value.evidence.length < 1) {
    add(issues, "required", "evidence", "A pack must retain test evidence.");
  } else if (value.evidence.length > JURISDICTION_AND_PACK_LIMITS.maxReferences) {
    add(issues, "resource-limit", "evidence", "A pack may retain at most 100 evidence references.");
  }
  value.evidence.forEach((evidence, index) => validateEvidence(evidence, `evidence[${index}]`, issues));
  if (!value.evidence.some((evidence) => evidence.kind === "automated-test" || evidence.kind === "contract-test")) {
    add(issues, "required", "evidence", "A pack must include at least one automated- or contract-test evidence reference.");
  }
  if (value.sourceReferences.length < 1 || value.sourceReferences.length > JURISDICTION_AND_PACK_LIMITS.maxReferences) {
    add(issues, "resource-limit", "sourceReferences", "One to 100 authoritative source references are required.");
  }
  value.sourceReferences.forEach((source, index) => validateSource(source, `sourceReferences[${index}]`, issues));
  if (!isValidAccountingDate(value.sourceReviewedAt)) add(issues, "invalid-format", "sourceReviewedAt", "Source review date must be valid.");
}

function validateEvidence(
  value: AccountingPackEvidence,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!["automated-test", "contract-test", "professional-review"].includes(value.kind)) {
    add(issues, "unsupported-value", `${path}.kind`, "Pack evidence kind is unsupported.");
  }
  validateSource(value.source, `${path}.source`, issues);
}

function validatePackJurisdictionScope(
  value:
    | { readonly id: string; readonly version: number }
    | { readonly jurisdictionId: string; readonly jurisdictionVersion: number },
  path: string,
  issues: AccountingValidationIssue[],
): void {
  const id = "id" in value ? value.id : value.jurisdictionId;
  const version = "version" in value ? value.version : value.jurisdictionVersion;
  if (!isAccountingIdentifier(id)) add(issues, "invalid-format", `${path}.jurisdictionId`, "Jurisdiction identifier is malformed.");
  if (!isPositiveSafeInteger(version)) add(issues, "out-of-range", `${path}.jurisdictionVersion`, "Jurisdiction version must be positive.");
}

function validateSource(
  source: AccountingSourceReference,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(source.system, 128)) add(issues, "required", `${path}.system`, "Source system is required and bounded.");
  if (!isNonEmptyString(source.type, 128)) add(issues, "required", `${path}.type`, "Source type is required and bounded.");
  if (!isNonEmptyString(source.identifier, 256)) add(issues, "required", `${path}.identifier`, "Source identifier is required and bounded.");
  if (source.version !== undefined && !isNonEmptyString(source.version, 128)) {
    add(issues, "invalid-value", `${path}.version`, "Source version must be non-empty and bounded.");
  }
}

function validateUniqueStrings(
  values: readonly string[],
  path: string,
  maximum: number,
  stringLength: number,
  issues: AccountingValidationIssue[],
): void {
  if (values.length > maximum) add(issues, "resource-limit", path, `${path} exceeds its maximum of ${maximum} entries.`);
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (!isNonEmptyString(value, stringLength)) add(issues, "invalid-value", `${path}[${index}]`, "Entries must be non-empty and bounded.");
    if (seen.has(value)) add(issues, "duplicate", `${path}[${index}]`, "Entries must be unique.");
    seen.add(value);
  });
}

function isSupportedSubjectKind(value: string): boolean {
  return ["entity", "establishment", "transaction", "asset", "tax-event", "reporting-artifact"].includes(value);
}

function isDateInRange(date: string, start: string, end?: string): boolean {
  return date >= start && (end === undefined || date < end);
}

function isValidRangeWithin(
  start: string,
  end: string | undefined,
  containerStart: string,
  containerEnd: string | undefined,
): boolean {
  return start >= containerStart &&
    (containerEnd === undefined || (end !== undefined && end <= containerEnd));
}

function jurisdictionKey(id: string, version: number): string {
  return `${id}@${version}`;
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

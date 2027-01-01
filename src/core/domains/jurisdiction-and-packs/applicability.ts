import type {
  AccountingAuditMetadata,
  AccountingSourceReference,
} from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { JurisdictionPackValidationError } from "./errors.js";
import { createAuthoritySourceRegistry } from "./authority-sources.js";
import type {
  ApplicabilityDecisionReview,
  ApplicabilityFact,
  ApplicabilityFactRequirement,
  ApplicabilityFactValueType,
  ApplicabilityPredicate,
  PackApplicabilityAssessment,
  PackApplicabilityAssessmentInput,
  PackApplicabilityRuleSet,
} from "./framework-governance-types.js";

/** Bounded input sizes for declarative applicability logic. */
export const PACK_APPLICABILITY_LIMITS = Object.freeze({
  maxRequiredFacts: 256,
  maxRules: 500,
  maxPredicatesPerRule: 100,
  maxFacts: 512,
  maxEntityClasses: 100,
  maxAuthoritySources: 100,
  maxPredicateSetValues: 256,
  maxDecimalLength: 128,
  maxTextLength: 2_000,
});

/** Validates and freezes one exact, source-backed applicability rule-set version. */
export function createPackApplicabilityRuleSet(input: PackApplicabilityRuleSet): PackApplicabilityRuleSet {
  const issues = validatePackApplicabilityRuleSet(input);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  return cloneAndFreeze(input);
}

/** Validates an applicability rule set without mutating it. */
export function validatePackApplicabilityRuleSet(input: PackApplicabilityRuleSet): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) return Object.freeze([issue("required", "input", "Applicability rule set must be an object.")]);
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Rule-set identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Rule-set version must be positive.");
  if (typeof input.packId !== "string" || !isAccountingIdentifier(input.packId)) add(issues, "invalid-format", "packId", "Exact accounting-pack identifier is malformed.");
  if (!isPositiveSafeInteger(input.packVersion)) add(issues, "out-of-range", "packVersion", "Exact accounting-pack version must be positive.");
  if (!isNonEmptyString(input.packCode, 128)) add(issues, "required", "packCode", "Pack code is required.");
  if (!isRecord(input.jurisdiction)) {
    add(issues, "required", "jurisdiction", "Exact jurisdiction scope is required.");
  } else {
    if (typeof input.jurisdiction.jurisdictionId !== "string" || !isAccountingIdentifier(input.jurisdiction.jurisdictionId)) add(issues, "invalid-format", "jurisdiction.jurisdictionId", "Jurisdiction identifier is malformed.");
    if (typeof input.jurisdiction.jurisdictionVersion !== "number" || !isPositiveSafeInteger(input.jurisdiction.jurisdictionVersion)) add(issues, "out-of-range", "jurisdiction.jurisdictionVersion", "Jurisdiction version must be positive.");
  }
  if (!isNonEmptyString(input.jurisdictionCode, 32)) add(issues, "required", "jurisdictionCode", "Jurisdiction code is required.");
  if (!Array.isArray(input.entityClasses) || input.entityClasses.length === 0 ||
      input.entityClasses.length > PACK_APPLICABILITY_LIMITS.maxEntityClasses) {
    add(issues, "resource-limit", "entityClasses", "Rule set must declare between 1 and 100 entity classes.");
  } else validateUniqueStrings(input.entityClasses, "entityClasses", 128, issues);
  if (typeof input.effectiveFrom !== "string" || !isValidAccountingDate(input.effectiveFrom)) add(issues, "invalid-format", "effectiveFrom", "Rule-set effective-from date is invalid.");
  if (input.effectiveToExclusive !== undefined &&
      (typeof input.effectiveToExclusive !== "string" || !isValidAccountingDate(input.effectiveToExclusive) ||
       typeof input.effectiveFrom !== "string" || input.effectiveToExclusive <= input.effectiveFrom)) {
    add(issues, "inconsistent", "effectiveToExclusive", "Rule-set exclusive end must be later than its effective start.");
  }
  if (!Array.isArray(input.requiredFacts) || input.requiredFacts.length > PACK_APPLICABILITY_LIMITS.maxRequiredFacts) {
    add(issues, "resource-limit", "requiredFacts", "Fact requirements must be an array of at most 256 entries.");
  }
  const factRequirements = new Map<string, ApplicabilityFactRequirement>();
  if (Array.isArray(input.requiredFacts)) {
    input.requiredFacts.forEach((requirement, index) => {
      const path = `requiredFacts[${index}]`;
      if (!isRecord(requirement)) {
        add(issues, "required", path, "Fact requirement must be an object.");
        return;
      }
      if (typeof requirement.code !== "string" || !isNonEmptyString(requirement.code, 128)) add(issues, "required", path + ".code", "Fact code is required.");
      if (!isSupportedFactType(requirement.valueType)) add(issues, "unsupported-value", path + ".valueType", "Fact value type is unsupported.");
      if (typeof requirement.required !== "boolean") add(issues, "invalid-value", path + ".required", "Fact required flag must be boolean.");
      if (typeof requirement.description !== "string" || !isNonEmptyString(requirement.description, PACK_APPLICABILITY_LIMITS.maxTextLength)) {
        add(issues, "required", path + ".description", "Fact description is required and bounded.");
      }
      if (typeof requirement.code === "string") {
        if (factRequirements.has(requirement.code)) add(issues, "duplicate", path + ".code", "Fact codes must be unique.");
        factRequirements.set(requirement.code, requirement as unknown as ApplicabilityFactRequirement);
      }
    });
  }
  if (!Array.isArray(input.rules) || input.rules.length === 0 ||
      input.rules.length > PACK_APPLICABILITY_LIMITS.maxRules) {
    add(issues, "resource-limit", "rules", "Rule set must contain between 1 and 500 rules.");
  }
  const ruleIds = new Set<string>();
  if (Array.isArray(input.rules)) {
    input.rules.forEach((rule, index) => {
      const path = `rules[${index}]`;
      if (!isRecord(rule)) {
        add(issues, "required", path, "Applicability rule must be an object.");
        return;
      }
      if (typeof rule.id !== "string" || !isNonEmptyString(rule.id, 128)) add(issues, "required", path + ".id", "Rule ID is required.");
      if (typeof rule.id === "string") {
        if (ruleIds.has(rule.id)) add(issues, "duplicate", path + ".id", "Rule IDs must be unique.");
        ruleIds.add(rule.id);
      }
      if (rule.outcome !== "applicable" && rule.outcome !== "not-applicable") {
        add(issues, "unsupported-value", path + ".outcome", "Rule outcome must be applicable or not-applicable.");
      }
      if (typeof rule.explanation !== "string" || !isNonEmptyString(rule.explanation, PACK_APPLICABILITY_LIMITS.maxTextLength)) {
        add(issues, "required", path + ".explanation", "Rule explanation is required and bounded.");
      }
      if (!Array.isArray(rule.allOf) || rule.allOf.length === 0 || rule.allOf.length > PACK_APPLICABILITY_LIMITS.maxPredicatesPerRule) {
        add(issues, "required", path + ".allOf", "Each applicability rule must declare between 1 and 100 explicit predicates.");
      } else {
        rule.allOf.forEach((predicate, predicateIndex) =>
          validatePredicate(predicate, `${path}.allOf[${predicateIndex}]`, factRequirements, issues));
      }
    });
  }
  if (!Array.isArray(input.authoritySources) || input.authoritySources.length === 0 ||
      input.authoritySources.length > PACK_APPLICABILITY_LIMITS.maxAuthoritySources) {
    add(issues, "resource-limit", "authoritySources", "At least one and at most 100 exact authority-source references are required.");
  } else validateUniqueSourceReferences(input.authoritySources, "authoritySources", issues);
  if (!["proposed", "professionally-reviewed", "retired"].includes(input.reviewStatus)) {
    add(issues, "unsupported-value", "reviewStatus", "Rule-set review status is unsupported.");
  }
  if (input.reviewStatus === "professionally-reviewed") {
    if (!isRecord(input.professionalReview)) {
      add(issues, "required", "professionalReview", "A professionally-reviewed rule set requires review metadata.");
    } else {
      validateActor(input.professionalReview.reviewer, "professionalReview.reviewer", issues);
      validateSource(input.professionalReview.qualificationReference, "professionalReview.qualificationReference", issues);
      validateSource(input.professionalReview.evidence, "professionalReview.evidence", issues);
      if (typeof input.professionalReview.reviewedAt !== "string" || !isValidAccountingInstant(input.professionalReview.reviewedAt)) {
        add(issues, "invalid-format", "professionalReview.reviewedAt", "Professional review timestamp is invalid.");
      }
      if (isRecord(input.audit) && typeof input.professionalReview.reviewedAt === "string" &&
          isValidAccountingInstant(input.professionalReview.reviewedAt) &&
          typeof input.audit.createdAt === "string" && isValidAccountingInstant(input.audit.createdAt) &&
          input.professionalReview.reviewedAt > input.audit.createdAt) {
        add(issues, "inconsistent", "professionalReview.reviewedAt", "Professional review cannot occur after the rule-set creation timestamp.");
      }
    }
  }
  if (!Array.isArray(input.limitations) || input.limitations.length > 100) {
    add(issues, "resource-limit", "limitations", "Rule-set limitations must be an array of at most 100 entries.");
  } else input.limitations.forEach((value, index) => {
    if (!isNonEmptyString(value, PACK_APPLICABILITY_LIMITS.maxTextLength)) add(issues, "invalid-value", `limitations[${index}]`, "Limitation must be non-empty and bounded.");
  });
  validateAudit(input.audit, "audit", issues);
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

/**
 * Evaluates exact pack applicability using explicit facts and a caller-maintained,
 * professionally reviewed declarative rule set.
 *
 * The evaluator never infers facts from legal form, currency, locale, address, or
 * entity labels. Missing, unverified, expired, or stale-source evidence prevents a
 * definitive outcome. A separate case-specific decision review is mandatory.
 */
export function assessPackApplicability(input: PackApplicabilityAssessmentInput): PackApplicabilityAssessment {
  const inputIssues = validatePackApplicabilityAssessmentInput(input);
  if (inputIssues.length > 0) throw new JurisdictionPackValidationError(inputIssues);

  const { selection, jurisdiction, ruleSet } = input;
  const reasons: PackApplicabilityAssessment["reasons"][number][] = [];
  const matchedRuleIds: string[] = [];
  let decisionBasis: PackApplicabilityAssessment["decisionBasis"] = "not-evaluated";
  let status: PackApplicabilityAssessment["status"] = "indeterminate";

  if (ruleSet.reviewStatus === "retired") {
    reasons.push("rule-set-retired");
  } else if (ruleSet.reviewStatus !== "professionally-reviewed") {
    reasons.push("rule-set-not-reviewed");
    status = "review-required";
  } else {
    const sourceRecords = ruleSet.authoritySources.map((reference) =>
      input.authorityRegistry.records.find((record) =>
        record.id === reference.id && record.version === reference.version));
    if (sourceRecords.some((record) => record === undefined ||
        record.currentness !== "reviewed-current")) {
      reasons.push("source-not-current");
    }
    if (sourceRecords.some((record) => record === undefined ||
        record.reviewLevel === "source-located")) {
      reasons.push("source-review-insufficient");
    }
    for (const record of sourceRecords) {
      if (record === undefined) continue;
      if (record.jurisdictionCode !== ruleSet.jurisdictionCode) reasons.push("source-scope-mismatch");
      if ((record.effectiveFrom !== undefined && record.effectiveFrom > selection.reportingPeriodStartDate) ||
          (record.effectiveToExclusive !== undefined && record.effectiveToExclusive < selection.reportingPeriodEndDateExclusive)) {
        reasons.push("source-outside-effective-window");
      }
    }

    const declaredRequirements = new Map(ruleSet.requiredFacts.map((requirement) => [requirement.code, requirement] as const));
    const factsByCode = new Map(input.facts.map((fact) => [fact.code, fact] as const));
    for (const fact of input.facts) {
      const declared = declaredRequirements.get(fact.code);
      if (declared === undefined) reasons.push("fact-undeclared");
      else if (declared.valueType !== fact.valueType) reasons.push("fact-type-mismatch");
    }
    for (const requirement of ruleSet.requiredFacts) {
      const fact = factsByCode.get(requirement.code);
      if (fact === undefined) {
        if (requirement.required) reasons.push("required-fact-missing");
        continue;
      }
      if (fact.valueType !== requirement.valueType) {
        reasons.push("required-fact-missing");
        continue;
      }
      if (fact.verificationStatus !== "verified" || fact.verifiedAt === undefined ||
          fact.verifiedBy === undefined || fact.verificationEvidence === undefined) {
        reasons.push("fact-unverified");
      }
      if (fact.verifiedAt !== undefined && fact.verifiedAt > input.audit.createdAt) {
        reasons.push("fact-unverified");
      }
      if (fact.effectiveFrom > selection.reportingPeriodStartDate ||
          (fact.effectiveToExclusive !== undefined &&
           fact.effectiveToExclusive < selection.reportingPeriodEndDateExclusive)) {
        reasons.push("fact-outside-effective-window");
      }
      if (!isValidSource(fact.source) || !isValidSource(fact.verificationEvidence)) {
        reasons.push("fact-source-missing");
      }
    }

    const blockingReasons = reasons.length > 0;
    if (!blockingReasons) {
      for (const rule of ruleSet.rules) {
        if (rule.allOf.every((predicate) => evaluatePredicate(predicate, factsByCode))) {
          matchedRuleIds.push(rule.id);
        }
      }
      if (matchedRuleIds.length === 0) {
        decisionBasis = "no-rule-matched";
        reasons.push("no-rule-matched");
      } else {
        const outcomes = new Set(ruleSet.rules
          .filter((rule) => matchedRuleIds.includes(rule.id))
          .map((rule) => rule.outcome));
        if (outcomes.size > 1) {
          decisionBasis = "conflicting-rules";
          reasons.push("conflicting-rules");
          status = "conflicting";
        } else {
          decisionBasis = "all-matching-rules-agree";
          if (input.decisionReview === undefined) {
            reasons.push("decision-review-missing");
            status = "review-required";
          } else if (input.decisionReview.decision === "rejected") {
            reasons.push("decision-review-rejected");
            status = "rejected";
          } else {
            status = outcomes.has("applicable") ? "applicable" : "not-applicable";
          }
        }
      }
    }
  }

  return cloneAndFreeze({
    id: input.id,
    version: input.version,
    pack: Object.freeze({
      id: selection.manifest.id,
      version: selection.manifest.version,
      code: selection.manifest.code,
    }),
    ruleSet: Object.freeze({ id: ruleSet.id, version: ruleSet.version }),
    jurisdiction: Object.freeze({
      id: jurisdiction.id,
      version: jurisdiction.version,
      code: jurisdiction.code,
    }),
    entityClass: selection.entityClass,
    reportingPeriodStartDate: selection.reportingPeriodStartDate,
    reportingPeriodEndDateExclusive: selection.reportingPeriodEndDateExclusive,
    status,
    matchedRuleIds: Object.freeze(matchedRuleIds),
    reasons: Object.freeze([...new Set(reasons)]),
    authorityRegistry: Object.freeze({
      id: input.authorityRegistry.id,
      version: input.authorityRegistry.version,
      reviewedAt: input.authorityRegistry.reviewedAt,
    }),
    authoritySources: ruleSet.authoritySources,
    factSources: Object.freeze(input.facts.map((fact) => fact.source)),
    ...(input.decisionReview === undefined ? {} : { decisionReview: input.decisionReview }),
    decisionBasis,
    assessmentBoundary: "explicit-reviewed-rule-set",
    audit: input.audit,
  });
}

/** Validates assessment scope and trust boundaries before evaluation. */
export function validatePackApplicabilityAssessmentInput(
  input: PackApplicabilityAssessmentInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) return Object.freeze([issue("required", "input", "Applicability assessment input must be an object.")]);
  if (typeof input.id !== "string" || !isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Assessment identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Assessment version must be positive.");
  if (!isRecord(input.selection) || !isRecord(input.selection.manifest)) {
    add(issues, "required", "selection", "An exact Accounting Pack selection is required.");
  } else {
    if (typeof input.selection.manifest.id !== "string" || !isAccountingIdentifier(input.selection.manifest.id) ||
        typeof input.selection.manifest.version !== "number" || !isPositiveSafeInteger(input.selection.manifest.version)) {
      add(issues, "invalid-value", "selection.manifest", "Pack selection must retain an exact pack ID/version.");
    }
  }
  if (!isRecord(input.jurisdiction)) {
    add(issues, "required", "jurisdiction", "Exact jurisdiction definition is required.");
  } else {
    if (typeof input.jurisdiction.id !== "string" || !isAccountingIdentifier(input.jurisdiction.id) ||
        typeof input.jurisdiction.version !== "number" || !isPositiveSafeInteger(input.jurisdiction.version) ||
        typeof input.jurisdiction.code !== "string" || !isNonEmptyString(input.jurisdiction.code, 128)) {
      add(issues, "invalid-value", "jurisdiction", "Exact jurisdiction ID/version is malformed.");
    }
  }
  if (!isRecord(input.ruleSet)) {
    add(issues, "required", "ruleSet", "Applicability rule set is required.");
  } else {
    issues.push(...validatePackApplicabilityRuleSet(input.ruleSet).map((item) => ({
      ...item,
      path: "ruleSet." + item.path,
    })));
  }
  if (!isRecord(input.authorityRegistry)) {
    add(issues, "required", "authorityRegistry", "Authority-source registry is required.");
  } else {
    try {
      createAuthoritySourceRegistry(input.authorityRegistry);
    } catch {
      add(issues, "invalid-value", "authorityRegistry", "Authority-source registry failed validation.");
    }
  }

  if (isRecord(input.selection) && isRecord(input.selection.manifest) &&
      isRecord(input.jurisdiction) && isRecord(input.ruleSet)) {
    const manifest = input.selection.manifest;
    const selectedJurisdictions = Array.isArray(input.selection.selectedJurisdictions)
      ? input.selection.selectedJurisdictions
      : [];
    const jurisdiction = input.jurisdiction;
    const ruleSet = input.ruleSet;
    if (ruleSet.packId !== manifest.id || ruleSet.packVersion !== manifest.version ||
        ruleSet.packCode !== manifest.code) {
      add(issues, "inconsistent", "ruleSet.pack", "Rule set must target the exact selected pack ID, version, and code.");
    }
    if (!isRecord(ruleSet.jurisdiction) || !Array.isArray(ruleSet.entityClasses) ||
        ruleSet.jurisdiction.jurisdictionId !== jurisdiction.id ||
        ruleSet.jurisdiction.jurisdictionVersion !== jurisdiction.version ||
        ruleSet.jurisdictionCode !== jurisdiction.code ||
        !Array.isArray(manifest.jurisdictions) ||
        !manifest.jurisdictions.some((item) => isRecord(item) &&
          item.jurisdictionId === jurisdiction.id && item.jurisdictionVersion === jurisdiction.version) ||
        !selectedJurisdictions.some((item) => isRecord(item) &&
          item.jurisdictionId === jurisdiction.id && item.jurisdictionVersion === jurisdiction.version)) {
      add(issues, "inconsistent", "jurisdiction", "Assessed jurisdiction must be declared by the exact pack manifest and rule set and be one of the caller-selected jurisdiction versions.");
    }
    if (!Array.isArray(ruleSet.entityClasses) || !ruleSet.entityClasses.includes(input.selection.entityClass) ||
        !Array.isArray(manifest.entityClasses) || !manifest.entityClasses.includes(input.selection.entityClass)) {
      add(issues, "unsupported-value", "selection.entityClass", "Selected entity class must be declared by both the exact pack manifest and rule set.");
    }
    if (typeof input.selection.reportingPeriodStartDate !== "string" ||
        typeof input.selection.reportingPeriodEndDateExclusive !== "string" ||
        !isValidAccountingDate(input.selection.reportingPeriodStartDate) ||
        !isValidAccountingDate(input.selection.reportingPeriodEndDateExclusive) ||
        typeof ruleSet.effectiveFrom !== "string" || !isValidAccountingDate(ruleSet.effectiveFrom) ||
        typeof manifest.effectiveFrom !== "string" || !isValidAccountingDate(manifest.effectiveFrom) ||
        input.selection.reportingPeriodStartDate >= input.selection.reportingPeriodEndDateExclusive ||
        input.selection.reportingPeriodStartDate < ruleSet.effectiveFrom ||
        input.selection.reportingPeriodStartDate < manifest.effectiveFrom ||
        (ruleSet.effectiveToExclusive !== undefined &&
         (typeof ruleSet.effectiveToExclusive !== "string" || !isValidAccountingDate(ruleSet.effectiveToExclusive) ||
          input.selection.reportingPeriodEndDateExclusive > ruleSet.effectiveToExclusive)) ||
        (manifest.effectiveToExclusive !== undefined &&
         (typeof manifest.effectiveToExclusive !== "string" || !isValidAccountingDate(manifest.effectiveToExclusive) ||
          input.selection.reportingPeriodEndDateExclusive > manifest.effectiveToExclusive))) {
      add(issues, "out-of-range", "selection.reportingPeriodStartDate", "The full reporting period must fit inside the rule-set effective window.");
    }
  }

  if (!Array.isArray(input.facts) || input.facts.length > PACK_APPLICABILITY_LIMITS.maxFacts) {
    add(issues, "resource-limit", "facts", "Facts must be an array of at most 512 entries.");
  } else {
    const seen = new Set<string>();
    input.facts.forEach((fact, index) => {
      const path = `facts[${index}]`;
      if (!isRecord(fact)) {
        add(issues, "required", path, "Applicability fact must be an object.");
        return;
      }
      if (typeof fact.code !== "string" || !isNonEmptyString(fact.code, 128)) add(issues, "required", path + ".code", "Fact code is required.");
      if (typeof fact.code === "string") {
        if (seen.has(fact.code)) add(issues, "duplicate", path + ".code", "Only one value per fact code may be supplied to an assessment.");
        seen.add(fact.code);
      }
      if (!isSupportedFactType(fact.valueType)) add(issues, "unsupported-value", path + ".valueType", "Fact value type is unsupported.");
      if (!isValidFactValue(fact.valueType, fact.value)) add(issues, "invalid-value", path + ".value", "Fact value does not match its declared type.");
      if (typeof fact.effectiveFrom !== "string" || !isValidAccountingDate(fact.effectiveFrom)) add(issues, "invalid-format", path + ".effectiveFrom", "Fact effective-from date is invalid.");
      if (fact.effectiveToExclusive !== undefined &&
          (typeof fact.effectiveToExclusive !== "string" || !isValidAccountingDate(fact.effectiveToExclusive) ||
           typeof fact.effectiveFrom !== "string" || fact.effectiveToExclusive <= fact.effectiveFrom)) {
        add(issues, "inconsistent", path + ".effectiveToExclusive", "Fact exclusive end must be later than effective-from.");
      }
      if (typeof fact.observedAt !== "string" || !isValidAccountingInstant(fact.observedAt)) add(issues, "invalid-format", path + ".observedAt", "Fact observation timestamp is invalid.");
      if (!isValidSource(fact.source)) add(issues, "invalid-value", path + ".source", "Fact source reference is invalid.");
      if (fact.verificationStatus !== "verified" && fact.verificationStatus !== "unverified") {
        add(issues, "unsupported-value", path + ".verificationStatus", "Fact verification state is unsupported.");
      }
      if (fact.verifiedAt !== undefined && (typeof fact.verifiedAt !== "string" || !isValidAccountingInstant(fact.verifiedAt))) {
        add(issues, "invalid-format", path + ".verifiedAt", "Fact verification timestamp is invalid.");
      }
      if (fact.verifiedBy !== undefined) validateActor(fact.verifiedBy, path + ".verifiedBy", issues);
      if (fact.verificationEvidence !== undefined && !isValidSource(fact.verificationEvidence)) {
        add(issues, "invalid-value", path + ".verificationEvidence", "Fact verification evidence reference is invalid.");
      }
      if (fact.verificationStatus === "verified" &&
          (fact.verifiedAt === undefined || fact.verifiedBy === undefined || fact.verificationEvidence === undefined)) {
        add(issues, "required", path + ".verificationEvidence", "A verified fact requires verifier, timestamp, and evidence.");
      }
      if (typeof fact.observedAt === "string" && isValidAccountingInstant(fact.observedAt) && isRecord(input.audit) &&
          typeof input.audit.createdAt === "string" && isValidAccountingInstant(input.audit.createdAt) &&
          fact.observedAt > input.audit.createdAt) {
        add(issues, "inconsistent", path + ".observedAt", "Fact observation cannot occur after the assessment creation time.");
      }
    });
  }
  if (input.decisionReview !== undefined) {
    validateDecisionReview(input.decisionReview, "decisionReview", issues);
    if (isRecord(input.decisionReview) && isRecord(input.audit) &&
        typeof input.decisionReview.reviewedAt === "string" && isValidAccountingInstant(input.decisionReview.reviewedAt) &&
        typeof input.audit.createdAt === "string" && isValidAccountingInstant(input.audit.createdAt) &&
        input.decisionReview.reviewedAt > input.audit.createdAt) {
      add(issues, "inconsistent", "decisionReview.reviewedAt", "Decision review cannot occur after the assessment creation timestamp.");
    }
  }
  validateAudit(input.audit, "audit", issues);
  if (isRecord(input.authorityRegistry) && typeof input.authorityRegistry.reviewedAt === "string" &&
      isValidAccountingDate(input.authorityRegistry.reviewedAt) && isRecord(input.audit) &&
      typeof input.audit.createdAt === "string" && isValidAccountingInstant(input.audit.createdAt) &&
      input.authorityRegistry.reviewedAt > input.audit.createdAt.slice(0, 10)) {
    add(issues, "inconsistent", "authorityRegistry.reviewedAt", "Authority registry review date cannot be after the applicability assessment creation date.");
  }
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function validatePredicate(
  value: unknown,
  path: string,
  requirements: ReadonlyMap<string, ApplicabilityFactRequirement>,
  issues: AccountingValidationIssue[],
): void {
  if (!isRecord(value) || typeof value.factCode !== "string" || !isNonEmptyString(value.factCode, 128)) {
    add(issues, "required", path, "Predicate must identify a valid fact code.");
    return;
  }
  const requirement = requirements.get(value.factCode);
  if (requirement === undefined) {
    add(issues, "missing-reference", path + ".factCode", "Every predicate must reference a declared fact requirement.");
    return;
  }
  const operator = value.operator;
  if (![
    "equals", "not-equals", "one-of", "not-one-of", "present", "absent",
    "date-on-or-before", "date-after", "decimal-at-least", "decimal-less-than",
  ].includes(String(operator))) {
    add(issues, "unsupported-value", path + ".operator", "Predicate operator is unsupported.");
    return;
  }
  if (operator === "present" || operator === "absent") return;
  if (operator === "one-of" || operator === "not-one-of") {
    if (!Array.isArray(value.values) || value.values.length === 0 ||
        value.values.length > PACK_APPLICABILITY_LIMITS.maxPredicateSetValues ||
        value.values.some((item) => !isValidFactValue(requirement.valueType, item))) {
      add(issues, "invalid-value", path + ".values", "Set-membership predicate requires at least one value matching the declared fact type.");
    }
    return;
  }
  if (!isValidFactValue(requirement.valueType, value.value)) {
    add(issues, "invalid-value", path + ".value", "Predicate value must match the declared fact type.");
  }
  if ((operator === "date-on-or-before" || operator === "date-after") && requirement.valueType !== "date") {
    add(issues, "inconsistent", path + ".operator", "Date predicates require a date fact.");
  }
  if ((operator === "decimal-at-least" || operator === "decimal-less-than") && requirement.valueType !== "decimal") {
    add(issues, "inconsistent", path + ".operator", "Decimal predicates require a decimal fact.");
  }
}

function evaluatePredicate(predicate: ApplicabilityPredicate, facts: ReadonlyMap<string, ApplicabilityFact>): boolean {
  const fact = facts.get(predicate.factCode);
  if (predicate.operator === "absent") return fact === undefined;
  if (predicate.operator === "present") return fact !== undefined;
  if (fact === undefined) return false;
  switch (predicate.operator) {
    case "equals": return fact.value === predicate.value;
    case "not-equals": return fact.value !== predicate.value;
    case "one-of": return predicate.values.includes(fact.value);
    case "not-one-of": return !predicate.values.includes(fact.value);
    case "date-on-or-before": return typeof fact.value === "string" && fact.value <= predicate.value;
    case "date-after": return typeof fact.value === "string" && fact.value > predicate.value;
    case "decimal-at-least": return typeof fact.value === "string" && compareDecimal(fact.value, predicate.value) >= 0;
    case "decimal-less-than": return typeof fact.value === "string" && compareDecimal(fact.value, predicate.value) < 0;
  }
}

function compareDecimal(left: string, right: string): number {
  const leftParts = decimalParts(left);
  const rightParts = decimalParts(right);
  if (leftParts === undefined || rightParts === undefined) return Number.NaN;
  const scale = Math.max(leftParts.scale, rightParts.scale);
  const leftValue = leftParts.sign * leftParts.magnitude * (10n ** BigInt(scale - leftParts.scale));
  const rightValue = rightParts.sign * rightParts.magnitude * (10n ** BigInt(scale - rightParts.scale));
  return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
}

function decimalParts(value: string): { sign: bigint; magnitude: bigint; scale: number } | undefined {
  if (value.length > PACK_APPLICABILITY_LIMITS.maxDecimalLength) return undefined;
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (match === null) return undefined;
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  const integer = match[2] ?? "0";
  return {
    sign: match[1] === "-" ? -1n : 1n,
    magnitude: BigInt(integer + fraction),
    scale: fraction.length,
  };
}

function validateDecisionReview(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    add(issues, "required", path, "Decision review must be an object.");
    return;
  }
  if (value.decision !== "approved" && value.decision !== "rejected") add(issues, "unsupported-value", path + ".decision", "Decision review must be approved or rejected.");
  validateActor(value.reviewer, path + ".reviewer", issues);
  validateSource(value.qualificationReference, path + ".qualificationReference", issues);
  validateSource(value.evidence, path + ".evidence", issues);
  if (typeof value.reviewedAt !== "string" || !isValidAccountingInstant(value.reviewedAt)) add(issues, "invalid-format", path + ".reviewedAt", "Decision review timestamp is invalid.");
}

function validateAudit(value: AccountingAuditMetadata, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Audit metadata is required.");
    return;
  }
  if (!isValidAccountingInstant(value.createdAt)) add(issues, "invalid-format", path + ".createdAt", "Audit timestamp is invalid.");
  validateActor(value.createdBy, path + ".createdBy", issues);
  validateSource(value.source, path + ".source", issues);
}

function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value) || typeof value.id !== "string" || !isNonEmptyString(value.id, 128) ||
      typeof value.kind !== "string" || !["user", "system", "service", "integration"].includes(value.kind)) {
    add(issues, "invalid-value", path, "Actor reference is invalid.");
  }
}

function validateSource(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isValidSource(value)) add(issues, "invalid-value", path, "Source reference is invalid.");
}

function isValidSource(value: unknown): value is AccountingSourceReference {
  if (!isRecord(value)) return false;
  return typeof value.system === "string" && isNonEmptyString(value.system, 128) &&
    typeof value.type === "string" && isNonEmptyString(value.type, 128) &&
    typeof value.identifier === "string" && isNonEmptyString(value.identifier, 256) &&
    (value.version === undefined || (typeof value.version === "string" && isNonEmptyString(value.version, 128)));
}

function isSupportedFactType(value: unknown): value is ApplicabilityFactValueType {
  return value === "string" || value === "boolean" || value === "date" || value === "decimal";
}

function isValidFactValue(type: unknown, value: unknown): boolean {
  if (type === "boolean") return typeof value === "boolean";
  if (type === "string") return typeof value === "string" && isNonEmptyString(value, 2_000);
  if (type === "date") return typeof value === "string" && isValidAccountingDate(value);
  if (type === "decimal") return typeof value === "string" && value.length <= PACK_APPLICABILITY_LIMITS.maxDecimalLength && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value);
  return false;
}

function validateUniqueStrings(values: readonly string[], path: string, maxLength: number, issues: AccountingValidationIssue[]): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (!isNonEmptyString(value, maxLength)) add(issues, "invalid-value", `${path}[${index}]`, "Value must be non-empty and bounded.");
    if (seen.has(value)) add(issues, "duplicate", `${path}[${index}]`, "Values must be unique.");
    seen.add(value);
  });
}

function validateUniqueSourceReferences(
  values: readonly { readonly id: string; readonly version: number }[],
  path: string,
  issues: AccountingValidationIssue[],
): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (!isAccountingIdentifier(value.id) || !isPositiveSafeInteger(value.version)) {
      add(issues, "invalid-value", `${path}[${index}]`, "Source reference requires an exact ID and positive version.");
    }
    const key = `${value.id}@${value.version}`;
    if (seen.has(key)) add(issues, "duplicate", `${path}[${index}]`, "Exact source references must be unique.");
    seen.add(key);
  });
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

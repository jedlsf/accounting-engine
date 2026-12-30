import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
} from "../common/validation.js";
import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type {
  AccountingFrameworkBasisSnapshot,
  AccountingFrameworkFamily,
  AccountingFrameworkProfile,
  AccountingFrameworkSelection,
} from "./types.js";

const FRAMEWORK_FAMILIES: readonly AccountingFrameworkFamily[] = [
  "pfrs-accounting-standards",
  "pfrs-for-smes",
  "pfrs-for-small-entities",
  "ifrs-accounting-standards",
];

/** Resource bounds for framework profiles and source-backed selection metadata. */
export const ACCOUNTING_FRAMEWORK_LIMITS = Object.freeze({
  /** Maximum source references retained by one profile. */
  maxSourceReferences: 50,
  /** Maximum limitation statements retained by one profile. */
  maxLimitations: 100,
});

/** Validates a framework profile's identity, version, effective dates, and provenance. */
export function validateAccountingFrameworkProfile(
  profile: AccountingFrameworkProfile,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(profile.id)) add(issues, "invalid-format", "id", "Framework profile identifier is malformed.");
  if (!isNonEmptyString(profile.code, 128)) add(issues, "required", "code", "Framework code is required and bounded.");
  if (!isNonEmptyString(profile.name, 256)) add(issues, "required", "name", "Framework name is required and bounded.");
  if (!FRAMEWORK_FAMILIES.includes(profile.family)) add(issues, "unsupported-value", "family", "Framework family is not supported by the initial registry.");
  if (!isNonEmptyString(profile.jurisdictionCode, 8)) add(issues, "required", "jurisdictionCode", "Jurisdiction code is required and bounded.");
  if (profile.jurisdictionCode !== "GLOBAL" && !/^[A-Z]{2}$/.test(profile.jurisdictionCode)) {
    add(issues, "invalid-format", "jurisdictionCode", "Jurisdiction must be GLOBAL or an uppercase ISO alpha-2 code.");
  }
  if (!isNonEmptyString(profile.authority, 256)) add(issues, "required", "authority", "Framework authority is required and bounded.");
  if (!isNonEmptyString(profile.edition, 256)) add(issues, "required", "edition", "Framework edition is required and bounded.");
  if (!isPositiveSafeInteger(profile.version)) add(issues, "out-of-range", "version", "Framework profile version must be a positive safe integer.");
  if (!["locally-adopted", "international-reference"].includes(profile.adoptionStatus)) {
    add(issues, "unsupported-value", "adoptionStatus", "Framework adoption status is unsupported.");
  }
  if (profile.implementationStatus !== "metadata-only") {
    add(issues, "unsupported-value", "implementationStatus", "This registry version supports metadata-only framework profiles.");
  }
  if (!["profile-window", "standard-specific"].includes(profile.effectiveDateModel)) {
    add(issues, "unsupported-value", "effectiveDateModel", "Effective-date model is unsupported.");
  }
  if (profile.effectiveDateModel === "profile-window") {
    if (profile.effectiveFrom === undefined || !isValidAccountingDate(profile.effectiveFrom)) {
      add(issues, "invalid-format", "effectiveFrom", "A profile-window edition requires a valid effective-from date.");
    }
    if (profile.effectiveToExclusive !== undefined &&
        (!isValidAccountingDate(profile.effectiveToExclusive) ||
         (profile.effectiveFrom !== undefined && profile.effectiveToExclusive <= profile.effectiveFrom))) {
      add(issues, "inconsistent", "effectiveToExclusive", "Exclusive effective-to date must be valid and later than effective-from.");
    }
  } else if (profile.effectiveFrom !== undefined || profile.effectiveToExclusive !== undefined) {
    add(issues, "inconsistent", "effectiveDateModel", "Standard-specific profiles must not claim one universal profile effective window.");
  }
  if (typeof profile.earlyApplicationPermitted !== "boolean") {
    add(issues, "invalid-value", "earlyApplicationPermitted", "Early-application permission must be explicit.");
  }
  if (profile.earlyApplicationPermitted && profile.effectiveDateModel !== "profile-window") {
    add(issues, "inconsistent", "earlyApplicationPermitted", "Early application requires a profile-level effective date.");
  }
  if (typeof profile.requiresEligibilityAttestation !== "boolean") {
    add(issues, "invalid-value", "requiresEligibilityAttestation", "Eligibility-attestation requirement must be explicit.");
  }
  if (profile.adoptedOrPublishedDate !== undefined && !isValidAccountingDate(profile.adoptedOrPublishedDate)) {
    add(issues, "invalid-format", "adoptedOrPublishedDate", "Adoption/publication date must be a valid accounting date.");
  }
  if (!isValidAccountingDate(profile.sourceReviewedAt)) add(issues, "invalid-format", "sourceReviewedAt", "Source review date must be a valid accounting date.");
  if (profile.sourceReferences.length < 1 || profile.sourceReferences.length > ACCOUNTING_FRAMEWORK_LIMITS.maxSourceReferences) {
    add(issues, "resource-limit", "sourceReferences", "A profile must retain between 1 and 50 source references.");
  }
  profile.sourceReferences.forEach((source, index) => validateSource(source, "sourceReferences[" + index + "]", issues));
  if (profile.limitations.length > ACCOUNTING_FRAMEWORK_LIMITS.maxLimitations) {
    add(issues, "resource-limit", "limitations", "A profile may retain at most 100 limitation statements.");
  }
  profile.limitations.forEach((limitation, index) => {
    if (!isNonEmptyString(limitation, 2_000)) add(issues, "invalid-value", "limitations[" + index + "]", "Limitation statements must be non-empty and at most 2,000 characters.");
  });
  return Object.freeze(issues);
}

/** Validates the immutable selection snapshot that a report must retain for reproducibility. */
export function validateAccountingFrameworkSelection(
  selection: AccountingFrameworkSelection,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  issues.push(...validateAccountingFrameworkProfile(selection.profile).map((issue) => ({
    ...issue,
    path: "profile." + issue.path,
  })));
  validateBasisSnapshot(selection.accountingBasis, "accountingBasis", issues);
  if (!isNonEmptyString(selection.entityJurisdictionCode, 8)) add(issues, "required", "entityJurisdictionCode", "Entity jurisdiction is required.");
  if (!isValidAccountingDate(selection.reportingPeriodStartDate)) add(issues, "invalid-format", "reportingPeriodStartDate", "Reporting-period start must be a valid accounting date.");
  if (!isValidAccountingDate(selection.reportingPeriodEndDateExclusive) ||
      selection.reportingPeriodEndDateExclusive <= selection.reportingPeriodStartDate) {
    add(issues, "inconsistent", "reportingPeriodEndDateExclusive", "Reporting-period end must be valid and later than its start.");
  }
  const familyMatches = selection.profile.family.startsWith("pfrs-")
    ? selection.accountingBasis.family === "PFRS"
    : selection.accountingBasis.family === "IFRS";
  if (!familyMatches) add(issues, "inconsistent", "accountingBasis.family", "Accounting-basis family does not match the selected framework profile.");
  if (selection.profile.jurisdictionCode !== "GLOBAL" &&
      selection.entityJurisdictionCode !== selection.profile.jurisdictionCode) {
    add(issues, "inconsistent", "entityJurisdictionCode", "The selected local framework profile does not match the entity jurisdiction.");
  }
  if (selection.profile.jurisdictionCode !== "GLOBAL" &&
      selection.accountingBasis.jurisdictionCode !== undefined &&
      selection.accountingBasis.jurisdictionCode !== selection.profile.jurisdictionCode) {
    add(issues, "inconsistent", "accountingBasis.jurisdictionCode", "The accounting basis jurisdiction does not match the selected local framework.");
  }

  if (selection.profile.effectiveDateModel === "profile-window") {
    const effectiveFrom = selection.profile.effectiveFrom;
    const effectiveTo = selection.profile.effectiveToExclusive;
    if (effectiveFrom !== undefined && selection.reportingPeriodStartDate < effectiveFrom) {
      if (selection.applicationMode !== "early-application" || !selection.profile.earlyApplicationPermitted) {
        add(issues, "out-of-range", "applicationMode", "This reporting period begins before the profile effective date and requires a permitted early-application election.");
      }
    } else if (selection.applicationMode === "early-application") {
      add(issues, "inconsistent", "applicationMode", "Early application is only valid when the reporting period begins before the ordinary effective date.");
    }
    if (effectiveTo !== undefined && selection.reportingPeriodStartDate >= effectiveTo) {
      add(issues, "out-of-range", "reportingPeriodStartDate", "The selected profile is no longer effective for this reporting-period start date.");
    } else if (effectiveTo !== undefined && selection.reportingPeriodEndDateExclusive > effectiveTo) {
      add(issues, "out-of-range", "reportingPeriodEndDateExclusive", "The reporting period extends beyond the selected profile effective window.");
    }
    if (selection.standardDateAttestation !== undefined) {
      validateSource(selection.standardDateAttestation, "standardDateAttestation", issues);
    }
  } else {
    if (selection.applicationMode !== "standard-date-attested") {
      add(issues, "inconsistent", "applicationMode", "A standard-specific profile requires a recorded standard-date review.");
    }
    if (selection.standardDateAttestation === undefined) {
      add(issues, "required", "standardDateAttestation", "Standard-specific adoption dates require source-backed review evidence.");
    } else {
      validateSource(selection.standardDateAttestation, "standardDateAttestation", issues);
    }
  }

  if (selection.profile.requiresEligibilityAttestation && selection.eligibilityAttestation === undefined) {
    add(issues, "required", "eligibilityAttestation", "This profile requires source-backed entity-eligibility evidence.");
  }
  if (selection.eligibilityAttestation !== undefined) {
    validateSource(selection.eligibilityAttestation, "eligibilityAttestation", issues);
  }
  if (!["ordinary", "early-application", "standard-date-attested"].includes(selection.applicationMode)) {
    add(issues, "unsupported-value", "applicationMode", "Framework application mode is unsupported.");
  }
  return Object.freeze(issues);
}

function validateBasisSnapshot(
  basis: AccountingFrameworkBasisSnapshot,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(basis.id)) add(issues, "invalid-format", path + ".id", "Accounting-basis identifier is malformed.");
  if (!isNonEmptyString(basis.code, 128)) add(issues, "required", path + ".code", "Accounting-basis code is required.");
  if (!isNonEmptyString(basis.name, 256)) add(issues, "required", path + ".name", "Accounting-basis name is required.");
  if (!["IFRS", "PFRS", "US_GAAP", "IPSAS", "LOCAL_GAAP", "MANAGEMENT", "OTHER"].includes(basis.family)) {
    add(issues, "unsupported-value", path + ".family", "Accounting-basis family is unsupported.");
  }
  if (!isNonEmptyString(basis.authority, 256)) add(issues, "required", path + ".authority", "Accounting-basis authority is required.");
  if (!isPositiveSafeInteger(basis.version)) add(issues, "out-of-range", path + ".version", "Accounting-basis version must be positive.");
  if (basis.jurisdictionCode !== undefined && !isNonEmptyString(basis.jurisdictionCode, 8)) {
    add(issues, "invalid-value", path + ".jurisdictionCode", "Accounting-basis jurisdiction must be non-empty and bounded.");
  }
}

function validateSource(
  source: AccountingSourceReference,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(source.system, 128)) add(issues, "required", path + ".system", "Source system is required and bounded.");
  if (!isNonEmptyString(source.type, 128)) add(issues, "required", path + ".type", "Source type is required and bounded.");
  if (!isNonEmptyString(source.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (source.version !== undefined && !isNonEmptyString(source.version, 128)) {
    add(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded.");
  }
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

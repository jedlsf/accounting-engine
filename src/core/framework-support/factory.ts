import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { AccountingFrameworkResolutionError, AccountingFrameworkValidationError } from "./errors.js";
import { resolveAccountingFrameworkBasisFamily, validateAccountingFrameworkProfile, validateAccountingFrameworkSelection } from "./validation.js";
import type {
  AccountingFrameworkProfile,
  AccountingFrameworkProfileInput,
  AccountingFrameworkResolutionQuery,
  AccountingFrameworkSelection,
} from "./types.js";

/** Validates, detaches, and recursively freezes one immutable framework-profile version. */
export function createAccountingFrameworkProfile(
  input: AccountingFrameworkProfileInput,
): AccountingFrameworkProfile {
  const issues = validateAccountingFrameworkProfile(input);
  if (issues.length > 0) throw new AccountingFrameworkValidationError(issues);
  return cloneAndFreeze(input);
}

/** Resolves an explicitly requested profile/version for one reporting period. */
export function resolveAccountingFrameworkProfile(
  profiles: readonly AccountingFrameworkProfile[],
  query: AccountingFrameworkResolutionQuery,
): AccountingFrameworkSelection {
  const queryIssues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(query.profileId)) {
    queryIssues.push({ code: "invalid-format" as const, path: "profileId", message: "Framework profile identifier is malformed." });
  }
  if (!isPositiveSafeInteger(query.profileVersion)) {
    queryIssues.push({ code: "out-of-range" as const, path: "profileVersion", message: "Framework profile version must be a positive safe integer." });
  }
  if (!isValidAccountingDate(query.reportingPeriodStartDate)) {
    queryIssues.push({ code: "invalid-format" as const, path: "reportingPeriodStartDate", message: "Reporting-period start must be a valid accounting date." });
  }
  if (!isValidAccountingDate(query.reportingPeriodEndDateExclusive) ||
      query.reportingPeriodEndDateExclusive <= query.reportingPeriodStartDate) {
    queryIssues.push({ code: "inconsistent" as const, path: "reportingPeriodEndDateExclusive", message: "Reporting-period end must be valid and later than its start." });
  }
  if (!isNonEmptyString(query.entityJurisdictionCode, 32) || !/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/.test(query.entityJurisdictionCode)) {
    queryIssues.push({ code: "required" as const, path: "entityJurisdictionCode", message: "Entity jurisdiction code is required." });
  }
  if (queryIssues.length > 0) throw new AccountingFrameworkValidationError(queryIssues);

  const matches = profiles.filter((profile) =>
    profile.id === query.profileId && profile.version === query.profileVersion);
  if (matches.length !== 1) {
    throw new AccountingFrameworkResolutionError(matches.length, {
      profileId: query.profileId,
      profileVersion: query.profileVersion,
    });
  }
  const profile = matches[0];
  if (profile === undefined) throw new AccountingFrameworkResolutionError(0, { profileId: query.profileId });
  const profileIssues = validateAccountingFrameworkProfile(profile);
  if (profileIssues.length > 0) throw new AccountingFrameworkValidationError(profileIssues);

  const expectedBasisFamily = resolveAccountingFrameworkBasisFamily(profile);
  if (expectedBasisFamily === undefined) {
    throw new AccountingFrameworkValidationError([{
      code: "required",
      path: "profile.requiredAccountingBasisFamily",
      message: "The selected framework must declare its required Accounting Basis family.",
    }]);
  }
  if (query.accountingBasis.family !== expectedBasisFamily) {
    throw new AccountingFrameworkValidationError([{
      code: "inconsistent",
      path: "accountingBasis.family",
      message: "Accounting-basis family must match the explicitly selected framework profile.",
    }]);
  }
  if (profile.jurisdictionCode !== "GLOBAL" &&
      query.entityJurisdictionCode !== profile.jurisdictionCode) {
    throw new AccountingFrameworkValidationError([{
      code: "inconsistent",
      path: "entityJurisdictionCode",
      message: "The selected local framework profile does not match the legal entity jurisdiction.",
    }]);
  }
  if (profile.jurisdictionCode !== "GLOBAL" &&
      query.accountingBasis.jurisdictionCode !== undefined &&
      query.accountingBasis.jurisdictionCode !== profile.jurisdictionCode) {
    throw new AccountingFrameworkValidationError([{
      code: "inconsistent",
      path: "accountingBasis.jurisdictionCode",
      message: "The accounting basis jurisdiction does not match the selected local framework profile.",
    }]);
  }

  let applicationMode: AccountingFrameworkSelection["applicationMode"];
  if (profile.effectiveDateModel === "standard-specific") {
    if (query.earlyApplicationElected === true) {
      throw new AccountingFrameworkValidationError([{
        code: "unsupported-value",
        path: "earlyApplicationElected",
        message: "Early application must be evaluated at the individual-standard level for this profile.",
      }]);
    }
    if (query.standardDateAttestation === undefined) {
      throw new AccountingFrameworkValidationError([{
        code: "required",
        path: "standardDateAttestation",
        message: "Standard-specific adoption dates require source-backed review evidence.",
      }]);
    }
    applicationMode = "standard-date-attested";
  } else {
    const effectiveFrom = profile.effectiveFrom;
    if (effectiveFrom === undefined) {
      throw new AccountingFrameworkValidationError([{
        code: "required",
        path: "profile.effectiveFrom",
        message: "Profile-window editions require an effective-from date.",
      }]);
    }
    if (query.reportingPeriodStartDate < effectiveFrom) {
      if (!profile.earlyApplicationPermitted || query.earlyApplicationElected !== true) {
        throw new AccountingFrameworkValidationError([{
          code: "out-of-range",
          path: "reportingPeriodStartDate",
          message: "This profile is not ordinarily effective for the reporting period; a permitted early-application election is required.",
        }]);
      }
      applicationMode = "early-application";
    } else {
      if (query.earlyApplicationElected === true) {
        throw new AccountingFrameworkValidationError([{
          code: "inconsistent",
          path: "earlyApplicationElected",
          message: "An early-application election is only valid before the ordinary effective date.",
        }]);
      }
      applicationMode = "ordinary";
    }
    if (profile.effectiveToExclusive !== undefined &&
        query.reportingPeriodStartDate >= profile.effectiveToExclusive) {
      throw new AccountingFrameworkValidationError([{
        code: "out-of-range",
        path: "reportingPeriodStartDate",
        message: "The selected profile is no longer effective for the reporting-period start date.",
      }]);
    }
  }

  const basis = query.accountingBasis;
  const selection: AccountingFrameworkSelection = {
    profile,
    accountingBasis: {
      id: basis.id,
      code: basis.code,
      name: basis.name,
      family: basis.family,
      authority: basis.authority,
      version: basis.version,
      ...(basis.jurisdictionCode === undefined ? {} : { jurisdictionCode: basis.jurisdictionCode }),
    },
    entityJurisdictionCode: query.entityJurisdictionCode,
    reportingPeriodStartDate: query.reportingPeriodStartDate,
    reportingPeriodEndDateExclusive: query.reportingPeriodEndDateExclusive,
    applicationMode,
    ...(query.eligibilityAttestation === undefined ? {} : { eligibilityAttestation: query.eligibilityAttestation }),
    ...(query.standardDateAttestation === undefined ? {} : { standardDateAttestation: query.standardDateAttestation }),
  };
  const issues = validateAccountingFrameworkSelection(selection);
  if (issues.length > 0) throw new AccountingFrameworkValidationError(issues);
  return cloneAndFreeze(selection);
}

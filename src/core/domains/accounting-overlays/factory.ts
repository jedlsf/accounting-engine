import { isAccountingIdentifier } from "../common/identifiers.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { validateAccountingFrameworkProfile } from "../framework-support/validation.js";
import { AccountingOverlayValidationError } from "./errors.js";
import type { AccountingOverlayDefinition, AccountingOverlayDefinitionInput, AccountingOverlayReference } from "./types.js";
import { ACCOUNTING_OVERLAY_LIMITS } from "./types.js";

/** Validates overlay metadata and contribution shape without mutating the input. */
export function validateAccountingOverlayDefinition(input: AccountingOverlayDefinitionInput): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") return Object.freeze([{ code: "required", path: "input", message: "Overlay definition must be an object." }]);
  if (!isAccountingIdentifier(input.id)) add(issues,"invalid-format","id","Overlay identifier is malformed.");
  if (!isNonEmptyString(input.code,128) || !/^[A-Z0-9][A-Z0-9._-]{1,127}$/.test(input.code)) add(issues,"invalid-format","code","Overlay code must be a bounded uppercase stable code.");
  if (!isNonEmptyString(input.name,256)) add(issues,"required","name","Overlay name is required.");
  if (!["base","jurisdiction","framework","authority","regulatory","recordkeeping","industry","reporting-export"].includes(input.kind)) add(issues,"unsupported-value","kind","Overlay kind is unsupported.");
  if (!isPositiveSafeInteger(input.version)) add(issues,"out-of-range","version","Overlay version must be positive.");
  if (input.countryCode !== undefined && input.countryCode !== "GLOBAL" && !/^[A-Z]{2}$/.test(input.countryCode)) add(issues,"invalid-format","countryCode","Country scope must be GLOBAL or ISO alpha-2.");
  if (input.kind === "base" && input.countryCode !== undefined) add(issues,"inconsistent","countryCode","Shared root cannot be tied to one country.");
  if (["authority","regulatory","recordkeeping"].includes(input.kind) && (input.authorityCode === undefined || !isNonEmptyString(input.authorityCode,32))) add(issues,"required","authorityCode","Authority-specific overlays require an authority code.");
  if (input.authorityCode !== undefined && !/^[A-Z0-9][A-Z0-9._-]{0,31}$/.test(input.authorityCode)) add(issues,"invalid-format","authorityCode","Authority code is malformed.");
  if (input.targetJurisdiction !== undefined) {
    if (!isAccountingIdentifier(input.targetJurisdiction.id)) add(issues,"invalid-format","targetJurisdiction.id","Target jurisdiction ID is malformed.");
    if (!isPositiveSafeInteger(input.targetJurisdiction.version)) add(issues,"out-of-range","targetJurisdiction.version","Target jurisdiction version must be positive.");
    if (input.kind !== "jurisdiction") add(issues,"inconsistent","targetJurisdiction","Only jurisdiction overlays may target a territory or subnational node.");
  }
  if (!Array.isArray(input.extends) || input.extends.length > ACCOUNTING_OVERLAY_LIMITS.maxExtends) add(issues,"resource-limit","extends","Overlay may extend at most 32 parents.");
  else {
    const seen = new Set<string>();
    input.extends.forEach((parent,index) => {
      if (!validateReference(parent,"extends["+index+"]",issues)) return;
      const key = parent.id+"@"+parent.version;
      if (seen.has(key)) add(issues,"duplicate","extends["+index+"]","Parent reference is duplicated.");
      seen.add(key);
      if (parent.id === input.id && parent.version === input.version) add(issues,"circular-reference","extends["+index+"]","Overlay cannot extend itself.");
    });
  }
  if (input.effectiveFrom !== undefined && !isValidAccountingDate(input.effectiveFrom)) add(issues,"invalid-format","effectiveFrom","Effective-from date is invalid.");
  if (input.effectiveToExclusive !== undefined && (!isValidAccountingDate(input.effectiveToExclusive) || (input.effectiveFrom !== undefined && input.effectiveToExclusive <= input.effectiveFrom))) add(issues,"inconsistent","effectiveToExclusive","Exclusive end date must follow the start date.");
  if (!Array.isArray(input.sourceReferences) || input.sourceReferences.length > ACCOUNTING_OVERLAY_LIMITS.maxSourceReferences) add(issues,"resource-limit","sourceReferences","At most 200 source references are allowed.");
  else input.sourceReferences.forEach((source,index) => {
    if (!isNonEmptyString(source.system,128)) add(issues,"required","sourceReferences["+index+"].system","Source system is required.");
    if (!isNonEmptyString(source.type,128)) add(issues,"required","sourceReferences["+index+"].type","Source type is required.");
    if (!isNonEmptyString(source.identifier,256)) add(issues,"required","sourceReferences["+index+"].identifier","Source identifier is required.");
  });
  if (!Array.isArray(input.limitations) || input.limitations.length > ACCOUNTING_OVERLAY_LIMITS.maxLimitations) add(issues,"resource-limit","limitations","At most 200 limitations are allowed.");
  else input.limitations.forEach((value,index) => { if (!isNonEmptyString(value,2_000)) add(issues,"invalid-value","limitations["+index+"]","Limitation must be non-empty and bounded."); });
  const c=input.contribution;
  if (c === null || typeof c !== "object") { add(issues,"required","contribution","Overlay contribution is required."); return Object.freeze(issues); }
  checkLimit(c.jurisdictionDefinitions,ACCOUNTING_OVERLAY_LIMITS.maxJurisdictions,"contribution.jurisdictionDefinitions",issues);
  checkLimit(c.jurisdictionRelationships,ACCOUNTING_OVERLAY_LIMITS.maxRelationships,"contribution.jurisdictionRelationships",issues);
  checkLimit(c.frameworkProfiles,ACCOUNTING_OVERLAY_LIMITS.maxFrameworkProfiles,"contribution.frameworkProfiles",issues);
  checkLimit(c.authoritySourceRegistries,ACCOUNTING_OVERLAY_LIMITS.maxAuthorityRegistries,"contribution.authoritySourceRegistries",issues);
  checkLimit(c.authoritySourceReferences,ACCOUNTING_OVERLAY_LIMITS.maxAuthoritySourceReferences,"contribution.authoritySourceReferences",issues);
  checkLimit(c.packManifests,ACCOUNTING_OVERLAY_LIMITS.maxPackManifests,"contribution.packManifests",issues);
  checkLimit(c.packBlueprints,ACCOUNTING_OVERLAY_LIMITS.maxPackBlueprints,"contribution.packBlueprints",issues);
  checkLimit(c.applicabilityRuleSets,ACCOUNTING_OVERLAY_LIMITS.maxApplicabilityRuleSets,"contribution.applicabilityRuleSets",issues);
  checkLimit(c.conformanceSuites,ACCOUNTING_OVERLAY_LIMITS.maxConformanceSuites,"contribution.conformanceSuites",issues);
  c.frameworkProfiles?.forEach((profile,index) => {
    validateAccountingFrameworkProfile(profile).forEach(issue => add(issues,issue.code,"contribution.frameworkProfiles["+index+"]."+issue.path,issue.message));
    if (input.countryCode && input.countryCode !== "GLOBAL" && profile.jurisdictionCode !== "GLOBAL" && profile.jurisdictionCode !== input.countryCode && !profile.jurisdictionCode.startsWith(input.countryCode+"-")) add(issues,"inconsistent","contribution.frameworkProfiles["+index+"].jurisdictionCode","Profile jurisdiction differs from overlay country scope.");
  });
  c.authoritySourceReferences?.forEach((ref,index) => { validateReference(ref,"contribution.authoritySourceReferences["+index+"]",issues); });
  c.packBlueprints?.forEach((pack,index) => {
    const path="contribution.packBlueprints["+index+"]";
    if (pack === null || typeof pack !== "object") {
      add(issues,"invalid-value",path,"Pack blueprint must be an object.");
      return;
    }
    if (!isNonEmptyString(pack.code,128)) add(issues,"required",path+".code","Pack code is required.");
    if (!isPositiveSafeInteger(pack.packVersion)) add(issues,"out-of-range",path+".packVersion","Pack version must be positive.");
    if (input.countryCode && input.countryCode !== "GLOBAL" && pack.jurisdictionCode !== input.countryCode) add(issues,"inconsistent",path+".jurisdictionCode","Pack blueprint differs from overlay country scope.");
    if (!Array.isArray(pack.sourceRecords)) add(issues,"required",path+".sourceRecords","Pack source references must be an array.");
    else pack.sourceRecords.forEach((ref,refIndex) => validateReference(ref,path+".sourceRecords["+refIndex+"]",issues));
  });
  return Object.freeze(issues);
}

/** Validates, detaches and recursively freezes one overlay definition. */
export function createAccountingOverlayDefinition(input: AccountingOverlayDefinitionInput): AccountingOverlayDefinition {
  const issues=validateAccountingOverlayDefinition(input);
  if (issues.length) throw new AccountingOverlayValidationError(issues);
  return cloneAndFreeze(input);
}
function validateReference(ref: unknown,path:string,issues:AccountingValidationIssue[]):ref is {readonly id:string;readonly version:number} {
  if (ref === null || typeof ref !== "object") {
    add(issues,"invalid-value",path,"Reference must be an object.");
    return false;
  }
  const candidate = ref as {readonly id?:unknown;readonly version?:unknown};
  if (typeof candidate.id !== "string" || !isAccountingIdentifier(candidate.id)) add(issues,"invalid-format",path+".id","Reference ID is malformed.");
  if (typeof candidate.version !== "number" || !isPositiveSafeInteger(candidate.version)) add(issues,"out-of-range",path+".version","Reference version must be positive.");
  return typeof candidate.id === "string" && isAccountingIdentifier(candidate.id) &&
    typeof candidate.version === "number" && isPositiveSafeInteger(candidate.version);
}
function checkLimit(value: readonly unknown[] | undefined,max:number,path:string,issues:AccountingValidationIssue[]):void {
  if (value !== undefined && (!Array.isArray(value) || value.length > max)) add(issues,"resource-limit",path,"Contribution exceeds its configured resource limit.");
}
function add(issues:AccountingValidationIssue[],code:AccountingValidationIssue["code"],path:string,message:string):void { issues.push({code,path,message}); }

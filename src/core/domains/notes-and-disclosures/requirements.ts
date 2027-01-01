import type { AccountingActorReference, AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import type { AccountingDate, AccountingIdentifier, AccountingInstant, AccountingValidationIssue } from "../common/types.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { DisclosureAssembly, DisclosureSection } from "./types.js";
import { DisclosureValidationError } from "./errors.js";

/** Stable identity for one reviewed, versioned disclosure-requirement set. */
export type DisclosureRequirementSetId = AccountingIdentifier<"disclosure-requirement-set">;
/** Stable identity for one individual disclosure requirement. */
export type DisclosureRequirementId = AccountingIdentifier<"disclosure-requirement">;
/** Section kinds that can satisfy a disclosure requirement. */
export type SupportedDisclosureSectionKind = Exclude<DisclosureSection["kind"], "unsupported">;

/** One source-backed disclosure requirement in a caller-maintained requirement set. */
export interface DisclosureRequirement {
  /** Stable requirement identity within the requirement set. */
  readonly id: DisclosureRequirementId;
  /** Stable machine-readable requirement code. */
  readonly code: string;
  /** Human-readable disclosure title. */
  readonly title: string;
  /** Exact note number used by the reporting mapping; no fuzzy title matching occurs. */
  readonly noteNumber: string;
  /** Whether absence or incompleteness affects the overall assessment. */
  readonly required: boolean;
  /** Section kinds that must be present on the note. */
  readonly requiredSectionKinds: readonly SupportedDisclosureSectionKind[];
  /** Whether any professional-judgment section must have an explicit review event. */
  readonly requiresReviewedJudgment: boolean;
}

/**
 * Caller-maintained framework/industry requirement set.
 *
 * The SDK validates its exact profile, basis, jurisdiction, entity-class and date
 * scope. It does not authenticate the authority source or determine whether the
 * set is legally complete. Source ownership and professional review remain external.
 */
export interface DisclosureRequirementSet {
  /** Stable requirement-set identity. */
  readonly id: DisclosureRequirementSetId;
  /** Positive immutable version. */
  readonly version: number;
  /** Exact framework profile version to which this set applies. */
  readonly frameworkProfile: { readonly id: string; readonly version: number };
  /** Exact accounting-basis version to which this set applies. */
  readonly accountingBasis: { readonly id: string; readonly version: number };
  /** Explicit legal-entity jurisdiction code. */
  readonly jurisdictionCode: string;
  /** Explicit entity class code supplied by the authority/source owner. */
  readonly entityClassCode: string;
  /** Inclusive effective-from date. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end date; absent means open-ended. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Authority/source reference and exact record version. */
  readonly authoritySource: AccountingSourceReference;
  /** Source catalogue revision used to prepare this set. */
  readonly sourceRevision: string;
  /** Reviewer who approved the local requirement mapping. */
  readonly reviewedBy: AccountingActorReference;
  /** Review timestamp. */
  readonly reviewedAt: AccountingInstant;
  /** Requirements in stable source order. */
  readonly requirements: readonly DisclosureRequirement[];
  /** Requirement-set creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** One requirement's explicit assessment against one report assembly. */
export interface DisclosureRequirementResult {
  /** Requirement identity and code. */
  readonly requirementId: DisclosureRequirementId;
  readonly code: string;
  /** Exact note number that was sought. */
  readonly noteNumber: string;
  /** Whether the requirement was mandatory in this set. */
  readonly required: boolean;
  /** Assessment outcome. */
  readonly status: "satisfied" | "missing" | "incomplete" | "unsupported" | "optional-missing";
  /** Required section kinds not found on the matching note. */
  readonly missingSectionKinds: readonly SupportedDisclosureSectionKind[];
  /** Number of unsupported sections found on the matching note. */
  readonly unsupportedSectionCount: number;
  /** Whether a professional-judgment section lacked the required review event. */
  readonly pendingJudgmentReview: boolean;
}

/** Immutable completeness assessment against one exact reviewed requirement set. */
export interface DisclosureCoverageAssessment {
  /** Caller-assigned immutable assessment identity. */
  readonly id: AccountingIdentifier<"disclosure-coverage-assessment">;
  /** Positive immutable assessment version. */
  readonly version: number;
  /** Requirement set and exact version used. */
  readonly requirementSet: { readonly id: DisclosureRequirementSetId; readonly version: number; readonly sourceRevision: string };
  /** Exact report identity, mapping version, and comparative column. */
  readonly report: {
    readonly mappingSetId: DisclosureAssembly["report"]["mappingSetId"];
    readonly mappingSetVersion: number;
    readonly selectedColumnIndex: number;
    readonly columnLabel: string;
  };
  /** Overall outcome for required items only. */
  readonly status: "complete" | "incomplete";
  /** Explicit scope snapshot used by the assessment. */
  readonly scope: {
    readonly frameworkProfileId: string;
    readonly frameworkProfileVersion: number;
    readonly accountingBasisId: string;
    readonly accountingBasisVersion: number;
    readonly jurisdictionCode: string;
    readonly entityClassCode: string;
    readonly asOfDate: AccountingDate;
  };
  /** Individual requirement results, in requirement-set order. */
  readonly requirements: readonly DisclosureRequirementResult[];
  /** Counts of required, satisfied, and unfulfilled/optional items. */
  readonly summary: {
    readonly requirementCount: number;
    readonly requiredCount: number;
    readonly satisfiedRequiredCount: number;
    readonly unfulfilledRequiredCount: number;
    readonly optionalMissingCount: number;
  };
  /** Clear boundary: this evaluates a caller-maintained set, not the law itself. */
  readonly assessmentBoundary: "caller-maintained-requirement-set";
  /** Assessment creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** Complete input to the explicit disclosure coverage assessment. */
export interface DisclosureCoverageAssessmentInput {
  /** Stable assessment ID. */
  readonly id: AccountingIdentifier<"disclosure-coverage-assessment">;
  /** Positive immutable version. */
  readonly version: number;
  /** Requirement set and source/review evidence. */
  readonly requirementSet: DisclosureRequirementSet;
  /** Source-linked note assembly to assess. */
  readonly assembly: DisclosureAssembly;
  /** Explicit entity class selected by the caller. */
  readonly entityClassCode: string;
  /** Explicit report as-of date. */
  readonly asOfDate: AccountingDate;
  /** Assessment creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/**
 * Validates a caller-maintained disclosure requirement set and its exact applicability.
 * The source reference and reviewer metadata are caller-provided evidence, not authenticated facts.
 */
export function validateDisclosureCoverageAssessmentInput(
  input: DisclosureCoverageAssessmentInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === undefined || input === null || typeof input !== "object") {
    return Object.freeze([issue("required", "input", "Assessment input is required.")]);
  }
  if (!isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Assessment identifier is malformed.");
  if (!Number.isSafeInteger(input.version) || input.version < 1) add(issues, "out-of-range", "version", "Assessment version must be positive.");

  const set = input.requirementSet;
  if (set === undefined || set === null || typeof set !== "object") {
    add(issues, "required", "requirementSet", "A reviewed requirement set is required.");
    return freezeIssues(issues);
  }
  if (!isAccountingIdentifier(set.id)) add(issues, "invalid-format", "requirementSet.id", "Requirement-set identifier is malformed.");
  if (!Number.isSafeInteger(set.version) || set.version < 1) add(issues, "out-of-range", "requirementSet.version", "Requirement-set version must be positive.");
  const frameworkProfile = set.frameworkProfile;
  const frameworkProfileValid = frameworkProfile !== undefined && frameworkProfile !== null &&
    isNonEmptyString(frameworkProfile.id, 128) &&
    Number.isSafeInteger(frameworkProfile.version) && frameworkProfile.version > 0;
  if (!frameworkProfileValid) {
    add(issues, "invalid-value", "requirementSet.frameworkProfile", "Exact framework profile identifier and version are required.");
  }
  const accountingBasis = set.accountingBasis;
  const accountingBasisValid = accountingBasis !== undefined && accountingBasis !== null &&
    isNonEmptyString(accountingBasis.id, 128) &&
    Number.isSafeInteger(accountingBasis.version) && accountingBasis.version > 0;
  if (!accountingBasisValid) {
    add(issues, "invalid-value", "requirementSet.accountingBasis", "Exact accounting-basis identifier and version are required.");
  }
  if (!isNonEmptyString(set.jurisdictionCode, 32)) add(issues, "required", "requirementSet.jurisdictionCode", "Jurisdiction code is required.");
  if (!isNonEmptyString(set.entityClassCode, 64)) add(issues, "required", "requirementSet.entityClassCode", "Entity class code is required.");
  if (!isValidAccountingDate(set.effectiveFrom)) add(issues, "invalid-format", "requirementSet.effectiveFrom", "Requirement-set effective-from date is invalid.");
  if (set.effectiveToExclusive !== undefined && !isValidAccountingDate(set.effectiveToExclusive)) {
    add(issues, "invalid-format", "requirementSet.effectiveToExclusive", "Requirement-set exclusive end date is invalid.");
  }
  const effectiveFromValid = isValidAccountingDate(set.effectiveFrom);
  if (set.effectiveToExclusive !== undefined && effectiveFromValid &&
      isValidAccountingDate(set.effectiveToExclusive) && set.effectiveToExclusive <= set.effectiveFrom) {
    add(issues, "inconsistent", "requirementSet.effectiveToExclusive", "Requirement-set end date must be after its effective-from date.");
  }
  validateSource(set.authoritySource, "requirementSet.authoritySource", issues, true);
  if (!isNonEmptyString(set.sourceRevision, 128)) add(issues, "required", "requirementSet.sourceRevision", "Requirement source revision is required.");
  validateActor(set.reviewedBy, "requirementSet.reviewedBy", issues);
  if (!isValidAccountingInstant(set.reviewedAt)) add(issues, "invalid-format", "requirementSet.reviewedAt", "Requirement-set review timestamp is invalid.");
  validateAudit(set.audit, "requirementSet.audit", issues);

  if (!Array.isArray(set.requirements) || set.requirements.length === 0) {
    add(issues, "required", "requirementSet.requirements", "At least one disclosure requirement is required.");
  } else if (set.requirements.length > 500) {
    add(issues, "resource-limit", "requirementSet.requirements", "Requirement set exceeds 500 entries.");
  }
  const ids = new Set<string>();
  const codes = new Set<string>();
  for (const [index, requirement] of (Array.isArray(set.requirements) ? set.requirements : []).slice(0, 500).entries()) {
    const path = `requirementSet.requirements[${index}]`;
    if (requirement === undefined || requirement === null || typeof requirement !== "object") {
      add(issues, "required", path, "Disclosure requirement must be an object.");
      continue;
    }
    if (!isAccountingIdentifier(requirement.id)) add(issues, "invalid-format", path + ".id", "Requirement identifier is malformed.");
    if (ids.has(requirement.id)) add(issues, "duplicate", path + ".id", "Requirement identifiers must be unique.");
    ids.add(requirement.id);
    if (!isNonEmptyString(requirement.code, 128)) add(issues, "required", path + ".code", "Requirement code is required.");
    if (codes.has(requirement.code)) add(issues, "duplicate", path + ".code", "Requirement codes must be unique.");
    codes.add(requirement.code);
    if (!isNonEmptyString(requirement.title, 256)) add(issues, "required", path + ".title", "Requirement title is required.");
    if (!isNonEmptyString(requirement.noteNumber, 32)) add(issues, "required", path + ".noteNumber", "Exact note number is required.");
    if (typeof requirement.required !== "boolean" || typeof requirement.requiresReviewedJudgment !== "boolean") {
      add(issues, "invalid-value", path, "Requirement flags must be boolean.");
    }
    if (!Array.isArray(requirement.requiredSectionKinds) || requirement.requiredSectionKinds.length === 0) {
      add(issues, "required", path + ".requiredSectionKinds", "At least one supported section kind must be required.");
    } else {
      const validKinds: readonly string[] = ["calculated-schedule", "externally-supplied", "professional-judgment"];
      const seen = new Set<string>();
      for (const [kindIndex, kind] of requirement.requiredSectionKinds.entries()) {
        if (!validKinds.includes(kind)) add(issues, "unsupported-value", path + `.requiredSectionKinds[${kindIndex}]`, "Unsupported section kind cannot satisfy a requirement.");
        if (seen.has(kind)) add(issues, "duplicate", path + ".requiredSectionKinds", "Section kinds must be unique.");
        seen.add(kind);
      }
    }
  }

  const assembly = input.assembly;
  if (assembly === undefined || assembly === null || typeof assembly !== "object") {
    add(issues, "required", "assembly", "A disclosure assembly is required.");
    return freezeIssues(issues);
  }
  if (assembly.report === undefined || assembly.report === null || typeof assembly.report !== "object") {
    add(issues, "required", "assembly.report", "Disclosure report snapshot is required.");
    return freezeIssues(issues);
  }
  const selected = assembly.report.frameworkSelection;
  if (selected === undefined || selected === null || typeof selected !== "object") {
    add(issues, "required", "assembly.report.frameworkSelection", "The selected report framework snapshot is required.");
    return freezeIssues(issues);
  }
  const selectedProfile = selected.profile;
  const selectedBasis = selected.accountingBasis;
  if (selectedProfile === undefined || selectedProfile === null || selectedBasis === undefined || selectedBasis === null) {
    add(issues, "required", "assembly.report.frameworkSelection", "Exact selected profile and basis versions are required.");
    return freezeIssues(issues);
  }
  if (frameworkProfileValid &&
      (set.frameworkProfile.id !== selectedProfile.id || set.frameworkProfile.version !== selectedProfile.version)) {
    add(issues, "inconsistent", "requirementSet.frameworkProfile", "Requirement set must match the exact framework profile selected for the report.");
  }
  if (accountingBasisValid &&
      (set.accountingBasis.id !== selectedBasis.id || set.accountingBasis.version !== selectedBasis.version)) {
    add(issues, "inconsistent", "requirementSet.accountingBasis", "Requirement set must match the exact accounting-basis version selected for the report.");
  }
  if (set.jurisdictionCode !== selected.entityJurisdictionCode) {
    add(issues, "inconsistent", "requirementSet.jurisdictionCode", "Requirement set jurisdiction must match the selected report framework scope.");
  }
  if (set.entityClassCode !== input.entityClassCode) add(issues, "inconsistent", "entityClassCode", "Caller entity class must match the reviewed requirement set.");
  if (!isNonEmptyString(input.entityClassCode, 64)) add(issues, "required", "entityClassCode", "Entity class code is required.");
  const trialBalanceSource = assembly.report.trialBalanceSource;
  if (trialBalanceSource === undefined || trialBalanceSource === null ||
      !isValidAccountingDate(input.asOfDate) || input.asOfDate !== trialBalanceSource.asOfDate) {
    add(issues, "inconsistent", "asOfDate", "Assessment as-of date must match the selected report column.");
  }
  if (isValidAccountingDate(input.asOfDate) && effectiveFromValid &&
      (input.asOfDate < set.effectiveFrom ||
       (set.effectiveToExclusive !== undefined && isValidAccountingDate(set.effectiveToExclusive) && input.asOfDate >= set.effectiveToExclusive))) {
    add(issues, "out-of-range", "requirementSet", "Requirement set is not effective on the selected report as-of date.");
  }
  if (isValidAccountingInstant(set.reviewedAt) && input.audit !== undefined && input.audit !== null &&
      isValidAccountingInstant(input.audit.createdAt) && set.reviewedAt > input.audit.createdAt) {
    add(issues, "inconsistent", "requirementSet.reviewedAt", "Requirement set review cannot occur after the assessment creation time.");
  }
  validateAudit(input.audit, "audit", issues);
  if (!Array.isArray(assembly.notes)) add(issues, "required", "assembly.notes", "Disclosure assembly notes must be an array.");
  return freezeIssues(issues);
}

/**
 * Assesses a disclosure assembly against an exact, reviewed, caller-maintained requirement set.
 *
 * This is a completeness check against supplied requirements, not an interpretation
 * of an accounting standard, legal opinion, or certification of compliance.
 */
export function assessDisclosureCoverage(input: DisclosureCoverageAssessmentInput): DisclosureCoverageAssessment {
  const issues = validateDisclosureCoverageAssessmentInput(input);
  if (issues.length > 0) throw new DisclosureValidationError(issues);
  const requirementResults: DisclosureRequirementResult[] = input.requirementSet.requirements.map((requirement) => {
    const note = input.assembly.notes.find((item) => item.metadata.number === requirement.noteNumber);
    if (note === undefined) {
      return Object.freeze({
        requirementId: requirement.id,
        code: requirement.code,
        noteNumber: requirement.noteNumber,
        required: requirement.required,
        status: requirement.required ? "missing" : "optional-missing",
        missingSectionKinds: Object.freeze([...requirement.requiredSectionKinds]),
        unsupportedSectionCount: 0,
        pendingJudgmentReview: false,
      });
    }
    const sections = note.sections;
    const unsupportedSectionCount = sections.filter((section) => section.kind === "unsupported").length;
    const missingSectionKinds = requirement.requiredSectionKinds.filter((kind) =>
      !sections.some((section) => section.kind === kind));
    const judgmentSections = sections.filter((section) => section.kind === "professional-judgment");
    const pendingJudgmentReview = requirement.requiresReviewedJudgment &&
      (judgmentSections.length === 0 || judgmentSections.some((section) =>
        section.review === undefined || section.review === null ||
        !isValidAccountingInstant(section.review.reviewedAt) ||
        !isNonEmptyString(section.review.reviewedBy.id, 128)));
    const outcome = unsupportedSectionCount > 0
      ? "unsupported"
      : missingSectionKinds.length > 0 || pendingJudgmentReview
        ? "incomplete"
        : "satisfied";
    const status = !requirement.required && outcome !== "satisfied" ? "optional-missing" : outcome;
    return Object.freeze({
      requirementId: requirement.id,
      code: requirement.code,
      noteNumber: requirement.noteNumber,
      required: requirement.required,
      status,
      missingSectionKinds: Object.freeze([...missingSectionKinds]),
      unsupportedSectionCount,
      pendingJudgmentReview,
    });
  });
  const required = requirementResults.filter((item) => item.required);
  const satisfied = required.filter((item) => item.status === "satisfied");
  const optionalMissingCount = requirementResults.filter((item) => item.status === "optional-missing").length;
  const unfulfilled = required.filter((item) => item.status !== "satisfied");
  const selection = input.assembly.report.frameworkSelection;
  return Object.freeze({
    id: input.id,
    version: input.version,
    requirementSet: Object.freeze({
      id: input.requirementSet.id,
      version: input.requirementSet.version,
      sourceRevision: input.requirementSet.sourceRevision,
    }),
    report: Object.freeze({
      mappingSetId: input.assembly.report.mappingSetId,
      mappingSetVersion: input.assembly.report.mappingSetVersion,
      selectedColumnIndex: input.assembly.report.selectedColumnIndex,
      columnLabel: input.assembly.report.columnLabel,
    }),
    status: unfulfilled.length === 0 ? "complete" : "incomplete",
    scope: Object.freeze({
      frameworkProfileId: selection.profile.id,
      frameworkProfileVersion: selection.profile.version,
      accountingBasisId: selection.accountingBasis.id,
      accountingBasisVersion: selection.accountingBasis.version,
      jurisdictionCode: selection.entityJurisdictionCode,
      entityClassCode: input.entityClassCode,
      asOfDate: input.asOfDate,
    }),
    requirements: Object.freeze(requirementResults),
    summary: Object.freeze({
      requirementCount: requirementResults.length,
      requiredCount: required.length,
      satisfiedRequiredCount: satisfied.length,
      unfulfilledRequiredCount: unfulfilled.length,
      optionalMissingCount,
    }),
    assessmentBoundary: "caller-maintained-requirement-set",
    audit: cloneAndFreeze(input.audit),
  });
}

function validateSource(
  value: AccountingSourceReference,
  path: string,
  issues: AccountingValidationIssue[],
  requireVersion: boolean,
): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Source reference is required.");
    return;
  }
  if (!isNonEmptyString(value.system, 128)) add(issues, "required", path + ".system", "Source system is required.");
  if (!isNonEmptyString(value.type, 128)) add(issues, "required", path + ".type", "Source type is required.");
  if (!isNonEmptyString(value.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required.");
  if (requireVersion && (value.version === undefined || !isNonEmptyString(value.version, 128))) add(issues, "required", path + ".version", "Exact source version is required.");
}
function validateActor(value: AccountingActorReference, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Actor reference is required.");
    return;
  }
  if (!isNonEmptyString(value.id, 128)) add(issues, "required", path + ".id", "Actor ID is required.");
  if (!["user", "system", "service", "integration"].includes(value.kind)) add(issues, "unsupported-value", path + ".kind", "Actor kind is unsupported.");
}
function validateAudit(value: AccountingAuditMetadata, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Audit provenance is required.");
    return;
  }
  if (!isValidAccountingInstant(value.createdAt)) add(issues, "invalid-format", path + ".createdAt", "Audit creation timestamp is invalid.");
  validateActor(value.createdBy, path + ".createdBy", issues);
  validateSource(value.source, path + ".source", issues, false);
}
function issue(code: AccountingValidationIssue["code"], path: string, message: string): AccountingValidationIssue {
  return { code, path, message };
}
function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push(issue(code, path, message));
}
function freezeIssues(issues: readonly AccountingValidationIssue[]): readonly AccountingValidationIssue[] {
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

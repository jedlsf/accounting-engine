import type {
  AccountingActorReference,
  AccountingAuditMetadata,
  AccountingSourceReference,
} from "../common/audit.js";
import type {
  AccountingDate,
  AccountingIdentifier,
  AccountingInstant,
} from "../common/types.js";
import type {
  AccountingPackId,
  AccountingPackKind,
  AccountingPackSelection,
  AccountingPackJurisdictionScope,
  JurisdictionDefinition,
  JurisdictionId,
} from "./types.js";

/** Stable identity for one authority-source registry snapshot. */
export type AuthoritySourceRegistryId = AccountingIdentifier<"authority-source-registry">;
/** Stable identity for one official authority or instrument record. */
export type AuthoritySourceRecordId = AccountingIdentifier<"authority-source-record">;
/** Stable identity for one applicability-rule-set revision. */
export type PackApplicabilityRuleSetId = AccountingIdentifier<"pack-applicability-rule-set">;
/** Stable identity for one evaluated applicability decision. */
export type PackApplicabilityAssessmentId = AccountingIdentifier<"pack-applicability-assessment">;
/** Stable identity for one conformance suite. */
export type PackConformanceSuiteId = AccountingIdentifier<"pack-conformance-suite">;
/** Stable identity for one recorded conformance assessment. */
export type PackConformanceAssessmentId = AccountingIdentifier<"pack-conformance-assessment">;

/** Exact authority-source record identity. No latest-version fallback is supported. */
export interface AuthoritySourceVersionReference {
  readonly id: AuthoritySourceRecordId;
  readonly version: number;
}

/** How the authority source expresses dates; issue dates are not silently treated as effective dates. */
export type AuthoritySourceDatePosture =
  | "explicit-effective-window"
  | "standard-or-instrument-specific"
  | "source-as-of"
  | "issue-date-only"
  | "conflicting-publication-metadata"
  | "not-stated";

/** The source review is not a statement that the law is still current. */
export type AuthoritySourceCurrentness =
  | "not-asserted"
  | "revalidation-required"
  | "reviewed-current"
  | "amended"
  | "superseded"
  | "historical";

/** Distinguishes link discovery from reading a source and from separately recorded professional review. */
export type AuthoritySourceReviewLevel =
  | "source-located"
  | "source-reviewed"
  | "professional-review-recorded";

/** A date explicitly described by the source, with its meaning retained. */
export interface AuthoritySourceKeyDate {
  readonly label: string;
  readonly date: AccountingDate;
  readonly meaning:
    | "issued"
    | "published"
    | "adopted"
    | "effective-from"
    | "effective-to-exclusive"
    | "early-application-from"
    | "transition-deadline"
    | "issuance-start"
    | "source-as-of"
    | "other";
  readonly note?: string;
}

/** Relationship to another exact authority-source record. */
export interface AuthoritySourceRelationship {
  readonly kind: "amends" | "supersedes" | "implements" | "clarifies" | "extends";
  readonly target: AuthoritySourceVersionReference;
}

/**
 * Source record for an official standard, circular, rule, notice, or regulator publication.
 *
 * Currentness is an explicit assertion by the source-register maintainer, not a
 * determination performed by the SDK. Bundled Philippine records deliberately
 * use revalidation-required or not-asserted unless a currentness review is
 * separately evidenced.
 */
export interface AuthoritySourceRecord {
  readonly id: AuthoritySourceRecordId;
  readonly version: number;
  readonly authorityCode: string;
  readonly authorityName: string;
  readonly instrumentKind: string;
  readonly instrumentReference: string;
  readonly title: string;
  readonly jurisdictionCode: string;
  readonly officialUrl: string;
  /** Expected official host; the URL must use this host or a subdomain. */
  readonly authorityHost: string;
  readonly datePosture: AuthoritySourceDatePosture;
  readonly issueDate?: AccountingDate;
  readonly publicationDate?: AccountingDate;
  readonly effectiveFrom?: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  readonly sourceAsOfDate?: AccountingDate;
  readonly keyDates: readonly AuthoritySourceKeyDate[];
  readonly currentness: AuthoritySourceCurrentness;
  readonly reviewLevel: AuthoritySourceReviewLevel;
  readonly sourceReviewedAt: AccountingDate;
  readonly reviewedBy: AccountingActorReference;
  readonly professionalReviewEvidence?: AccountingSourceReference;
  readonly relationships: readonly AuthoritySourceRelationship[];
  readonly limitations: readonly string[];
  readonly audit: AccountingAuditMetadata;
}

/** Versioned immutable source catalogue. */
export interface AuthoritySourceRegistry {
  readonly id: AuthoritySourceRegistryId;
  readonly version: number;
  readonly reviewedAt: AccountingDate;
  readonly records: readonly AuthoritySourceRecord[];
  readonly audit: AccountingAuditMetadata;
}

/** Versioned wrapper for a jurisdiction registry, which itself is a set without an ID/version. */
export interface JurisdictionRegistrySnapshot {
  readonly id: AccountingIdentifier<"jurisdiction-registry-snapshot">;
  readonly version: number;
  readonly registry: import("./types.js").JurisdictionRegistry;
  readonly audit: AccountingAuditMetadata;
}

/** Applicability fact data types. Decimal facts are canonical decimal strings, never JS floating-point values. */
export type ApplicabilityFactValueType = "string" | "boolean" | "date" | "decimal";

/** One explicitly sourced fact about the subject being assessed. */
export interface ApplicabilityFact {
  readonly code: string;
  readonly valueType: ApplicabilityFactValueType;
  readonly value: string | boolean;
  readonly effectiveFrom: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  readonly observedAt: AccountingInstant;
  readonly source: AccountingSourceReference;
  readonly verificationStatus: "verified" | "unverified";
  readonly verifiedAt?: AccountingInstant;
  readonly verifiedBy?: AccountingActorReference;
  readonly verificationEvidence?: AccountingSourceReference;
}

/** Fact required by a reviewed rule set. */
export interface ApplicabilityFactRequirement {
  readonly code: string;
  readonly valueType: ApplicabilityFactValueType;
  readonly required: boolean;
  readonly description: string;
}

/** Supported explicit predicates. No legal tests are inferred from names or missing values. */
export type ApplicabilityPredicate =
  | { readonly factCode: string; readonly operator: "equals"; readonly value: string | boolean }
  | { readonly factCode: string; readonly operator: "not-equals"; readonly value: string | boolean }
  | { readonly factCode: string; readonly operator: "one-of"; readonly values: readonly (string | boolean)[] }
  | { readonly factCode: string; readonly operator: "not-one-of"; readonly values: readonly (string | boolean)[] }
  | { readonly factCode: string; readonly operator: "present" | "absent" }
  | { readonly factCode: string; readonly operator: "date-on-or-before" | "date-after"; readonly value: AccountingDate }
  | { readonly factCode: string; readonly operator: "decimal-at-least" | "decimal-less-than"; readonly value: string };

/** One rule uses conjunction only; all facts and source requirements remain explicit. */
export interface PackApplicabilityRule {
  readonly id: string;
  readonly outcome: "applicable" | "not-applicable";
  readonly allOf: readonly ApplicabilityPredicate[];
  readonly explanation: string;
}

/** Externally recorded professional review of the applicability rule set. */
export interface ApplicabilityRuleSetReview {
  readonly reviewer: AccountingActorReference;
  readonly qualificationReference: AccountingSourceReference;
  readonly reviewedAt: AccountingInstant;
  readonly evidence: AccountingSourceReference;
}

/**
 * Executable, declarative applicability logic for one exact accounting-pack version.
 *
 * A rule set is not legally authoritative merely because it is well typed. It must
 * be explicitly marked professionally reviewed and its reviewer/qualification
 * evidence must be recorded by the adopting application.
 */
export interface PackApplicabilityRuleSet {
  readonly id: PackApplicabilityRuleSetId;
  readonly version: number;
  readonly packId: AccountingPackId;
  readonly packVersion: number;
  readonly packCode: string;
  readonly jurisdiction: AccountingPackJurisdictionScope;
  readonly jurisdictionCode: string;
  readonly entityClasses: readonly string[];
  readonly effectiveFrom: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  readonly requiredFacts: readonly ApplicabilityFactRequirement[];
  readonly rules: readonly PackApplicabilityRule[];
  readonly authoritySources: readonly AuthoritySourceVersionReference[];
  readonly reviewStatus: "proposed" | "professionally-reviewed" | "retired";
  readonly professionalReview?: ApplicabilityRuleSetReview;
  readonly limitations: readonly string[];
  readonly audit: AccountingAuditMetadata;
}

/** Case-specific decision review; the SDK validates its metadata but does not authenticate qualifications. */
export interface ApplicabilityDecisionReview {
  readonly decision: "approved" | "rejected";
  readonly reviewer: AccountingActorReference;
  readonly qualificationReference: AccountingSourceReference;
  readonly reviewedAt: AccountingInstant;
  readonly evidence: AccountingSourceReference;
}

/** Reasons why an applicability result did not become a final determination. */
export type PackApplicabilityReasonCode =
  | "rule-set-missing"
  | "rule-set-not-reviewed"
  | "rule-set-retired"
  | "source-not-current"
  | "source-review-insufficient"
  | "source-scope-mismatch"
  | "source-outside-effective-window"
  | "required-fact-missing"
  | "fact-unverified"
  | "fact-undeclared"
  | "fact-type-mismatch"
  | "fact-outside-effective-window"
  | "fact-source-missing"
  | "no-rule-matched"
  | "conflicting-rules"
  | "decision-review-missing"
  | "decision-review-rejected";

/** Final state of one explicit pack applicability assessment. */
export type PackApplicabilityAssessmentStatus =
  | "applicable"
  | "not-applicable"
  | "indeterminate"
  | "conflicting"
  | "review-required"
  | "rejected";

/** Exact selection, evidence, rule version, and review lineage for one applicability outcome. */
export interface PackApplicabilityAssessment {
  readonly id: PackApplicabilityAssessmentId;
  readonly version: number;
  readonly pack: { readonly id: AccountingPackId; readonly version: number; readonly code: string };
  readonly ruleSet: { readonly id: PackApplicabilityRuleSetId; readonly version: number };
  readonly jurisdiction: { readonly id: JurisdictionId; readonly version: number; readonly code: string };
  readonly entityClass: string;
  readonly reportingPeriodStartDate: AccountingDate;
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  readonly status: PackApplicabilityAssessmentStatus;
  readonly matchedRuleIds: readonly string[];
  readonly reasons: readonly PackApplicabilityReasonCode[];
  readonly authorityRegistry: { readonly id: AuthoritySourceRegistryId; readonly version: number; readonly reviewedAt: AccountingDate };
  readonly authoritySources: readonly AuthoritySourceVersionReference[];
  readonly factSources: readonly AccountingSourceReference[];
  readonly decisionReview?: ApplicabilityDecisionReview;
  readonly decisionBasis: "all-matching-rules-agree" | "no-rule-matched" | "not-evaluated" | "conflicting-rules";
  readonly assessmentBoundary: "explicit-reviewed-rule-set";
  readonly audit: AccountingAuditMetadata;
}

/** Input to the fail-closed applicability evaluator. */
export interface PackApplicabilityAssessmentInput {
  readonly id: PackApplicabilityAssessmentId;
  readonly version: number;
  readonly selection: AccountingPackSelection;
  readonly jurisdiction: JurisdictionDefinition;
  readonly ruleSet: PackApplicabilityRuleSet;
  readonly authorityRegistry: AuthoritySourceRegistry;
  readonly facts: readonly ApplicabilityFact[];
  readonly decisionReview?: ApplicabilityDecisionReview;
  readonly audit: AccountingAuditMetadata;
}

/** One declarative test case for an exact pack/version. */
export interface PackConformanceFixture {
  readonly id: string;
  readonly capability: string;
  readonly description: string;
  readonly inputFingerprint: string;
  readonly expectedResultFingerprint: string;
  readonly authoritySources: readonly AuthoritySourceVersionReference[];
  readonly limitations: readonly string[];
}

/** Immutable test suite definition. Fixtures describe a declared coverage set, not regulator accreditation. */
export interface PackConformanceSuite {
  readonly id: PackConformanceSuiteId;
  readonly version: number;
  readonly packId: AccountingPackId;
  readonly packVersion: number;
  readonly packCode: string;
  readonly fixtures: readonly PackConformanceFixture[];
  readonly authorityRegistry: { readonly id: AuthoritySourceRegistryId; readonly version: number };
  readonly authoritySources: readonly AuthoritySourceVersionReference[];
  readonly createdBy: AccountingActorReference;
  readonly createdAt: AccountingInstant;
  readonly limitations: readonly string[];
  readonly audit: AccountingAuditMetadata;
}

/** Observed result of a fixture run in the consuming test harness. */
export interface PackConformanceObservation {
  readonly fixtureId: string;
  readonly actualResultFingerprint: string;
  readonly executedAt: AccountingInstant;
  readonly evidence: AccountingSourceReference;
}

/** Outcome for one exact fixture. */
export interface PackConformanceFixtureResult {
  readonly fixtureId: string;
  readonly status: "passed" | "failed" | "not-run";
  readonly expectedResultFingerprint: string;
  readonly actualResultFingerprint?: string;
  readonly executedAt?: AccountingInstant;
  readonly evidence?: AccountingSourceReference;
}

/** Recorded comparison of the observed fixture results against the suite contract. */
export interface PackConformanceAssessment {
  readonly id: PackConformanceAssessmentId;
  readonly version: number;
  readonly suite: { readonly id: PackConformanceSuiteId; readonly version: number };
  readonly pack: { readonly id: AccountingPackId; readonly version: number; readonly code: string };
  readonly status: "passed" | "failed" | "incomplete";
  readonly fixtureResults: readonly PackConformanceFixtureResult[];
  readonly summary: {
    readonly fixtureCount: number;
    readonly passedCount: number;
    readonly failedCount: number;
    readonly notRunCount: number;
  };
  readonly claimBoundary: "declared-fixture-set-only";
  readonly audit: AccountingAuditMetadata;
}

/** Explicit result of assessing a conformance suite; no test code is executed by this function. */
export interface PackConformanceAssessmentInput {
  readonly id: PackConformanceAssessmentId;
  readonly version: number;
  readonly suite: PackConformanceSuite;
  readonly observations: readonly PackConformanceObservation[];
  readonly audit: AccountingAuditMetadata;
}

/** Small helper type for catalogue records that are intentionally not executable packs. */
export interface PhilippineAccountingPackBlueprint {
  readonly code: string;
  readonly name: string;
  readonly kind: AccountingPackKind;
  readonly jurisdictionCode: "PH";
  readonly packVersion: number;
  readonly sourceRecords: readonly AuthoritySourceVersionReference[];
  readonly effectiveDatePosture:
    | "explicit-window"
    | "standard-or-instrument-specific"
    | "source-as-of"
    | "issue-date-only"
    | "conflicting-publication-metadata"
    | "unresolved";
  readonly applicabilityPosture:
    | "requires-framework-selection"
    | "requires-entity-eligibility-review"
    | "requires-regulator-scope-review"
    | "requires-taxpayer-scope-review"
    | "requires-public-sector-scope-review";
  readonly conformanceScenarios: readonly string[];
  readonly implementationStatus: "metadata-only";
  readonly limitations: readonly string[];
}

/** Aggregate for persisting a complete source-backed jurisdiction registry. */
export interface JurisdictionPackPersistenceAdapter {
  readonly jurisdictionRegistries: import("../persistence/types.js").ReportingSnapshotRepository<JurisdictionRegistrySnapshot>;
  readonly accountingPackManifests: import("../persistence/types.js").ReportingSnapshotRepository<import("./types.js").AccountingPackManifest>;
  readonly authoritySourceRegistries: import("../persistence/types.js").ReportingSnapshotRepository<AuthoritySourceRegistry>;
  readonly applicabilityRuleSets: import("../persistence/types.js").ReportingSnapshotRepository<PackApplicabilityRuleSet>;
  readonly applicabilityAssessments: import("../persistence/types.js").ReportingSnapshotRepository<PackApplicabilityAssessment>;
  readonly conformanceSuites: import("../persistence/types.js").ReportingSnapshotRepository<PackConformanceSuite>;
  readonly conformanceAssessments: import("../persistence/types.js").ReportingSnapshotRepository<PackConformanceAssessment>;
}

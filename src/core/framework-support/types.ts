import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingBasisDefinition, AccountingBasisFamily } from "../accounting-foundations/types.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";

/** Stable identifier for one framework family/adoption profile. */
export type AccountingFrameworkProfileId = AccountingIdentifier<"framework-profile">;

/** Extensible stable family code; built-in identifiers remain compatible. */
export type AccountingFrameworkFamily =
  | "pfrs-accounting-standards"
  | "pfrs-for-smes"
  | "pfrs-for-small-entities"
  | "ifrs-accounting-standards"
  | (string & {});

/** Relationship of a profile to its jurisdiction's standards process. */
export type AccountingFrameworkAdoptionStatus =
  | "locally-adopted" | "international-reference" | "domestic-standard"
  | "regional-adoption" | "directly-issued" | "other";

/** How the profile's effective date can be evaluated without interpreting individual standards. */
export type AccountingFrameworkEffectiveDateModel = "profile-window" | "standard-specific";

/** Implementation maturity of the profile's accounting requirements. */
export type AccountingFrameworkImplementationStatus = "metadata-only";

/** Immutable, versioned identity and provenance for an accounting framework profile. */
export interface AccountingFrameworkProfile {
  /** Stable identity across profile revisions. */
  readonly id: AccountingFrameworkProfileId;
  /** Stable machine-readable code, unique within the registry. */
  readonly code: string;
  /** Human-readable framework/profile name. */
  readonly name: string;
  /** Framework family; local adoptions remain distinct from international references. */
  readonly family: AccountingFrameworkFamily;
  /** Required basis family for this framework. New family codes must set this explicitly. */
  readonly requiredAccountingBasisFamily?: AccountingBasisFamily;
  /** ISO alpha-2 country, bounded subdivision code, or GLOBAL for an international reference. */
  readonly jurisdictionCode: string;
  /** Standard setter, adoption authority, or competent local authority. */
  readonly authority: string;
  /** Human-readable edition or adoption-register identity. */
  readonly edition: string;
  /** Positive immutable profile version. */
  readonly version: number;
  /** Whether this is a locally adopted profile or an international reference. */
  readonly adoptionStatus: AccountingFrameworkAdoptionStatus;
  /** Current profile capability; this milestone ships metadata, not standards rules. */
  readonly implementationStatus: AccountingFrameworkImplementationStatus;
  /** Whether a single profile-level date range is authoritative for selection. */
  readonly effectiveDateModel: AccountingFrameworkEffectiveDateModel;
  /** Inclusive effective-from date for profile-window editions. */
  readonly effectiveFrom?: AccountingDate;
  /** Exclusive effective-to date for profile-window editions. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Whether an earlier annual reporting period may explicitly elect early application. */
  readonly earlyApplicationPermitted: boolean;
  /** Whether selection requires caller-supplied evidence of entity eligibility. */
  readonly requiresEligibilityAttestation: boolean;
  /** Optional formal adoption or publication date. */
  readonly adoptedOrPublishedDate?: AccountingDate;
  /** Official source references for the profile identity and effective-date metadata. */
  readonly sourceReferences: readonly AccountingSourceReference[];
  /** Date on which the source register supporting this profile was reviewed. */
  readonly sourceReviewedAt: AccountingDate;
  /** Material scope limitations and requirements not implemented by this metadata profile. */
  readonly limitations: readonly string[];
}

/** Input accepted by the immutable profile factory. */
export type AccountingFrameworkProfileInput = AccountingFrameworkProfile;

/** Snapshot of the accounting basis used when the framework was selected. */
export interface AccountingFrameworkBasisSnapshot {
  /** Stable accounting-basis identifier. */
  readonly id: AccountingBasisDefinition["id"];
  /** Caller-defined accounting-basis code. */
  readonly code: string;
  /** Display name of the selected accounting basis. */
  readonly name: string;
  /** Broad accounting-basis family. */
  readonly family: AccountingBasisFamily;
  /** Standard setter or authority recorded by the accounting basis. */
  readonly authority: string;
  /** Immutable accounting-basis version. */
  readonly version: number;
  /** Optional jurisdiction code captured on the basis definition. */
  readonly jurisdictionCode?: string;
}

/** Explicit inputs used to resolve one profile for one reporting period. */
export interface AccountingFrameworkResolutionQuery {
  /** Exact immutable profile identifier; no locale-based default is applied. */
  readonly profileId: AccountingFrameworkProfileId;
  /** Exact profile version to preserve historical selection. */
  readonly profileVersion: number;
  /** Fully resolved accounting-basis definition selected for the report. */
  readonly accountingBasis: AccountingBasisDefinition;
  /** Legal entity jurisdiction from the resolved entity context. */
  readonly entityJurisdictionCode: string;
  /** Inclusive start of the reporting period. */
  readonly reportingPeriodStartDate: AccountingDate;
  /** Exclusive end of the reporting period. */
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  /** Explicit election when applying a profile before its ordinary effective date. */
  readonly earlyApplicationElected?: boolean;
  /** Source evidence for the entity's eligibility under this framework profile. */
  readonly eligibilityAttestation?: AccountingSourceReference;
  /** Source evidence that standard-by-standard adoption dates were reviewed for this period. */
  readonly standardDateAttestation?: AccountingSourceReference;
}

/** Resulting application/date posture recorded with each reporting period. */
export type AccountingFrameworkApplicationMode =
  | "ordinary"
  | "early-application"
  | "standard-date-attested";

/** Exact framework and accounting-basis snapshot selected for one reporting period. */
export interface AccountingFrameworkSelection {
  /** Immutable framework profile snapshot selected by the caller. */
  readonly profile: AccountingFrameworkProfile;
  /** Immutable accounting-basis identity/version selected for the report. */
  readonly accountingBasis: AccountingFrameworkBasisSnapshot;
  /** Legal entity jurisdiction used when resolving the profile. */
  readonly entityJurisdictionCode: string;
  /** Inclusive reporting-period start date. */
  readonly reportingPeriodStartDate: AccountingDate;
  /** Exclusive reporting-period end date. */
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  /** Date/election posture applied during selection. */
  readonly applicationMode: AccountingFrameworkApplicationMode;
  /** Evidence supplied for an entity-applicability decision, when required. */
  readonly eligibilityAttestation?: AccountingSourceReference;
  /** Evidence supplied for a standard-specific adoption-date review, when required. */
  readonly standardDateAttestation?: AccountingSourceReference;
}

import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";

/** Stable identity for one jurisdiction version. */
export type JurisdictionId = AccountingIdentifier<"jurisdiction">;

/** Stable identity for one subject-to-jurisdiction relationship. */
export type JurisdictionRelationshipId = AccountingIdentifier<"jurisdiction-relationship">;

/** Jurisdiction levels supported by the registry. */
export type JurisdictionKind =
  | "global"
  | "supranational"
  | "country"
  | "subnational"
  | "territory"
  | "local";

/** Exact parent reference; a parent version is never inferred. */
export interface JurisdictionParentReference {
  /** Parent jurisdiction identity. */
  readonly id: JurisdictionId;
  /** Exact immutable parent version. */
  readonly version: number;
}

/** Immutable, effective-dated jurisdiction definition. */
export interface JurisdictionDefinition {
  /** Stable jurisdiction identity across versions. */
  readonly id: JurisdictionId;
  /** Official or caller-maintained code, unique within its parent and kind. */
  readonly code: string;
  /** Human-readable jurisdiction name. */
  readonly name: string;
  /** Administrative level of this jurisdiction. */
  readonly kind: JurisdictionKind;
  /** Exact parent definition; omitted only for a global root. */
  readonly parent?: JurisdictionParentReference;
  /** Positive immutable definition version. */
  readonly version: number;
  /** Inclusive start of the definition's effective range. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end of the definition's effective range. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Competent authority or source registry owner. */
  readonly authority: string;
  /** Source evidence supporting the identity and scope. */
  readonly sourceReferences: readonly AccountingSourceReference[];
  /** Date on which the supporting source was reviewed. */
  readonly sourceReviewedAt: AccountingDate;
}

/** Subject types that may have more than one applicable jurisdiction. */
export type JurisdictionSubjectKind =
  | "entity"
  | "establishment"
  | "transaction"
  | "asset"
  | "tax-event"
  | "reporting-artifact";

/** One source-backed, effective-dated jurisdiction assignment. */
export interface JurisdictionRelationship {
  /** Stable relationship identity. */
  readonly id: JurisdictionRelationshipId;
  /** Subject category. */
  readonly subjectKind: JurisdictionSubjectKind;
  /** Stable identifier in the subject's owning system. */
  readonly subjectId: string;
  /** Exact jurisdiction definition to which the subject is related. */
  readonly jurisdiction: JurisdictionParentReference;
  /** Inclusive start of this relationship. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end of this relationship. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Evidence supporting this relationship and its effective period. */
  readonly source: AccountingSourceReference;
}

/** A versioned registry snapshot containing definitions and subject assignments. */
export interface JurisdictionRegistry {
  /** Immutable jurisdiction definitions. */
  readonly jurisdictions: readonly JurisdictionDefinition[];
  /** Immutable subject-to-jurisdiction assignments. */
  readonly relationships: readonly JurisdictionRelationship[];
}

/** Exact jurisdiction version requested for hierarchy resolution. */
export interface JurisdictionResolutionQuery {
  /** Requested jurisdiction. */
  readonly jurisdictionId: JurisdictionId;
  /** Exact definition version; no latest-version fallback. */
  readonly version: number;
  /** Date for which the jurisdiction path is needed. */
  readonly asOfDate: AccountingDate;
}

/** Subject query used to resolve all active jurisdiction assignments. */
export interface JurisdictionRelationshipQuery {
  /** Subject category. */
  readonly subjectKind: JurisdictionSubjectKind;
  /** Stable identifier in the subject's owning system. */
  readonly subjectId: string;
  /** Date for which relationships are needed. */
  readonly asOfDate: AccountingDate;
}

/** Stable identity for one framework, adoption, overlay, or adapter pack. */
export type AccountingPackId = AccountingIdentifier<"accounting-pack">;

/** Distinct extension types; regulatory and recordkeeping packs are not frameworks. */
export type AccountingPackKind =
  | "accounting-framework"
  | "local-adoption"
  | "regulatory-prudential"
  | "recordkeeping"
  | "industry"
  | "reporting-export";

/** Exact jurisdiction version included in a pack's scope. */
export interface AccountingPackJurisdictionScope {
  /** Jurisdiction identity. */
  readonly jurisdictionId: JurisdictionId;
  /** Exact jurisdiction version. */
  readonly jurisdictionVersion: number;
}

/** Machine-readable evidence that a pack has tests or external review. */
export interface AccountingPackEvidence {
  /** Evidence purpose. */
  readonly kind: "automated-test" | "contract-test" | "professional-review";
  /** Source-system reference to the test result or review record. */
  readonly source: AccountingSourceReference;
}

/** Metadata-only pack manifest; it does not itself implement accounting rules. */
export interface AccountingPackManifest {
  /** Stable pack identity across revisions. */
  readonly id: AccountingPackId;
  /** Stable machine-readable pack code. */
  readonly code: string;
  /** Human-readable pack name. */
  readonly name: string;
  /** Distinct type of framework or extension. */
  readonly kind: AccountingPackKind;
  /** Positive immutable manifest version. */
  readonly version: number;
  /** Exact Accounting Engine API contract version expected by this pack. */
  readonly accountingEngineApiVersion: string;
  /** Standard setter, regulator, or competent authority. */
  readonly authority: string;
  /** Exact jurisdiction versions in scope. */
  readonly jurisdictions: readonly AccountingPackJurisdictionScope[];
  /** Entity classes for which the pack declares scope. */
  readonly entityClasses: readonly string[];
  /** Industry codes for which the pack declares scope. */
  readonly industryCodes: readonly string[];
  /** Inclusive effective start date. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive effective end date. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Optional inclusive transition-window start. */
  readonly transitionFrom?: AccountingDate;
  /** Optional exclusive transition-window end. */
  readonly transitionToExclusive?: AccountingDate;
  /** Topics the pack declares as within its scope; not proof of implementation. */
  readonly declaredTopics: readonly string[];
  /** Explicit unsupported behavior and scope boundaries. */
  readonly limitations: readonly string[];
  /** Test and professional-review evidence references. */
  readonly evidence: readonly AccountingPackEvidence[];
  /** Official or authoritative source references. */
  readonly sourceReferences: readonly AccountingSourceReference[];
  /** Date on which the supporting source register was reviewed. */
  readonly sourceReviewedAt: AccountingDate;
}

/** Exact pack version and period request; selection never chooses a latest version. */
export interface AccountingPackSelectionQuery {
  /** Exact pack identifier. */
  readonly packId: AccountingPackId;
  /** Exact pack version. */
  readonly version: number;
  /** Exact API contract version of the consuming Accounting Engine. */
  readonly accountingEngineApiVersion: string;
  /** Caller-resolved jurisdiction ancestry applicable to this selection. */
  readonly jurisdictions: readonly AccountingPackJurisdictionScope[];
  /** Explicitly asserted entity class. */
  readonly entityClass: string;
  /** Explicit industry code when selecting an industry pack. */
  readonly industryCode?: string;
  /** Inclusive start of the reporting period. */
  readonly reportingPeriodStartDate: AccountingDate;
  /** Exclusive end of the reporting period. */
  readonly reportingPeriodEndDateExclusive: AccountingDate;
}

/** Reproducible, immutable snapshot of an explicitly requested pack version. */
export interface AccountingPackSelection {
  /** Exact immutable manifest selected by the caller. */
  readonly manifest: AccountingPackManifest;
  /** Exact jurisdiction versions supplied by the caller. */
  readonly selectedJurisdictions: readonly AccountingPackJurisdictionScope[];
  /** Explicit entity class used for this selection. */
  readonly entityClass: string;
  /** Explicit industry code, when relevant. */
  readonly industryCode?: string;
  /** Inclusive reporting period start. */
  readonly reportingPeriodStartDate: AccountingDate;
  /** Exclusive reporting period end. */
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  /** Whether the selected period intersects a declared transition window. */
  readonly transitionWindowStatus: "not-declared" | "outside-window" | "intersects-window";
}

/** Resource bounds for untrusted jurisdiction and pack inputs. */
export const JURISDICTION_AND_PACK_LIMITS = Object.freeze({
  /** Maximum jurisdiction definitions per registry snapshot. */
  maxJurisdictions: 5_000,
  /** Maximum subject relationships per registry snapshot. */
  maxRelationships: 20_000,
  /** Maximum source/evidence references per definition or manifest. */
  maxReferences: 100,
  /** Maximum declared topics or limitation records per manifest. */
  maxManifestEntries: 200,
});

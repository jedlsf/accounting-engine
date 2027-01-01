import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingFrameworkProfile } from "../framework-support/types.js";
import type { AccountingPackKind, AccountingPackManifest, JurisdictionDefinition, JurisdictionParentReference, JurisdictionRelationship } from "../jurisdiction-and-packs/types.js";
import type { AuthoritySourceRegistry, AuthoritySourceVersionReference, PackApplicabilityRuleSet, PackConformanceSuite } from "../jurisdiction-and-packs/wave-f-types.js";

/** Stable, branded identity for one accounting-overlay family. */
export type AccountingOverlayId = AccountingIdentifier<"accounting-overlay">;
/** Exact immutable overlay reference; composition never resolves a different version. */
export interface AccountingOverlayReference { readonly id: AccountingOverlayId; readonly version: number; }
/** Responsibility category for a country, framework, authority or reporting extension. */
export type AccountingOverlayKind = "base" | "jurisdiction" | "framework" | "authority" | "regulatory" | "recordkeeping" | "industry" | "reporting-export";

/** Data-only pack metadata contributed by a country or authority overlay. */
export interface AccountingOverlayPackBlueprint {
  readonly code: string;
  readonly name: string;
  readonly kind: AccountingPackKind;
  readonly jurisdictionCode: string;
  readonly packVersion: number;
  readonly sourceRecords: readonly AuthoritySourceVersionReference[];
  readonly effectiveDatePosture: "explicit-window" | "standard-or-instrument-specific" | "source-as-of" | "issue-date-only" | "conflicting-publication-metadata" | "unresolved";
  readonly applicabilityPosture: "requires-framework-selection" | "requires-entity-eligibility-review" | "requires-regulator-scope-review" | "requires-taxpayer-scope-review" | "requires-public-sector-scope-review";
  readonly conformanceScenarios: readonly string[];
  readonly implementationStatus: "metadata-only";
  readonly limitations: readonly string[];
}

/** Typed, additive capabilities contributed by an overlay. */
export interface AccountingOverlayContribution {
  readonly jurisdictionDefinitions?: readonly JurisdictionDefinition[];
  readonly jurisdictionRelationships?: readonly JurisdictionRelationship[];
  readonly frameworkProfiles?: readonly AccountingFrameworkProfile[];
  readonly authoritySourceRegistries?: readonly AuthoritySourceRegistry[];
  readonly authoritySourceReferences?: readonly AuthoritySourceVersionReference[];
  readonly packManifests?: readonly AccountingPackManifest[];
  readonly packBlueprints?: readonly AccountingOverlayPackBlueprint[];
  readonly applicabilityRuleSets?: readonly PackApplicabilityRuleSet[];
  readonly conformanceSuites?: readonly PackConformanceSuite[];
}

/** Immutable overlay definition with exact parent dependencies and source limitations. */
export interface AccountingOverlayDefinition {
  readonly id: AccountingOverlayId;
  readonly code: string;
  readonly name: string;
  readonly kind: AccountingOverlayKind;
  readonly version: number;
  readonly countryCode?: string;
  readonly authorityCode?: string;
  readonly targetJurisdiction?: JurisdictionParentReference;
  readonly extends: readonly AccountingOverlayReference[];
  readonly effectiveFrom?: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  readonly sourceReferences: readonly AccountingSourceReference[];
  readonly limitations: readonly string[];
  readonly contribution: AccountingOverlayContribution;
}
/** Input contract accepted by the overlay factory. */
export type AccountingOverlayDefinitionInput = AccountingOverlayDefinition;

/** Exact overlay combination and reporting period requested by a consumer. */
export interface AccountingOverlayCompositionQuery {
  readonly overlayReferences: readonly AccountingOverlayReference[];
  readonly reportingPeriodStartDate: AccountingDate;
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  readonly countryCode?: string;
}
/** Frozen, reproducible result of exact overlay composition. */
export interface AccountingOverlayCompositionSnapshot {
  readonly selectedOverlayReferences: readonly AccountingOverlayReference[];
  readonly resolvedOverlayReferences: readonly AccountingOverlayReference[];
  readonly countryCode?: string;
  readonly reportingPeriodStartDate: AccountingDate;
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  readonly jurisdictionRegistry?: {
    readonly jurisdictions: readonly JurisdictionDefinition[];
    readonly relationships: readonly JurisdictionRelationship[];
  };
  readonly frameworkProfiles: readonly AccountingFrameworkProfile[];
  readonly authoritySourceRegistries: readonly AuthoritySourceRegistry[];
  readonly authoritySourceReferences: readonly AuthoritySourceVersionReference[];
  readonly packManifests: readonly AccountingPackManifest[];
  readonly packBlueprints: readonly AccountingOverlayPackBlueprint[];
  readonly applicabilityRuleSets: readonly PackApplicabilityRuleSet[];
  readonly conformanceSuites: readonly PackConformanceSuite[];
  readonly limitations: readonly string[];
}

/** Resource bounds applied when validating overlay contributions. */
export const ACCOUNTING_OVERLAY_LIMITS = Object.freeze({
  maxExtends: 32, maxSourceReferences: 200, maxLimitations: 200,
  maxJurisdictions: 5_000, maxRelationships: 20_000, maxFrameworkProfiles: 1_000,
  maxAuthorityRegistries: 100, maxAuthoritySourceReferences: 20_000,
  maxPackManifests: 5_000, maxPackBlueprints: 5_000,
  maxApplicabilityRuleSets: 5_000, maxConformanceSuites: 5_000,
});

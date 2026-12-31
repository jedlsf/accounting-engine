import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingFrameworkProfile } from "../framework-support/types.js";
import type { AccountingPackKind, AccountingPackManifest, JurisdictionDefinition, JurisdictionParentReference, JurisdictionRelationship } from "../jurisdiction-and-packs/types.js";
import type { AuthoritySourceRegistry, AuthoritySourceVersionReference, PackApplicabilityRuleSet, PackConformanceSuite } from "../jurisdiction-and-packs/wave-f-types.js";

export type AccountingOverlayId = AccountingIdentifier<"accounting-overlay">;
export interface AccountingOverlayReference { readonly id: AccountingOverlayId; readonly version: number; }
export type AccountingOverlayKind = "base" | "jurisdiction" | "framework" | "authority" | "regulatory" | "recordkeeping" | "industry" | "reporting-export";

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
export type AccountingOverlayDefinitionInput = AccountingOverlayDefinition;

export interface AccountingOverlayCompositionQuery {
  readonly overlayReferences: readonly AccountingOverlayReference[];
  readonly reportingPeriodStartDate: AccountingDate;
  readonly reportingPeriodEndDateExclusive: AccountingDate;
  readonly countryCode?: string;
}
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

export const ACCOUNTING_OVERLAY_LIMITS = Object.freeze({
  maxExtends: 32, maxSourceReferences: 200, maxLimitations: 200,
  maxJurisdictions: 5_000, maxRelationships: 20_000, maxFrameworkProfiles: 1_000,
  maxAuthorityRegistries: 100, maxAuthoritySourceReferences: 20_000,
  maxPackManifests: 5_000, maxPackBlueprints: 5_000,
  maxApplicabilityRuleSets: 5_000, maxConformanceSuites: 5_000,
});

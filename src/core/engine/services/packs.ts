import {
  createAccountingPackManifest as createManifest,
  resolveJurisdictionPath,
  resolveJurisdictionRelationships,
  selectAccountingPack,
} from "../../domains/jurisdiction-and-packs/factory.js";
import { createJurisdictionRegistrySnapshot } from "../../domains/jurisdiction-and-packs/registry-snapshots.js";
import { createAuthoritySourceRegistry as createAuthorityRegistry } from "../../domains/jurisdiction-and-packs/authority-sources.js";
import {
  createPackApplicabilityRuleSet,
  assessPackApplicability,
} from "../../domains/jurisdiction-and-packs/applicability.js";
import {
  createPackConformanceSuite,
  assessPackConformance,
} from "../../domains/jurisdiction-and-packs/conformance.js";
import type {
  AccountingPackManifest,
  AccountingPackSelection,
  AccountingPackSelectionQuery,
  JurisdictionResolutionQuery,
  JurisdictionRelationshipQuery,
} from "../../domains/jurisdiction-and-packs/types.js";
import type {
  AuthoritySourceRegistry,
  JurisdictionRegistrySnapshot,
  PackApplicabilityAssessment,
  PackApplicabilityAssessmentInput,
  PackApplicabilityRuleSet,
  PackConformanceAssessment,
  PackConformanceAssessmentInput,
  PackConformanceSuite,
} from "../../domains/jurisdiction-and-packs/wave-f-types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Exact immutable jurisdiction snapshot input, including ID, version and audit provenance. */
export type AccountingEngineJurisdictionRegistrySnapshotInput = JurisdictionRegistrySnapshot;

/** Application-facing jurisdiction, authority-source, pack and conformance snapshot facade. */
export class AccountingEnginePacksService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Validates and persists one versioned jurisdiction registry snapshot. */
  public createJurisdictionRegistry(
    input: AccountingEngineJurisdictionRegistrySnapshotInput,
  ): Promise<JurisdictionRegistrySnapshot> {
    return runAccountingEngineOperation(this.context, "packs.createJurisdictionRegistry", async () => {
      const snapshot = createJurisdictionRegistrySnapshot(input);
      return this.context.store.jurisdictionPacks.jurisdictionRegistries.create(snapshot);
    });
  }

  /** Reads one exact immutable jurisdiction-registry version. */
  public getJurisdictionRegistry(
    id: JurisdictionRegistrySnapshot["id"],
    version: number,
  ): Promise<JurisdictionRegistrySnapshot> {
    return runAccountingEngineOperation(this.context, "packs.getJurisdictionRegistry", async () => {
      const snapshot = await this.context.store.jurisdictionPacks.jurisdictionRegistries.get(id, version);
      if (snapshot === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact jurisdiction-registry version was not found.", id);
      }
      return snapshot;
    });
  }

  /** Reads the latest explicitly stored jurisdiction-registry version for one identity. */
  public getLatestJurisdictionRegistry(id: JurisdictionRegistrySnapshot["id"]): Promise<JurisdictionRegistrySnapshot> {
    return runAccountingEngineOperation(this.context, "packs.getLatestJurisdictionRegistry", async () => {
      const snapshot = await this.context.store.jurisdictionPacks.jurisdictionRegistries.getLatest(id);
      if (snapshot === undefined) {
        throw new AccountingEngineServiceError("not-found", "The jurisdiction registry was not found.", id);
      }
      return snapshot;
    });
  }

  /** Resolves an exact jurisdiction ID/version and as-of date from a supplied snapshot. */
  public resolveJurisdictionPath(
    snapshot: JurisdictionRegistrySnapshot,
    query: JurisdictionResolutionQuery,
  ): Promise<ReturnType<typeof resolveJurisdictionPath>> {
    return runAccountingEngineOperation(this.context, "packs.resolveJurisdictionPath", async () =>
      resolveJurisdictionPath(snapshot.registry, query));
  }

  /** Returns all active assignments for the exact subject and date without selecting one implicitly. */
  public resolveJurisdictionRelationships(
    snapshot: JurisdictionRegistrySnapshot,
    query: JurisdictionRelationshipQuery,
  ): Promise<ReturnType<typeof resolveJurisdictionRelationships>> {
    return runAccountingEngineOperation(this.context, "packs.resolveJurisdictionRelationships", async () =>
      resolveJurisdictionRelationships(snapshot.registry, query));
  }

  /** Validates and persists one exact metadata-only accounting-pack manifest version. */
  public createManifest(input: AccountingPackManifest): Promise<AccountingPackManifest> {
    return runAccountingEngineOperation(this.context, "packs.createManifest", async () => {
      const manifest = createManifest(input);
      return this.context.store.jurisdictionPacks.accountingPackManifests.create(manifest);
    });
  }

  /** Reads one exact immutable accounting-pack manifest version. */
  public getManifest(id: AccountingPackManifest["id"], version: number): Promise<AccountingPackManifest> {
    return runAccountingEngineOperation(this.context, "packs.getManifest", async () => {
      const manifest = await this.context.store.jurisdictionPacks.accountingPackManifests.get(id, version);
      if (manifest === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact accounting-pack manifest version was not found.", id);
      }
      return manifest;
    });
  }

  /** Reads the latest stored manifest for an identity; it does not select or apply that version. */
  public getLatestManifest(id: AccountingPackManifest["id"]): Promise<AccountingPackManifest> {
    return runAccountingEngineOperation(this.context, "packs.getLatestManifest", async () => {
      const manifest = await this.context.store.jurisdictionPacks.accountingPackManifests.getLatest(id);
      if (manifest === undefined) {
        throw new AccountingEngineServiceError("not-found", "The accounting-pack manifest was not found.", id);
      }
      return manifest;
    });
  }

  /** Selects an exact manifest version from a caller-supplied set and explicit scope query. */
  public select(
    manifests: readonly AccountingPackManifest[],
    query: AccountingPackSelectionQuery,
  ): Promise<AccountingPackSelection> {
    return runAccountingEngineOperation(this.context, "packs.select", async () =>
      selectAccountingPack(manifests, query));
  }

  /** Validates and persists one authority-source registry snapshot. */
  public createAuthoritySourceRegistry(input: AuthoritySourceRegistry): Promise<AuthoritySourceRegistry> {
    return runAccountingEngineOperation(this.context, "packs.createAuthoritySourceRegistry", async () => {
      const registry = createAuthorityRegistry(input);
      return this.context.store.jurisdictionPacks.authoritySourceRegistries.create(registry);
    });
  }

  /** Reads one exact immutable authority-source registry version. */
  public getAuthoritySourceRegistry(
    id: AuthoritySourceRegistry["id"],
    version: number,
  ): Promise<AuthoritySourceRegistry> {
    return runAccountingEngineOperation(this.context, "packs.getAuthoritySourceRegistry", async () => {
      const registry = await this.context.store.jurisdictionPacks.authoritySourceRegistries.get(id, version);
      if (registry === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact authority-source registry version was not found.", id);
      }
      return registry;
    });
  }

  /** Reads the latest stored authority-source registry snapshot; it does not assert currentness. */
  public getLatestAuthoritySourceRegistry(id: AuthoritySourceRegistry["id"]): Promise<AuthoritySourceRegistry> {
    return runAccountingEngineOperation(this.context, "packs.getLatestAuthoritySourceRegistry", async () => {
      const registry = await this.context.store.jurisdictionPacks.authoritySourceRegistries.getLatest(id);
      if (registry === undefined) {
        throw new AccountingEngineServiceError("not-found", "The authority-source registry was not found.", id);
      }
      return registry;
    });
  }

  /** Validates and persists one exact-version declarative applicability rule set. */
  public createApplicabilityRuleSet(input: PackApplicabilityRuleSet): Promise<PackApplicabilityRuleSet> {
    return runAccountingEngineOperation(this.context, "packs.createApplicabilityRuleSet", async () => {
      const ruleSet = createPackApplicabilityRuleSet(input);
      return this.context.store.jurisdictionPacks.applicabilityRuleSets.create(ruleSet);
    });
  }

  /** Reads one exact immutable applicability-rule-set version. */
  public getApplicabilityRuleSet(
    id: PackApplicabilityRuleSet["id"],
    version: number,
  ): Promise<PackApplicabilityRuleSet> {
    return runAccountingEngineOperation(this.context, "packs.getApplicabilityRuleSet", async () => {
      const ruleSet = await this.context.store.jurisdictionPacks.applicabilityRuleSets.get(id, version);
      if (ruleSet === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact applicability-rule-set version was not found.", id);
      }
      return ruleSet;
    });
  }

  /** Assesses one exact reviewed rule set and persists the explicit result. */
  public assessApplicability(input: PackApplicabilityAssessmentInput): Promise<PackApplicabilityAssessment> {
    return runAccountingEngineOperation(this.context, "packs.assessApplicability", async () => {
      const assessment = assessPackApplicability(input);
      return this.context.store.jurisdictionPacks.applicabilityAssessments.create(assessment);
    });
  }

  /** Reads one exact immutable applicability-assessment version. */
  public getApplicabilityAssessment(
    id: PackApplicabilityAssessment["id"],
    version: number,
  ): Promise<PackApplicabilityAssessment> {
    return runAccountingEngineOperation(this.context, "packs.getApplicabilityAssessment", async () => {
      const assessment = await this.context.store.jurisdictionPacks.applicabilityAssessments.get(id, version);
      if (assessment === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact applicability-assessment version was not found.", id);
      }
      return assessment;
    });
  }

  /** Validates and persists one conformance-suite definition; no fixture code is executed. */
  public createConformanceSuite(input: PackConformanceSuite): Promise<PackConformanceSuite> {
    return runAccountingEngineOperation(this.context, "packs.createConformanceSuite", async () => {
      const suite = createPackConformanceSuite(input);
      return this.context.store.jurisdictionPacks.conformanceSuites.create(suite);
    });
  }

  /** Reads one exact immutable conformance-suite version. */
  public getConformanceSuite(id: PackConformanceSuite["id"], version: number): Promise<PackConformanceSuite> {
    return runAccountingEngineOperation(this.context, "packs.getConformanceSuite", async () => {
      const suite = await this.context.store.jurisdictionPacks.conformanceSuites.get(id, version);
      if (suite === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact conformance-suite version was not found.", id);
      }
      return suite;
    });
  }

  /** Compares caller-executed fixture observations with one exact suite and persists the assessment. */
  public assessConformance(input: PackConformanceAssessmentInput): Promise<PackConformanceAssessment> {
    return runAccountingEngineOperation(this.context, "packs.assessConformance", async () => {
      const assessment = assessPackConformance(input);
      return this.context.store.jurisdictionPacks.conformanceAssessments.create(assessment);
    });
  }

  /** Reads one exact immutable conformance-assessment version. */
  public getConformanceAssessment(
    id: PackConformanceAssessment["id"],
    version: number,
  ): Promise<PackConformanceAssessment> {
    return runAccountingEngineOperation(this.context, "packs.getConformanceAssessment", async () => {
      const assessment = await this.context.store.jurisdictionPacks.conformanceAssessments.get(id, version);
      if (assessment === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact conformance-assessment version was not found.", id);
      }
      return assessment;
    });
  }
}

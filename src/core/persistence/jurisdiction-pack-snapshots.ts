import { createInMemoryReportingSnapshotRepository } from "./reporting-snapshots.js";
import type {
  JurisdictionPackPersistenceAdapter,
} from "../jurisdiction-and-packs/wave-f-types.js";
import type {
  AuthoritySourceRegistry,
  JurisdictionRegistrySnapshot,
  PackApplicabilityAssessment,
  PackApplicabilityRuleSet,
  PackConformanceAssessment,
  PackConformanceSuite,
} from "../jurisdiction-and-packs/wave-f-types.js";
import type { AccountingPackManifest } from "../jurisdiction-and-packs/types.js";

/**
 * Creates isolated in-memory repositories for jurisdiction and accounting-pack evidence.
 *
 * These repositories preserve exact immutable versions, identical replay, sequential
 * appends, and conflicting-version rejection. They are process-local, not a durable
 * legal register or production database.
 */
export function createInMemoryJurisdictionPackPersistenceAdapter(): JurisdictionPackPersistenceAdapter {
  return Object.freeze({
    jurisdictionRegistries: createInMemoryReportingSnapshotRepository<JurisdictionRegistrySnapshot>(),
    accountingPackManifests: createInMemoryReportingSnapshotRepository<AccountingPackManifest>(),
    authoritySourceRegistries: createInMemoryReportingSnapshotRepository<AuthoritySourceRegistry>(),
    applicabilityRuleSets: createInMemoryReportingSnapshotRepository<PackApplicabilityRuleSet>(),
    applicabilityAssessments: createInMemoryReportingSnapshotRepository<PackApplicabilityAssessment>(),
    conformanceSuites: createInMemoryReportingSnapshotRepository<PackConformanceSuite>(),
    conformanceAssessments: createInMemoryReportingSnapshotRepository<PackConformanceAssessment>(),
  });
}

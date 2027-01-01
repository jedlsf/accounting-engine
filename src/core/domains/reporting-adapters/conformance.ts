import { MajikMoney } from "@thezelijah/majik-money";
import type {
  DisclosureAssembly,
} from "../notes-and-disclosures/types.js";
import type { DisclosureCoverageAssessment } from "../notes-and-disclosures/requirements.js";
import type { ReconciliationRun } from "../reconciliation/types.js";
import type { ReportArtifact } from "../report-artifacts/types.js";
import type {
  ReportArtifactStorageProvider,
  ReportArtifactStoreReceipt,
} from "./types.js";
import type { AccountingActorReference, AccountingSourceReference } from "../common/audit.js";
import type { ReportArtifactInput } from "../report-artifacts/types.js";
import { sha256Bytes, verifyReportArtifactBytes } from "./integrity.js";

/** Minimal append-only repository contract exercised by reporting provider conformance. */
export interface VersionedReportingSnapshotRepository<T extends { readonly id: string; readonly version: number }> {
  create(snapshot: T): Promise<T>;
  get(id: string, version: number): Promise<T | undefined>;
  getLatest(id: string): Promise<T | undefined>;
}

/** Fixtures for an isolated repository conformance namespace. */
export interface ReportingSnapshotConformanceFixture<T extends { readonly id: string; readonly version: number }> {
  readonly first: T;
  readonly second: T;
  readonly conflictingFirst: T;
}

/** One repository conformance assertion. */
export interface ReportingProviderConformanceCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

/** Aggregate result from one immutable reporting repository. */
export interface ReportingRepositoryConformanceResult {
  readonly repository: string;
  readonly passed: boolean;
  readonly checks: readonly ReportingProviderConformanceCheck[];
}

/** Complete Reporting/Disclosure/Reconciliation snapshot-provider conformance fixtures. */
export interface ReportingSnapshotProviderConformanceInput {
  readonly repositories: {
    readonly reportArtifacts: VersionedReportingSnapshotRepository<ReportArtifact>;
    readonly reconciliationRuns: VersionedReportingSnapshotRepository<ReconciliationRun>;
    readonly disclosureAssemblies: VersionedReportingSnapshotRepository<DisclosureAssembly>;
    readonly disclosureAssessments: VersionedReportingSnapshotRepository<DisclosureCoverageAssessment>;
  };
  readonly fixtures: {
    readonly reportArtifacts: ReportingSnapshotConformanceFixture<ReportArtifact>;
    readonly reconciliationRuns: ReportingSnapshotConformanceFixture<ReconciliationRun>;
    readonly disclosureAssemblies: ReportingSnapshotConformanceFixture<DisclosureAssembly>;
    readonly disclosureAssessments: ReportingSnapshotConformanceFixture<DisclosureCoverageAssessment>;
  };
}

/** Results from all Wave E reporting snapshot repositories. */
export interface ReportingSnapshotProviderConformanceReport {
  readonly passed: boolean;
  readonly repositories: readonly ReportingRepositoryConformanceResult[];
}

/**
 * Checks exact replay, immutable historical reads, sequential version append,
 * latest-version lookup and rejection of conflicting writes for one repository.
 * Run only against a disposable provider namespace with dedicated test fixtures.
 */
export async function runImmutableReportingSnapshotConformance<
  T extends { readonly id: string; readonly version: number },
>(
  repository: VersionedReportingSnapshotRepository<T>,
  fixture: ReportingSnapshotConformanceFixture<T>,
  repositoryName = "reporting-snapshots",
): Promise<ReportingRepositoryConformanceResult> {
  const checks: ReportingProviderConformanceCheck[] = [];
  if (fixture.first.id !== fixture.second.id || fixture.first.id !== fixture.conflictingFirst.id ||
      fixture.first.version !== 1 || fixture.second.version !== 2 ||
      fixture.conflictingFirst.version !== 1) {
    return Object.freeze({
      repository: repositoryName,
      passed: false,
      checks: Object.freeze([check("fixture-shape", false, "Fixtures must share one ID and use versions 1, 2, and conflicting 1.")]),
    });
  }
  let firstStored: T;
  try {
    firstStored = await repository.create(fixture.first);
    checks.push(check("create-version-one", firstStored.version === 1, "Version one was created."));
  } catch {
    return Object.freeze({ repository: repositoryName, passed: false, checks: Object.freeze([check("create-version-one", false, "Provider rejected version one.")]) });
  }
  try {
    const replay = await repository.create(fixture.first);
    const passed = stableValue(replay) === stableValue(fixture.first);
    checks.push(check("exact-replay", passed, passed ? "Identical replay returned the original value." : "Replay changed the stored snapshot."));
  } catch {
    checks.push(check("exact-replay", false, "Provider rejected an identical replay."));
  }
  try {
    const historical = await repository.get(fixture.first.id, 1);
    const passed = historical !== undefined && stableValue(historical) === stableValue(fixture.first);
    checks.push(check("immutable-exact-read", passed, passed ? "Exact version one remained readable." : "Exact historical version did not match."));
  } catch {
    checks.push(check("immutable-exact-read", false, "Provider failed an exact historical read."));
  }
  try {
    await repository.create(fixture.second);
    const latest = await repository.getLatest(fixture.first.id);
    const historical = await repository.get(fixture.first.id, 1);
    checks.push(check(
      "sequential-version-and-latest",
      latest?.version === 2 && historical !== undefined &&
        stableValue(historical) === stableValue(firstStored),
      "Version two was appended and version one remained unchanged.",
    ));
  } catch {
    checks.push(check("sequential-version-and-latest", false, "Provider failed to append version two or preserve version one."));
  }
  try {
    await repository.create(fixture.conflictingFirst);
    checks.push(check("conflicting-write-rejected", false, "Provider accepted different content at an existing ID/version."));
  } catch {
    checks.push(check("conflicting-write-rejected", true, "Provider rejected a conflicting immutable version."));
  }
  const frozenChecks = Object.freeze(checks);
  return Object.freeze({
    repository: repositoryName,
    passed: checks.every((item) => item.passed),
    checks: frozenChecks,
  });
}

/** Runs conformance against the artifact, reconciliation and disclosure repositories. */
export async function runReportingSnapshotProviderConformance(
  input: ReportingSnapshotProviderConformanceInput,
): Promise<ReportingSnapshotProviderConformanceReport> {
  const repositories = [
    await runImmutableReportingSnapshotConformance(
      input.repositories.reportArtifacts,
      input.fixtures.reportArtifacts,
      "report-artifacts",
    ),
    await runImmutableReportingSnapshotConformance(
      input.repositories.reconciliationRuns,
      input.fixtures.reconciliationRuns,
      "reconciliation-runs",
    ),
    await runImmutableReportingSnapshotConformance(
      input.repositories.disclosureAssemblies,
      input.fixtures.disclosureAssemblies,
      "disclosure-assemblies",
    ),
    await runImmutableReportingSnapshotConformance(
      input.repositories.disclosureAssessments,
      input.fixtures.disclosureAssessments,
      "disclosure-assessments",
    ),
  ];
  return Object.freeze({
    passed: repositories.every((repository) => repository.passed),
    repositories: Object.freeze(repositories),
  });
}

/** Isolated inputs for byte-storage, access-control and retention conformance. */
export interface ReportArtifactStorageConformanceInput {
  readonly artifact: Pick<ReportArtifactInput, "id" | "version" | "scope">;
  readonly actor: AccountingActorReference;
  readonly deniedActor: AccountingActorReference;
  readonly accessPolicyReference: AccountingSourceReference;
  readonly retentionPolicyReference: AccountingSourceReference;
  readonly bytes: Uint8Array;
}

/** Result of report artifact storage-provider conformance. */
export interface ReportArtifactStorageConformanceReport {
  readonly passed: boolean;
  readonly checks: readonly ReportingProviderConformanceCheck[];
  readonly receipt?: ReportArtifactStoreReceipt;
}

/**
 * Exercises provider-declared durability/versioning/access/retention/readback
 * capabilities and verifies a real byte round trip with SHA-256. The provider
 * must use a disposable namespace and test-only policy references.
 */
export async function runReportArtifactStorageConformance(
  provider: ReportArtifactStorageProvider,
  input: ReportArtifactStorageConformanceInput,
): Promise<ReportArtifactStorageConformanceReport> {
  const checks: ReportingProviderConformanceCheck[] = [];
  const capabilities = provider.capabilities;
  const required = [
    capabilities.durable,
    capabilities.immutableVersioning,
    capabilities.accessControl,
    capabilities.retentionPolicies,
    capabilities.readback,
  ];
  checks.push(check(
    "provider-capabilities",
    required.every(Boolean),
    required.every(Boolean)
      ? "Provider declares durability, immutable versions, access control, retention and readback."
      : "One or more required capabilities are not declared.",
  ));
  const authorizationInput = {
    actor: input.actor,
    scope: input.artifact.scope,
    artifact: { id: input.artifact.id, version: input.artifact.version },
    accessPolicyReference: input.accessPolicyReference,
  };
  let writeAllowed = false;
  try {
    writeAllowed = (await provider.authorize({ ...authorizationInput, action: "write" })).allowed;
    checks.push(check("write-authorized", writeAllowed, writeAllowed ? "Provider authorized the test actor." : "Provider denied the test actor's write."));
  } catch {
    checks.push(check("write-authorized", false, "Provider authorization request failed."));
  }
  if (!writeAllowed) {
    return Object.freeze({ passed: false, checks: Object.freeze(checks) });
  }
  const content = Object.freeze({
    mediaType: "application/octet-stream",
    byteLength: input.bytes.byteLength,
    sha256: await sha256Bytes(input.bytes),
  });
  let receipt: ReportArtifactStoreReceipt;
  try {
    receipt = await provider.store({
      artifactId: input.artifact.id,
      version: input.artifact.version,
      format: "csv",
      content,
      bytes: new Uint8Array(input.bytes),
      actor: input.actor,
      scope: input.artifact.scope,
      accessPolicyReference: input.accessPolicyReference,
      retentionPolicyReference: input.retentionPolicyReference,
    });
    const retentionValid = receipt.retention.status === "registered" &&
      sameSource(receipt.retention.policyReference, input.retentionPolicyReference);
    checks.push(check("retention-registered", retentionValid, retentionValid
      ? "Provider returned a retention registration for the exact policy reference."
      : "Retention registration receipt did not match the supplied policy."));
  } catch {
    checks.push(check("write-and-retention", false, "Provider failed to store the test artifact and register retention."));
    return Object.freeze({ passed: false, checks: Object.freeze(checks) });
  }
  let readAllowed = false;
  try {
    readAllowed = (await provider.authorize({ ...authorizationInput, action: "read" })).allowed;
    checks.push(check("read-authorized", readAllowed, readAllowed ? "Provider authorized the test actor to read the object." : "Provider denied readback."));
  } catch {
    checks.push(check("read-authorized", false, "Provider read authorization failed."));
  }
  if (readAllowed) {
    try {
      const stored = await provider.retrieve({
        storageReference: receipt.storageReference,
        actor: input.actor,
        scope: input.artifact.scope,
        accessPolicyReference: input.accessPolicyReference,
      });
      const verification = await verifyReportArtifactBytes({ content }, stored);
      checks.push(check("sha256-readback", verification.valid, verification.valid
        ? "Actual readback bytes match the written byte length and SHA-256."
        : "Readback bytes do not match the original output."));
    } catch {
      checks.push(check("sha256-readback", false, "Provider could not read back the stored bytes."));
    }
  }
  if (readAllowed) {
    const changedBytes = new Uint8Array(input.bytes);
    if (changedBytes.length > 0) changedBytes[0] = changedBytes[0]! ^ 0x01;
    const changedContent = Object.freeze({
      mediaType: "application/octet-stream",
      byteLength: changedBytes.byteLength,
      sha256: await sha256Bytes(changedBytes),
    });
    try {
      await provider.store({
        artifactId: input.artifact.id,
        version: input.artifact.version,
        format: "csv",
        content: changedContent,
        bytes: changedBytes,
        actor: input.actor,
        scope: input.artifact.scope,
        accessPolicyReference: input.accessPolicyReference,
        retentionPolicyReference: input.retentionPolicyReference,
      });
      checks.push(check("immutable-object-version", false, "Provider accepted different bytes at an existing object version."));
    } catch {
      checks.push(check("immutable-object-version", true, "Provider rejected replacement bytes for the same object version."));
    }
  }
  try {
    const denied = await provider.authorize({
      ...authorizationInput,
      action: "read",
      actor: input.deniedActor,
    });
    let readDenied = !denied.allowed;
    if (readDenied) {
      try {
        await provider.retrieve({
          storageReference: receipt.storageReference,
          actor: input.deniedActor,
          scope: input.artifact.scope,
          accessPolicyReference: input.accessPolicyReference,
        });
        readDenied = false;
      } catch {
        readDenied = true;
      }
    }
    checks.push(check("unauthorized-read-denied", readDenied, readDenied
      ? "Provider denied an unauthorized actor through both policy check and direct read."
      : "Provider authorized or exposed bytes to the denied actor."));
  } catch {
    checks.push(check("unauthorized-read-denied", false, "Provider failed the denied-actor authorization/read check."));
  }
  try {
    const denied = await provider.authorize({
      ...authorizationInput,
      action: "write",
      actor: input.deniedActor,
    });
    let writeDenied = !denied.allowed;
    if (writeDenied) {
      try {
        await provider.store({
          artifactId: input.artifact.id + ":unauthorized",
          version: input.artifact.version,
          format: "csv",
          content,
          bytes: new Uint8Array(input.bytes),
          actor: input.deniedActor,
          scope: input.artifact.scope,
          accessPolicyReference: input.accessPolicyReference,
          retentionPolicyReference: input.retentionPolicyReference,
        });
        writeDenied = false;
      } catch {
        writeDenied = true;
      }
    }
    checks.push(check("unauthorized-write-denied", writeDenied, writeDenied
      ? "Provider denied an unauthorized actor through both policy check and direct write."
      : "Provider authorized or accepted a write from the denied actor."));
  } catch {
    checks.push(check("unauthorized-write-denied", false, "Provider failed the denied-actor authorization/write check."));
  }
  return Object.freeze({
    passed: checks.every((item) => item.passed),
    checks: Object.freeze(checks),
    receipt,
  });
}

function check(name: string, passed: boolean, detail: string): ReportingProviderConformanceCheck {
  return Object.freeze({ name, passed, detail });
}

function sameSource(left: AccountingSourceReference, right: AccountingSourceReference): boolean {
  return left.system === right.system && left.type === right.type &&
    left.identifier === right.identifier && left.version === right.version;
}

function stableValue(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}

function normalizeValue(value: unknown): unknown {
  if (value instanceof MajikMoney) {
    return { $type: "MajikMoney", payload: value.toJSON() };
  }
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, normalizeValue(item)]));
  }
  return value;
}

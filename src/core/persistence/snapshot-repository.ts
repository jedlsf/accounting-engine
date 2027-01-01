import { MajikMoney } from "@thezelijah/majik-money";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "./errors.js";
import type {
  ImmutableReportingSnapshot,
  ReportingPersistenceAdapter,
  ReportingSnapshotRepository,
  JurisdictionPackPersistenceAdapter,
} from "./types.js";
import type {
  AuthoritySourceRegistry,
  JurisdictionRegistrySnapshot,
  PackApplicabilityAssessment,
  PackApplicabilityRuleSet,
  PackConformanceAssessment,
  PackConformanceSuite,
} from "../domains/jurisdiction-and-packs/wave-f-types.js";
import type { AccountingPackManifest } from "../domains/jurisdiction-and-packs/types.js";
import type { ReconciliationRun } from "../domains/reconciliation/types.js";
import type { DisclosureAssembly } from "../domains/notes-and-disclosures/types.js";
import type { DisclosureCoverageAssessment } from "../domains/notes-and-disclosures/requirements.js";
import type { AuditEvidenceRegister } from "../domains/audit-support/types.js";
import type { MISReport } from "../domains/mis-reporting/types.js";
import type { ReportArtifact } from "../domains/report-artifacts/types.js";

/** Transactional primitives required by the reusable immutable snapshot repository. */
export interface PersistenceSnapshotStorageTransaction {
  /** Reads one immutable snapshot version. */
  read(collection: string, id: string, version: number): Promise<unknown | undefined>;
  /** Reads the current highest version for one identity. */
  readLatest(collection: string, id: string): Promise<unknown | undefined>;
  /** Inserts a new snapshot. The storage transaction must reject duplicate keys. */
  insert(collection: string, id: string, version: number, snapshot: unknown): Promise<void>;
}

/**
 * Provider storage primitive for BaseSnapshotRepository.
 * Implementations must provide atomic isolation across concurrent adapter instances.
 * A process-local lock is not sufficient evidence for a distributed deployment.
 */
export interface PersistenceSnapshotStorageDriver {
  /** Executes all operations against one atomic provider transaction. */
  transaction<T>(operation: (transaction: PersistenceSnapshotStorageTransaction) => Promise<T>): Promise<T>;
}

/**
 * Shared immutable repository for Wave E/F evidence snapshots.
 * Centralizes identity/version validation, sequential append, replay/conflict
 * semantics, MajikMoney cloning, and detached immutable results.
 */
export class BaseSnapshotRepository<T extends ImmutableReportingSnapshot> implements ReportingSnapshotRepository<T> {
  public constructor(
    private readonly driver: PersistenceSnapshotStorageDriver,
    private readonly collection: string,
  ) {
    if (typeof collection !== "string" || collection.trim().length === 0 || collection.length > 256) {
      throw new TypeError("A snapshot collection name must contain between 1 and 256 characters.");
    }
  }

  /** Creates the next sequential version or returns an identical prior version on exact replay. */
  public async create(snapshot: T): Promise<T> {
    const candidate = cloneSnapshot(snapshot);
    assertSnapshotIdentity(candidate, "snapshot");
    return this.driver.transaction(async (transaction) => {
      const existing = await transaction.read(this.collection, candidate.id, candidate.version);
      if (existing !== undefined) {
        const existingSnapshot = readSnapshot<T>(existing, "snapshot");
        if (existingSnapshot.id !== candidate.id || existingSnapshot.version !== candidate.version) {
          throw new AccountingPersistenceConflictError(
            "Snapshot storage returned a record with a mismatched key identity.",
            { collection: this.collection, requestedId: candidate.id, requestedVersion: candidate.version },
          );
        }
        if (stableSnapshot(existingSnapshot) !== stableSnapshot(candidate)) {
          throw new AccountingPersistenceConflictError(
            "A different immutable snapshot already exists at this identity and version.",
            { collection: this.collection, snapshotId: candidate.id, version: candidate.version },
          );
        }
        return cloneSnapshot(existingSnapshot);
      }

      const latestValue = await transaction.readLatest(this.collection, candidate.id);
      const latestSnapshot = latestValue === undefined
        ? undefined
        : readSnapshot<ImmutableReportingSnapshot>(latestValue, "latestSnapshot");
      if (latestSnapshot !== undefined && latestSnapshot.id !== candidate.id) {
        throw new AccountingPersistenceConflictError(
          "Snapshot storage returned the latest record for a different identity.",
          { collection: this.collection, requestedId: candidate.id, actualId: latestSnapshot.id },
        );
      }
      const latestVersion = latestSnapshot?.version ?? 0;
      if (candidate.version !== latestVersion + 1) {
        throw new AccountingPersistenceConflictError(
          "Immutable snapshot versions must be appended sequentially.",
          {
            collection: this.collection,
            snapshotId: candidate.id,
            expectedVersion: latestVersion + 1,
            requestedVersion: candidate.version,
          },
        );
      }
      await transaction.insert(this.collection, candidate.id, candidate.version, candidate);
      return cloneSnapshot(candidate);
    });
  }

  /** Reads one exact immutable version. */
  public async get(id: string, version: number): Promise<T | undefined> {
    assertSnapshotQuery(id, version);
    return this.driver.transaction(async (transaction) => {
      const value = await transaction.read(this.collection, id, version);
      if (value === undefined) return undefined;
      const snapshot = readSnapshot<T>(value, "snapshot");
      if (snapshot.id !== id || snapshot.version !== version) {
        throw new AccountingPersistenceConflictError(
          "Snapshot storage returned a record with a mismatched key identity.",
          { collection: this.collection, requestedId: id, requestedVersion: version },
        );
      }
      return cloneSnapshot(snapshot);
    });
  }

  /** Reads the latest immutable version for an identity. */
  public async getLatest(id: string): Promise<T | undefined> {
    if (typeof id !== "string" || id.length === 0 || id.length > 256) {
      throw new AccountingPersistenceValidationError([{
        code: "invalid-value",
        path: "id",
        message: "Snapshot identity must be a non-empty string of at most 256 characters.",
      }]);
    }
    return this.driver.transaction(async (transaction) => {
      const value = await transaction.readLatest(this.collection, id);
      if (value === undefined) return undefined;
      const snapshot = readSnapshot<T>(value, "snapshot");
      if (snapshot.id !== id) {
        throw new AccountingPersistenceConflictError(
          "Snapshot storage returned the latest record for a different identity.",
          { collection: this.collection, requestedId: id, actualId: snapshot.id },
        );
      }
      return cloneSnapshot(snapshot);
    });
  }
}

/**
 * In-memory transactional storage driver for BaseSnapshotRepository.
 * Writes are serialized and staged; failed operations leave stored state unchanged.
 * This is in-process test/development storage, not durable or multi-process storage.
 */
export class InMemoryPersistenceSnapshotStorageDriver implements PersistenceSnapshotStorageDriver {
  private records = new Map<string, Map<string, Map<number, unknown>>>();
  private transactionQueue: Promise<void> = Promise.resolve();

  /** Runs a serialized transaction against a staged collection snapshot. */
  public async transaction<T>(
    operation: (transaction: PersistenceSnapshotStorageTransaction) => Promise<T>,
  ): Promise<T> {
    let release: (() => void) | undefined;
    const previous = this.transactionQueue;
    this.transactionQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const staged = cloneRecordState(this.records);
    const transaction: PersistenceSnapshotStorageTransaction = {
      async read(collection, id, version) {
        return staged.get(collection)?.get(id)?.get(version);
      },
      async readLatest(collection, id) {
        const versions = staged.get(collection)?.get(id);
        if (versions === undefined || versions.size === 0) return undefined;
        let latestVersion = 0;
        for (const version of versions.keys()) latestVersion = Math.max(latestVersion, version);
        return versions.get(latestVersion);
      },
      async insert(collection, id, version, snapshot) {
        const byId = staged.get(collection) ?? new Map<string, Map<number, unknown>>();
        const versions = byId.get(id) ?? new Map<number, unknown>();
        if (versions.has(version)) {
          throw new AccountingPersistenceConflictError(
            "A snapshot storage key already exists.",
            { collection, snapshotId: id, version },
          );
        }
        versions.set(version, snapshot);
        byId.set(id, versions);
        staged.set(collection, byId);
      },
    };
    try {
      const result = await operation(transaction);
      this.records = staged;
      return result;
    } finally {
      release?.();
    }
  }
}

/** Creates Wave E reporting repositories on a shared provider snapshot driver. */
export function createBaseReportingPersistenceAdapter(
  driver: PersistenceSnapshotStorageDriver,
): ReportingPersistenceAdapter {
  return Object.freeze({
    reconciliationRuns: new BaseSnapshotRepository<ReconciliationRun>(driver, "reporting.reconciliation-runs"),
    disclosureAssemblies: new BaseSnapshotRepository<DisclosureAssembly>(driver, "reporting.disclosure-assemblies"),
    disclosureAssessments: new BaseSnapshotRepository<DisclosureCoverageAssessment>(driver, "reporting.disclosure-assessments"),
    auditEvidenceRegisters: new BaseSnapshotRepository<AuditEvidenceRegister>(driver, "reporting.audit-evidence-registers"),
    misReports: new BaseSnapshotRepository<MISReport>(driver, "reporting.mis-reports"),
    reportArtifacts: new BaseSnapshotRepository<ReportArtifact>(driver, "reporting.report-artifacts"),
  });
}

/** Creates Wave F jurisdiction and pack repositories on a shared provider snapshot driver. */
export function createBaseJurisdictionPackPersistenceAdapter(
  driver: PersistenceSnapshotStorageDriver,
): JurisdictionPackPersistenceAdapter {
  return Object.freeze({
    jurisdictionRegistries: new BaseSnapshotRepository<JurisdictionRegistrySnapshot>(driver, "jurisdiction.registry"),
    accountingPackManifests: new BaseSnapshotRepository<AccountingPackManifest>(driver, "jurisdiction.pack-manifests"),
    authoritySourceRegistries: new BaseSnapshotRepository<AuthoritySourceRegistry>(driver, "jurisdiction.authority-sources"),
    applicabilityRuleSets: new BaseSnapshotRepository<PackApplicabilityRuleSet>(driver, "jurisdiction.applicability-rules"),
    applicabilityAssessments: new BaseSnapshotRepository<PackApplicabilityAssessment>(driver, "jurisdiction.applicability-assessments"),
    conformanceSuites: new BaseSnapshotRepository<PackConformanceSuite>(driver, "jurisdiction.conformance-suites"),
    conformanceAssessments: new BaseSnapshotRepository<PackConformanceAssessment>(driver, "jurisdiction.conformance-assessments"),
  });
}

function assertSnapshotIdentity(snapshot: unknown, path: string): asserts snapshot is ImmutableReportingSnapshot {
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path,
      message: "An immutable snapshot must be an object.",
    }]);
  }
  const candidate = snapshot as Record<string, unknown>;
  if (typeof candidate.id !== "string" || candidate.id.length === 0 || candidate.id.length > 256 ||
      typeof candidate.version !== "number" || !Number.isSafeInteger(candidate.version) || candidate.version < 1) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path,
      message: "An immutable snapshot requires a bounded identity and positive safe-integer version.",
    }]);
  }
}

function readSnapshot<T extends ImmutableReportingSnapshot>(value: unknown, path: string): T {
  assertSnapshotIdentity(value, path);
  return value as T;
}

function assertSnapshotQuery(id: string, version: number): void {
  if (typeof id !== "string" || id.length === 0 || id.length > 256 ||
      !Number.isSafeInteger(version) || version < 1) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path: "snapshotQuery",
      message: "Snapshot queries require a bounded identity and positive safe-integer version.",
    }]);
  }
}

function cloneRecordState(
  source: Map<string, Map<string, Map<number, unknown>>>,
): Map<string, Map<string, Map<number, unknown>>> {
  const clone = new Map<string, Map<string, Map<number, unknown>>>();
  for (const [collection, records] of source) {
    const recordsClone = new Map<string, Map<number, unknown>>();
    for (const [id, versions] of records) recordsClone.set(id, new Map(versions));
    clone.set(collection, recordsClone);
  }
  return clone;
}

function cloneSnapshot<T>(value: T): T {
  return freezeSnapshotValue(cloneSnapshotValue(value, new WeakSet<object>())) as T;
}

function cloneSnapshotValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value instanceof MajikMoney) {
    const clone = MajikMoney.fromMinor(value.toMinorString(), value.currency.code);
    Object.freeze(clone);
    return clone;
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw unsupportedSnapshotValue("Cyclic snapshot values are not supported.");
    seen.add(value);
    const cloned = value.map((item: unknown) => cloneSnapshotValue(item, seen));
    seen.delete(value);
    return cloned;
  }
  if (value !== null && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw unsupportedSnapshotValue("Snapshots may contain only plain records, arrays, primitives, and MajikMoney values.");
    }
    if (seen.has(value)) throw unsupportedSnapshotValue("Cyclic snapshot values are not supported.");
    seen.add(value);
    const clone: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      clone[key] = cloneSnapshotValue(item, seen);
    }
    seen.delete(value);
    return clone;
  }
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") {
    throw unsupportedSnapshotValue("Snapshots cannot contain functions, symbols, or bigint values.");
  }
  return value;
}

function unsupportedSnapshotValue(message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{
    code: "unsupported-value",
    path: "snapshot",
    message,
  }]);
}

function freezeSnapshotValue<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) freezeSnapshotValue(item);
    Object.freeze(value);
  }
  return value;
}

function stableSnapshot(value: unknown): string {
  return JSON.stringify(toStableValue(value)) ?? "null";
}

function toStableValue(value: unknown): unknown {
  if (value instanceof MajikMoney) {
    return { $type: "MajikMoney", currencyCode: value.currency.code, minorUnits: value.toMinorString() };
  }
  if (Array.isArray(value)) return value.map(toStableValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, toStableValue(item)]));
  }
  return value;
}

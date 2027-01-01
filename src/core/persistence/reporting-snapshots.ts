import { MajikMoney } from "@thezelijah/majik-money";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "./errors.js";
import type {
  ImmutableReportingSnapshot,
  ReportingPersistenceAdapter,
  ReportingSnapshotRepository,
} from "./types.js";
import type { ReconciliationRun } from "../domains/reconciliation/types.js";
import type { DisclosureAssembly } from "../domains/notes-and-disclosures/types.js";
import type { DisclosureCoverageAssessment } from "../domains/notes-and-disclosures/requirements.js";
import type { AuditEvidenceRegister } from "../domains/audit-support/types.js";
import type { MISReport } from "../domains/mis-reporting/types.js";
import type { ReportArtifact } from "../domains/report-artifacts/types.js";

/**
 * Creates isolated, process-local repositories for immutable Wave E snapshots.
 *
 * This is an in-memory convenience implementation, not durable storage. A database
 * provider must implement the same repository contract and prove its own transaction,
 * isolation, recovery, and concurrency guarantees.
 */
export function createInMemoryReportingPersistenceAdapter(): ReportingPersistenceAdapter {
  return Object.freeze({
    reconciliationRuns: createInMemoryReportingSnapshotRepository<ReconciliationRun>(),
    disclosureAssemblies: createInMemoryReportingSnapshotRepository<DisclosureAssembly>(),
    disclosureAssessments: createInMemoryReportingSnapshotRepository<DisclosureCoverageAssessment>(),
    auditEvidenceRegisters: createInMemoryReportingSnapshotRepository<AuditEvidenceRegister>(),
    misReports: createInMemoryReportingSnapshotRepository<MISReport>(),
    reportArtifacts: createInMemoryReportingSnapshotRepository<ReportArtifact>(),
  });
}

/** Creates one isolated in-memory append-only repository with exact replay and sequential-version semantics. */
export function createInMemoryReportingSnapshotRepository<T extends ImmutableReportingSnapshot>(): ReportingSnapshotRepository<T> {
  const snapshots = new Map<string, Map<number, T>>();
  return Object.freeze({
    async create(snapshot: T): Promise<T> {
      if (snapshot === undefined || snapshot === null || typeof snapshot !== "object" ||
          typeof snapshot.id !== "string" || snapshot.id.length === 0 ||
          !Number.isSafeInteger(snapshot.version) || snapshot.version < 1) {
        throw new AccountingPersistenceValidationError([{
          code: "invalid-value",
          path: "snapshot",
          message: "An immutable reporting snapshot requires a non-empty ID and positive safe version.",
        }]);
      }
      const versions = snapshots.get(snapshot.id) ?? new Map<number, T>();
      const existing = versions.get(snapshot.version);
      if (existing !== undefined) {
        if (stableSnapshot(existing) !== stableSnapshot(snapshot)) {
          throw new AccountingPersistenceConflictError("A different reporting snapshot already exists at this ID and version.", {
            snapshotId: snapshot.id,
            version: snapshot.version,
          });
        }
        return cloneSnapshot(existing);
      }
      if (snapshot.version > 1 && !versions.has(snapshot.version - 1)) {
        throw new AccountingPersistenceConflictError("Reporting snapshot versions must be appended sequentially.", {
          snapshotId: snapshot.id,
          expectedPreviousVersion: snapshot.version - 1,
          requestedVersion: snapshot.version,
        });
      }
      const stored = cloneSnapshot(snapshot);
      versions.set(snapshot.version, stored);
      snapshots.set(snapshot.id, versions);
      return cloneSnapshot(stored);
    },
    async get(id: string, version: number): Promise<T | undefined> {
      const value = snapshots.get(id)?.get(version);
      return value === undefined ? undefined : cloneSnapshot(value);
    },
    async getLatest(id: string): Promise<T | undefined> {
      const versions = snapshots.get(id);
      if (versions === undefined || versions.size === 0) return undefined;
      let latestVersion = 0;
      for (const version of versions.keys()) latestVersion = Math.max(latestVersion, version);
      const value = versions.get(latestVersion);
      return value === undefined ? undefined : cloneSnapshot(value);
    },
  });
}

function cloneSnapshot<T>(value: T): T {
  return freezeSnapshotValue(cloneSnapshotValue(value));
}

function cloneSnapshotValue<T>(value: T): T {
  if (value instanceof MajikMoney) {
    const cloned = MajikMoney.fromMinor(value.toMinorString(), value.currency.code);
    Object.freeze(cloned);
    return cloned as T;
  }
  if (Array.isArray(value)) return value.map((item: unknown) => cloneSnapshotValue(item)) as T;
  if (value !== null && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new AccountingPersistenceValidationError([{
        code: "unsupported-value",
        path: "snapshot",
        message: "Reporting snapshots may contain only plain records, arrays, primitives, and MajikMoney values.",
      }]);
    }
    const clone: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      clone[key] = cloneSnapshotValue(item);
    }
    return clone as T;
  }
  return value;
}

function freezeSnapshotValue<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) freezeSnapshotValue(item);
    Object.freeze(value);
  }
  return value;
}

function stableSnapshot(value: unknown): string {
  return JSON.stringify(toStableValue(value));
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

import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import {
  runImmutableReportingSnapshotConformance,
  runReportArtifactStorageConformance,
} from "../../src/core/domains/reporting-adapters/index.js";
import type { ReportArtifactStorageProvider } from "../../src/core/domains/reporting-adapters/index.js";

describe("Wave M reporting provider conformance", () => {
  it("checks immutable exact replay, historical reads, sequential append and conflicts", async () => {
    interface Snapshot {
      readonly id: string;
      readonly version: number;
      readonly value: string;
    }
    const records = new Map<string, Map<number, Snapshot>>();
    const repository = {
      async create(snapshot: Snapshot): Promise<Snapshot> {
        const versions = records.get(snapshot.id) ?? new Map<number, Snapshot>();
        const previous = versions.get(snapshot.version);
        if (previous !== undefined) {
          if (JSON.stringify(previous) !== JSON.stringify(snapshot)) throw new Error("conflict");
          return Object.freeze({ ...previous });
        }
        if (snapshot.version > 1 && !versions.has(snapshot.version - 1)) throw new Error("sequence");
        const stored = Object.freeze({ ...snapshot });
        versions.set(snapshot.version, stored);
        records.set(snapshot.id, versions);
        return Object.freeze({ ...stored });
      },
      async get(id: string, version: number): Promise<Snapshot | undefined> {
        const value = records.get(id)?.get(version);
        return value === undefined ? undefined : Object.freeze({ ...value });
      },
      async getLatest(id: string): Promise<Snapshot | undefined> {
        const versions = records.get(id);
        if (versions === undefined || versions.size === 0) return undefined;
        const latest = Math.max(...versions.keys());
        const value = versions.get(latest);
        return value === undefined ? undefined : Object.freeze({ ...value });
      },
    };
    const result = await runImmutableReportingSnapshotConformance(repository, {
      first: { id: "snapshot:conformance", version: 1, value: "one" },
      second: { id: "snapshot:conformance", version: 2, value: "two" },
      conflictingFirst: { id: "snapshot:conformance", version: 1, value: "different" },
    });
    expect(result.passed).toBe(true);
    expect(result.checks.every((check) => check.passed)).toBe(true);
    expect((await repository.get("snapshot:conformance", 1))?.value).toBe("one");
  });

  it("exercises actual-byte storage readback, retention and denied-actor controls", async () => {
    const objects = new Map<string, Uint8Array>();
    const provider: ReportArtifactStorageProvider = {
      descriptor: { id: "conformance-storage", provider: "test-memory", version: "1", namespace: "isolated" },
      capabilities: {
        durable: true,
        immutableVersioning: true,
        accessControl: true,
        retentionPolicies: true,
        readback: true,
      },
      async authorize(request) {
        return { allowed: request.actor.id === "allowed-actor" };
      },
      async store(request) {
        if (request.actor.id !== "allowed-actor") throw new Error("Write denied.");
        const identifier = request.artifactId + ":" + request.version;
        if (objects.has(identifier)) throw new Error("Immutable version already exists.");
        objects.set(identifier, new Uint8Array(request.bytes));
        return {
          storageReference: {
            system: "conformance-storage",
            type: "object",
            identifier,
            version: "v1",
          },
          retention: {
            status: "registered",
            policyReference: request.retentionPolicyReference,
            registrationReference: {
              system: "conformance-storage",
              type: "retention-registration",
              identifier: identifier + ":retention",
              version: "v1",
            },
          },
        };
      },
      async retrieve(request) {
        if (request.actor.id !== "allowed-actor") throw new Error("Read denied.");
        const bytes = objects.get(request.storageReference.identifier);
        if (bytes === undefined) throw new Error("missing");
        return new Uint8Array(bytes);
      },
    };
    const result = await runReportArtifactStorageConformance(provider, {
      artifact: {
        id: createAccountingIdentifier("report-artifact", "artifact:conformance"),
        version: 1,
        scope: {
          entityId: createAccountingIdentifier("entity", "entity:conformance"),
          bookId: createAccountingIdentifier("book", "book:conformance"),
          accountingBasisId: createAccountingIdentifier("basis", "basis:conformance"),
          accountingPeriodId: createAccountingIdentifier("period", "period:conformance"),
          periodStartDateInclusive: parseAccountingDate("2026-01-01"),
          periodEndDateExclusive: parseAccountingDate("2027-01-01"),
          asOfDate: parseAccountingDate("2026-12-31"),
        },
      },
      actor: { id: "allowed-actor", kind: "service" },
      deniedActor: { id: "denied-actor", kind: "service" },
      accessPolicyReference: {
        system: "test-policy",
        type: "access-policy",
        identifier: "test-access",
        version: "1",
      },
      retentionPolicyReference: {
        system: "test-policy",
        type: "retention-policy",
        identifier: "test-retention",
        version: "1",
      },
      bytes: new TextEncoder().encode("report-output"),
    });
    expect(result.passed).toBe(true);
    expect(result.checks.map((check) => check.name)).toContain("sha256-readback");
    expect(result.checks.map((check) => check.name)).toContain("unauthorized-read-denied");
    expect(result.checks.map((check) => check.name)).toContain("unauthorized-write-denied");
    expect(result.checks.map((check) => check.name)).toContain("immutable-object-version");
  });
});

import { describe, expect, it } from "vitest";
import { AccountingPersistenceConflictError } from "../../src/core/persistence/errors.js";
import { createInMemoryReportingPersistenceAdapter } from "../../src/core/persistence/reporting-snapshots.js";
import { createReportArtifact } from "../../src/core/domains/report-artifacts/index.js";
import { reportArtifactInput } from "./report-artifact-fixtures.js";

describe("Wave E reporting snapshot repositories", () => {
  it("stores immutable, sequential versions and returns identical snapshots on exact replay", async () => {
    const adapter = createInMemoryReportingPersistenceAdapter();
    const first = createReportArtifact(reportArtifactInput());
    const replay = await adapter.reportArtifacts.create(first);
    expect(replay).toEqual(first);
    expect(replay).not.toBe(first);
    expect(Object.isFrozen(replay)).toBe(true);

    await adapter.reportArtifacts.create(first);
    const second = createReportArtifact(reportArtifactInput(2));
    await adapter.reportArtifacts.create(second);

    expect((await adapter.reportArtifacts.get(first.id, 1))?.version).toBe(1);
    expect((await adapter.reportArtifacts.getLatest(first.id))?.version).toBe(2);
  });

  it("rejects a conflicting snapshot at an existing version", async () => {
    const adapter = createInMemoryReportingPersistenceAdapter();
    const first = createReportArtifact(reportArtifactInput());
    await adapter.reportArtifacts.create(first);

    const conflict = createReportArtifact({
      ...reportArtifactInput(),
      content: { ...first.content, sha256: "b".repeat(64) },
    });
    await expect(adapter.reportArtifacts.create(conflict))
      .rejects.toBeInstanceOf(AccountingPersistenceConflictError);
  });

  it("isolates repositories between store instances", async () => {
    const firstAdapter = createInMemoryReportingPersistenceAdapter();
    const secondAdapter = createInMemoryReportingPersistenceAdapter();
    const artifact = createReportArtifact(reportArtifactInput());
    await firstAdapter.reportArtifacts.create(artifact);

    expect(await secondAdapter.reportArtifacts.get(artifact.id, 1)).toBeUndefined();
  });

  it("exposes process-local Wave E repositories from each Accounting Store", async () => {
    const { createAccountingStore } = await import("../../src/index.js");
    const firstStore = createAccountingStore();
    const secondStore = createAccountingStore();
    const artifact = createReportArtifact(reportArtifactInput());
    await firstStore.reporting.reportArtifacts.create(artifact);

    expect(await firstStore.reporting.reportArtifacts.getLatest(artifact.id)).toEqual(artifact);
    expect(await secondStore.reporting.reportArtifacts.get(artifact.id, 1)).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import {
  AccountingPersistenceCapabilityError,
  AccountingPersistenceConflictError,
  BaseAdapter,
  BaseSnapshotRepository,
  InMemoryAdapter,
  InMemoryPersistenceSnapshotStorageDriver,
  createAccountingStore,
  createInMemoryAccountingPersistenceAdapter,
} from "../../src/index.js";
import type {
  AccountingPeriodRepository,
  GeneralLedgerRepository,
  ImmutableReportingSnapshot,
  JournalRepository,
  PersistenceAdapterCapabilities,
  PersistenceAdapterLifecycle,
} from "../../src/index.js";

interface ExampleSnapshot extends ImmutableReportingSnapshot {
  readonly payload: string;
}

class ConfigurableTestAdapter extends BaseAdapter<{ readonly connectionName: string }> {
  public readonly journals: JournalRepository;
  public readonly generalLedger: GeneralLedgerRepository;
  public readonly periods: AccountingPeriodRepository;

  public constructor(
    lifecycle: PersistenceAdapterLifecycle = {},
    capabilities: Partial<PersistenceAdapterCapabilities> = {},
  ) {
    const repositories = createInMemoryAccountingPersistenceAdapter();
    super({
      descriptor: { id: "test-adapter", provider: "custom", version: "1", namespace: "tenant-a" },
      configuration: { connectionName: "integration-test" },
      capabilities: {
        durable: false,
        atomicTransactions: true,
        crossProcessConcurrency: false,
        ...capabilities,
      },
      lifecycle,
      snapshotStorageDriver: new InMemoryPersistenceSnapshotStorageDriver(),
    });
    this.journals = repositories.journals;
    this.generalLedger = repositories.generalLedger;
    this.periods = repositories.periods;
  }

  public getConnectionName(): string {
    return this.configuration.connectionName;
  }
}

describe("extensible persistence adapter framework", () => {
  it("exposes safe descriptor and provider configuration to subclasses", () => {
    const adapter = new ConfigurableTestAdapter();
    expect(adapter.descriptor).toEqual({
      id: "test-adapter",
      provider: "custom",
      version: "1",
      namespace: "tenant-a",
    });
    expect(adapter.getConnectionName()).toBe("integration-test");
    expect(adapter.capabilities.durable).toBe(false);
    expect(adapter.capabilities.crossProcessConcurrency).toBe(false);
    expect(adapter.reporting).toBeDefined();
    expect(adapter.jurisdictionPacks).toBeDefined();
  });

  it("initializes once for concurrent callers and closes idempotently", async () => {
    let initialized = 0;
    let closed = 0;
    const adapter = new ConfigurableTestAdapter({
      initialize: async () => { initialized += 1; },
      close: async () => { closed += 1; },
    });
    await Promise.all([adapter.initialize(), adapter.initialize(), adapter.initialize()]);
    await adapter.close();
    await adapter.close();
    expect(initialized).toBe(1);
    expect(closed).toBe(1);
    await expect(adapter.initialize()).rejects.toThrow(/closed/);
    expect((await adapter.healthCheck()).status).toBe("unavailable");
  });

  it("delegates health and migration operations to provider hooks", async () => {
    const adapter = new ConfigurableTestAdapter({
      healthCheck: async () => ({ status: "healthy", checkedAt: "2026-12-31T00:00:00.000Z" }),
      migrate: async () => ({
        previousVersion: 1,
        currentVersion: 2,
        appliedMigrations: ["0002-add-snapshot-index"],
      }),
    }, { schemaMigrations: true });
    expect((await adapter.healthCheck()).status).toBe("healthy");
    await expect(adapter.migrate()).resolves.toMatchObject({
      previousVersion: 1,
      currentVersion: 2,
    });
  });

  it("rejects capability declarations without matching lifecycle hooks", () => {
    const repositories = createInMemoryAccountingPersistenceAdapter();
    class InvalidMigrationAdapter extends BaseAdapter {
      public readonly journals = repositories.journals;
      public readonly generalLedger = repositories.generalLedger;
      public readonly periods = repositories.periods;
      public constructor() {
        super({ capabilities: { schemaMigrations: true } });
      }
    }
    expect(() => new InvalidMigrationAdapter()).toThrow(/schemaMigrations/);
  });

  it("reports unsupported optional operations with a typed capability error", async () => {
    const adapter = new ConfigurableTestAdapter();
    const backup = {
      format: "majikah-accounting-backup" as const,
      formatVersion: 1 as const,
      sourceProvider: "provider",
      sourceAdapterId: "adapter",
      namespace: "default",
      schemaVersion: 1,
      createdAt: "2026-12-31T00:00:00.000Z",
      sha256: "a".repeat(64),
      payload: {},
    };
    await expect(adapter.createBackup()).rejects.toBeInstanceOf(AccountingPersistenceCapabilityError);
    await expect(adapter.restoreBackup(backup)).rejects.toBeInstanceOf(AccountingPersistenceCapabilityError);
  });

  it("provides shared immutable snapshot semantics over a provider transaction driver", async () => {
    const repository = new BaseSnapshotRepository<ExampleSnapshot>(
      new InMemoryPersistenceSnapshotStorageDriver(),
      "test.snapshots",
    );
    const first: ExampleSnapshot = { id: "snapshot:one", version: 1, payload: "one" };
    const replay: ExampleSnapshot = { payload: "one", version: 1, id: "snapshot:one" };
    const conflict: ExampleSnapshot = { id: "snapshot:one", version: 1, payload: "different" };
    const second: ExampleSnapshot = { id: "snapshot:one", version: 2, payload: "two" };

    expect(await repository.create(first)).toMatchObject(first);
    expect(await repository.create(replay)).toMatchObject(first);
    await expect(repository.create(conflict)).rejects.toBeInstanceOf(AccountingPersistenceConflictError);
    await expect(repository.create({ ...second, version: 3 })).rejects.toMatchObject({
      code: "PERSISTENCE_CONFLICT",
    });
    expect(await repository.create(second)).toMatchObject(second);
    expect(await repository.getLatest("snapshot:one")).toMatchObject(second);
  });

  it("serializes concurrent identical snapshot writes into safe replay", async () => {
    const repository = new BaseSnapshotRepository<ExampleSnapshot>(
      new InMemoryPersistenceSnapshotStorageDriver(),
      "test.concurrent",
    );
    const snapshot: ExampleSnapshot = { id: "snapshot:concurrent", version: 1, payload: "same" };
    const results = await Promise.all([repository.create(snapshot), repository.create(snapshot)]);
    expect(results).toHaveLength(2);
    expect(results.every((item) => item.payload === "same")).toBe(true);
    expect(await repository.getLatest(snapshot.id)).toMatchObject(snapshot);
  });

  it("uses the BaseAdapter-derived in-memory provider as the store default", () => {
    const first = createAccountingStore();
    const second = createAccountingStore();
    expect(first.adapter).toBeInstanceOf(InMemoryAdapter);
    expect(first.adapter).toBeInstanceOf(BaseAdapter);
    expect(first.adapter).not.toBe(second.adapter);
    expect(first.adapter.capabilities?.durable).toBe(false);
    expect(first.adapter.descriptor?.provider).toBe("memory");
    expect(first.adapter.reporting).toBeDefined();
    expect(first.adapter.jurisdictionPacks).toBeDefined();
    expect(first.jurisdictionPacks).toBe(first.adapter.jurisdictionPacks);
  });
});

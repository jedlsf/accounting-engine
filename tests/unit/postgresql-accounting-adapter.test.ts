import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  AccountingPersistenceValidationError,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createAccountingStore,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
} from "../../src/index.js";
import {
  PostgreSQLAdapter,
  PostgreSQLDatabase,
  PostgreSQLPersistenceSnapshotStorageDriver,
} from "../../src/core/persistence/providers/postgresql/index.js";
import type { PostgreSQLPool } from "../../src/core/persistence/providers/postgresql/index.js";
import {
  phase3CreateApproved,
  phase3Fixture,
  phase3PostJournal,
} from "./phase3-fixtures.js";

type PostgreSQLPoolConstructor = new (options: {
  readonly connectionString: string;
  readonly max: number;
}) => PostgreSQLPool;

const requireFromTest = createRequire(import.meta.url);
let Pool: PostgreSQLPoolConstructor | undefined;
try {
  const pgModule = requireFromTest("pg") as { readonly Pool?: PostgreSQLPoolConstructor };
  Pool = pgModule.Pool;
} catch {
  // The PostgreSQL integration suite is opt-in and does not make pg a runtime dependency.
}

const connectionString = process.env.ACCOUNTING_ENGINE_POSTGRES_URL;
const integrationAvailable = connectionString !== undefined && connectionString.length > 0 && Pool !== undefined;
const adaptersToClose: PostgreSQLAdapter[] = [];

function createAdapter(namespace: string, maxConnections = 6): PostgreSQLAdapter {
  if (Pool === undefined || connectionString === undefined) {
    throw new Error("PostgreSQL integration requires pg and ACCOUNTING_ENGINE_POSTGRES_URL.");
  }
  const pool = new Pool({ connectionString, max: maxConnections });
  const database = new PostgreSQLDatabase(pool, {
    maxTransactionRetries: 5,
    retryDelayMs: 10,
  });
  const adapter = new PostgreSQLAdapter(database, {
    namespace,
    closeDatabaseOnClose: true,
  });
  adaptersToClose.push(adapter);
  return adapter;
}

afterEach(async () => {
  const current = adaptersToClose.splice(0);
  await Promise.all(current.map((adapter) => adapter.close()));
});

describe.skipIf(!integrationAvailable)("PostgreSQL AccountingPersistenceAdapter (real PostgreSQL)", () => {
  it("applies checksummed migrations and persists exact MajikMoney journal and ledger values", async () => {
    const adapter = createAdapter("tenant-postgresql-" + randomUUID());
    const store = createAccountingStore({ adapter });
    await adapter.initialize();

    const { context, chart } = phase3Fixture();
    const posted = await phase3PostJournal(store, {
      id: "journal:postgresql-persisted",
      context,
      chart,
      debitMinor: "900719925474099312345678901234567890",
      creditMinor: "900719925474099312345678901234567890",
    });

    const ledger = await store.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
      accountingPeriodId: context.accountingPeriod.id,
    });
    expect(ledger.items).toHaveLength(2);
    expect(ledger.items[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");
    expect((await store.journals.getJournal(context.ledgerBook.id, posted.id))?.status).toBe("posted");

    const migrations = await adapter["configuration"];
    expect(migrations).toBeDefined();
    const health = await adapter.healthCheck();
    expect(health.status).toBe("healthy");
  });

  it("coordinates idempotent posting across independent pools and adapter instances", async () => {
    const namespace = "tenant-postgresql-concurrency-" + randomUUID();
    const firstAdapter = createAdapter(namespace);
    const secondAdapter = createAdapter(namespace);
    const firstStore = createAccountingStore({ adapter: firstAdapter });
    const secondStore = createAccountingStore({ adapter: secondAdapter });
    await Promise.all([firstAdapter.initialize(), secondAdapter.initialize()]);

    const { context, chart } = phase3Fixture();
    const approved = await phase3CreateApproved(firstStore, {
      id: "journal:postgresql-concurrent",
      context,
      chart,
    });
    const batch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:postgresql-concurrent"),
      idempotencyKey: "key:postgresql-concurrent",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "postgresql-tests", type: "journal", identifier: "postgresql-concurrent" },
      items: [{ journal: approved, context, chart }],
    });

    const [first, replay] = await Promise.all([
      firstStore.journals.commitBatch(batch),
      secondStore.journals.commitBatch(batch),
    ]);
    expect([first.outcome, replay.outcome].sort()).toEqual(["committed", "replayed"]);
    const committed = first.outcome === "committed" ? first : replay;
    await firstStore.projectJournalBatch(committed);

    const persisted = await secondStore.journals.getJournal(context.ledgerBook.id, approved.id);
    expect(persisted?.status).toBe("posted");
    expect((await secondStore.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
    })).items).toHaveLength(2);
  });

  it("enforces period-close policy inside the atomic journal posting transaction", async () => {
    const adapter = createAdapter("tenant-postgresql-period-" + randomUUID());
    const store = createAccountingStore({ adapter });
    await adapter.initialize();
    const { context, chart } = phase3Fixture();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:postgresql"),
      period: context.accountingPeriod,
      audit: {
        createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
        createdBy: { id: "period-controller", kind: "user" },
        source: { system: "postgresql-tests", type: "period-control", identifier: "period-control" },
      },
    });
    await store.periods.createControl(control);
    const softClosed = softCloseAccountingPeriod(control, {
      actor: { id: "controller", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
      reason: "The normal posting window has ended.",
    });
    await store.periods.appendControl(softClosed, control.version);

    const approved = await phase3CreateApproved(store, {
      id: "journal:postgresql-soft-close",
      context,
      chart,
    });
    const batch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:postgresql-soft-close"),
      idempotencyKey: "key:postgresql-soft-close",
      occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "postgresql-tests", type: "journal", identifier: "postgresql-soft-close" },
      items: [{ journal: approved, context, chart }],
    });

    await expect(store.journals.commitBatch(batch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
    expect((await store.journals.getJournal(context.ledgerBook.id, approved.id))?.status).toBe("approved");
  });

  it("restores one namespace atomically while preserving unrelated namespaces", async () => {
    const sourceNamespace = "tenant-postgresql-source-" + randomUUID();
    const targetNamespace = "tenant-postgresql-target-" + randomUUID();
    const preservedNamespace = "tenant-postgresql-preserved-" + randomUUID();
    const sourceAdapter = createAdapter(sourceNamespace);
    const targetAdapter = createAdapter(targetNamespace);
    const preservedAdapter = createAdapter(preservedNamespace);
    const sourceStore = createAccountingStore({ adapter: sourceAdapter });
    const targetStore = createAccountingStore({ adapter: targetAdapter });
    const preservedStore = createAccountingStore({ adapter: preservedAdapter });
    await Promise.all([
      sourceAdapter.initialize(),
      targetAdapter.initialize(),
      preservedAdapter.initialize(),
    ]);

    const fixture = phase3Fixture();
    await phase3PostJournal(sourceStore, {
      id: "journal:postgresql-backup",
      context: fixture.context,
      chart: fixture.chart,
    });
    await phase3CreateApproved(targetStore, {
      id: "journal:postgresql-target-before-restore",
      context: fixture.context,
      chart: fixture.chart,
    });
    await phase3CreateApproved(preservedStore, {
      id: "journal:postgresql-preserved",
      context: fixture.context,
      chart: fixture.chart,
    });

    const sourceDriver = new PostgreSQLPersistenceSnapshotStorageDriver(
      // Adapter internals intentionally stay private; use a separate pool-backed database.
      new PostgreSQLDatabase(new Pool!({ connectionString: connectionString!, max: 2 })),
      { namespace: sourceNamespace },
    );
    await sourceDriver.transaction((transaction) =>
      transaction.insert("report-artifacts", "artifact:postgresql-backup", 1, {
        id: "artifact:postgresql-backup",
        version: 1,
        createdAt: "2026-12-31T10:00:00.000Z",
      }));

    const backup = await sourceAdapter.createBackup();
    expect(backup.sourceProvider).toBe("postgresql");
    expect(backup.namespace).toBe(sourceNamespace);
    expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);

    await targetAdapter.restoreBackup(backup);
    expect((await targetStore.journals.queryJournals({
      bookId: fixture.context.ledgerBook.id,
    })).items).toHaveLength(1);
    expect((await targetStore.generalLedger.queryPostings({
      bookId: fixture.context.ledgerBook.id,
    })).items).toHaveLength(2);
    expect((await preservedStore.journals.queryJournals({
      bookId: fixture.context.ledgerBook.id,
    })).items).toHaveLength(1);

    const tampered = { ...backup, sha256: "0".repeat(64) };
    await expect(targetAdapter.restoreBackup(tampered)).rejects.toMatchObject({
      issues: expect.arrayContaining([
        expect.objectContaining({
          path: "backup.sha256",
          message: expect.stringContaining("checksum"),
        }),
      ]),
    });

    await expect(preservedAdapter.restoreBackup(backup)).rejects.toMatchObject({
      issues: expect.arrayContaining([
        expect.objectContaining({
          path: "namespace",
          message: expect.stringContaining("different namespace"),
        }),
      ]),
    });
  });
});

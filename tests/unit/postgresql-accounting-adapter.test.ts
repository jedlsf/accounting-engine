import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createAccountingStore,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
} from "../../src/index.js";
import {
  applyPostgreSQLMigrations,
  PostgreSQLAdapter,
  PostgreSQLDatabase,
  PostgreSQLPersistenceSnapshotStorageDriver,
} from "../../src/core/persistence/providers/postgresql/index.js";
import type {
  PostgreSQLMigration,
  PostgreSQLPool,
} from "../../src/core/persistence/providers/postgresql/index.js";
import {
  phase3Audit,
  phase3CreateApproved,
  phase3Fixture,
  phase3PostJournal,
} from "./phase3-fixtures.js";

type PostgreSQLPoolConstructor = new (options: {
  readonly connectionString: string;
  readonly max: number;
  readonly options?: string;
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
const restoreConnectionString = process.env.ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL;
const integrationAvailable = connectionString !== undefined && connectionString.length > 0 && Pool !== undefined;
const requirePostgreSQL = process.env.ACCOUNTING_ENGINE_REQUIRE_POSTGRES === "1";

if (requirePostgreSQL && !integrationAvailable) {
  const reasons = [
    Pool === undefined ? "the pg client is unavailable" : undefined,
    connectionString === undefined || connectionString.length === 0
      ? "ACCOUNTING_ENGINE_POSTGRES_URL is not configured"
      : undefined,
  ].filter((reason): reason is string => reason !== undefined);
  throw new Error("ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1 but " + reasons.join(" and ") + ".");
}

if (requirePostgreSQL && (restoreConnectionString === undefined || restoreConnectionString.length === 0)) {
  throw new Error(
    "ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1 requires ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL " +
    "to point to a separate disposable restore-test database.",
  );
}

if (requirePostgreSQL && restoreConnectionString === connectionString) {
  throw new Error(
    "ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL must be different from ACCOUNTING_ENGINE_POSTGRES_URL.",
  );
}

const adaptersToClose: PostgreSQLAdapter[] = [];
const auxiliaryDatabases: PostgreSQLDatabase[] = [];

function createAdapter(
  namespace: string,
  maxConnections = 6,
  selectedConnectionString: string | undefined = connectionString,
): PostgreSQLAdapter {
  if (Pool === undefined || selectedConnectionString === undefined) {
    throw new Error("PostgreSQL integration requires pg and a PostgreSQL connection string.");
  }
  const pool = new Pool({ connectionString: selectedConnectionString, max: maxConnections });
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
  const currentAdapters = adaptersToClose.splice(0);
  const currentDatabases = auxiliaryDatabases.splice(0);
  await Promise.all([
    ...currentAdapters.map((adapter) => adapter.close()),
    ...currentDatabases.map((database) => database.close()),
  ]);
});

describe.skipIf(!integrationAvailable)("PostgreSQL AccountingPersistenceAdapter (real PostgreSQL)", () => {
  it("rolls back an interrupted migration plan and retries cleanly after reconnecting", async () => {
    if (Pool === undefined || connectionString === undefined) {
      throw new Error("PostgreSQL migration recovery requires the configured integration database.");
    }

    const schemaName = "ae_migration_recovery_" + randomUUID().replaceAll("-", "");
    const quotedSchema = '"' + schemaName + '"';
    const adminPool = new Pool({ connectionString, max: 1 });
    let migrationDatabase: PostgreSQLDatabase | undefined;
    try {
      await adminPool.query("CREATE SCHEMA " + quotedSchema);
      const migrationPool = new Pool({
        connectionString,
        max: 2,
        options: "-c search_path=" + schemaName,
      });
      migrationDatabase = new PostgreSQLDatabase(migrationPool);

      const baseMigration: PostgreSQLMigration = {
        version: 1,
        id: "recovery-base",
        statements: ["CREATE TABLE ae_recovery_base (id TEXT PRIMARY KEY)"],
      };
      const interruptedMigration: PostgreSQLMigration = {
        version: 2,
        id: "recovery-v2",
        statements: [
          "CREATE TABLE ae_interrupted_recovery (id TEXT PRIMARY KEY)",
          "CREATE TABL ae_invalid_recovery (id TEXT PRIMARY KEY)",
        ],
      };
      await expect(applyPostgreSQLMigrations(
        migrationDatabase,
        [baseMigration, interruptedMigration],
      )).rejects.toThrow();

      const migrationLedger = await adminPool.query(
        "SELECT to_regclass($1) AS relation",
        [schemaName + ".accounting_engine_schema_migrations"],
      );
      const partialTable = await adminPool.query(
        "SELECT to_regclass($1) AS relation",
        [schemaName + ".ae_interrupted_recovery"],
      );
      expect(migrationLedger.rows[0]?.relation).toBeNull();
      expect(partialTable.rows[0]?.relation).toBeNull();

      await migrationDatabase.close();
      migrationDatabase = undefined;

      const retryPool = new Pool({
        connectionString,
        max: 2,
        options: "-c search_path=" + schemaName,
      });
      migrationDatabase = new PostgreSQLDatabase(retryPool);
      const recoveredPlan: readonly PostgreSQLMigration[] = [
        baseMigration,
        {
          version: 2,
          id: "recovery-v2",
          statements: ["CREATE TABLE ae_interrupted_recovery (id TEXT PRIMARY KEY)"],
        },
      ];
      const recovered = await applyPostgreSQLMigrations(migrationDatabase, recoveredPlan);
      expect(recovered.currentVersion).toBe(2);
      expect(recovered.appliedMigrations).toEqual(["recovery-base", "recovery-v2"]);

      const appliedRows = await adminPool.query(
        "SELECT version, migration_id FROM " + quotedSchema +
        ".accounting_engine_schema_migrations ORDER BY version ASC",
      );
      expect(appliedRows.rows).toEqual([
        { version: 1, migration_id: "recovery-base" },
        { version: 2, migration_id: "recovery-v2" },
      ]);
      const repeated = await applyPostgreSQLMigrations(migrationDatabase, recoveredPlan);
      expect(repeated.currentVersion).toBe(2);
      expect(repeated.appliedMigrations).toEqual([]);
    } finally {
      await migrationDatabase?.close();
      await adminPool.query("DROP SCHEMA IF EXISTS " + quotedSchema + " CASCADE");
      await adminPool.end?.();
    }
  });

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

    const migrations = await adapter.migrate();
    expect(migrations.currentVersion).toBe(2);
    expect(migrations.appliedMigrations).toHaveLength(0);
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
      audit: phase3Audit("postgresql-period-control"),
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

  it.skipIf(restoreConnectionString === undefined || restoreConnectionString.length === 0)(
    "restores one namespace atomically while preserving unrelated namespaces",
    async () => {
      if (Pool === undefined || connectionString === undefined || restoreConnectionString === undefined) {
        throw new Error("PostgreSQL restore conformance requires both configured test databases and the pg client.");
      }

      const sourceIdentityPool = new Pool({ connectionString, max: 1 });
      const restoreIdentityPool = new Pool({ connectionString: restoreConnectionString, max: 1 });
      try {
        const identitySql =
          "SELECT current_database() AS database_name, " +
          "inet_server_addr()::text AS server_address, inet_server_port() AS server_port";
        const [sourceIdentityResult, restoreIdentityResult] = await Promise.all([
          sourceIdentityPool.query(identitySql),
          restoreIdentityPool.query(identitySql),
        ]);
        const sourceIdentity = sourceIdentityResult.rows[0];
        const restoreIdentity = restoreIdentityResult.rows[0];
        if (sourceIdentity === undefined || restoreIdentity === undefined) {
          throw new Error("PostgreSQL restore conformance could not identify both connected databases.");
        }
        const identityKey = (row: Record<string, unknown>): string => [
          String(row.server_address ?? ""),
          String(row.server_port ?? ""),
          String(row.database_name ?? ""),
        ].join("/");
        expect(identityKey(restoreIdentity)).not.toBe(identityKey(sourceIdentity));
      } finally {
        await Promise.all([
          sourceIdentityPool.end?.(),
          restoreIdentityPool.end?.(),
        ]);
      }

      const namespace = "tenant-postgresql-backup-" + randomUUID();
      const preservedNamespace = "tenant-postgresql-preserved-" + randomUUID();
      const sourceAdapter = createAdapter(namespace);
      const targetAdapter = createAdapter(namespace, 6, restoreConnectionString);
      const preservedAdapter = createAdapter(preservedNamespace, 6, restoreConnectionString);
      const sourceStore = createAccountingStore({ adapter: sourceAdapter });
      const targetStore = createAccountingStore({ adapter: targetAdapter });
      const preservedStore = createAccountingStore({ adapter: preservedAdapter });
      await Promise.all([
        sourceAdapter.initialize(),
        targetAdapter.initialize(),
        preservedAdapter.initialize(),
      ]);

      const fixture = phase3Fixture();
      const sourcePosted = await phase3PostJournal(sourceStore, {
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

      const snapshotDatabase = new PostgreSQLDatabase(new Pool!({
        connectionString: connectionString!,
        max: 2,
      }));
      auxiliaryDatabases.push(snapshotDatabase);
      const sourceDriver = new PostgreSQLPersistenceSnapshotStorageDriver(snapshotDatabase, { namespace });
      await sourceDriver.transaction((transaction) =>
        transaction.insert("report-artifacts", "artifact:postgresql-backup", 1, {
          id: "artifact:postgresql-backup",
          version: 1,
          createdAt: "2026-12-31T10:00:00.000Z",
        }));

      const backup = await sourceAdapter.createBackup();
      expect(backup.sourceProvider).toBe("postgresql");
      expect(backup.namespace).toBe(namespace);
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
            path: "backup.namespace",
            message: expect.stringContaining("namespace"),
          }),
        ]),
      });

      // Inject a PostgreSQL-side error after namespace deletion has started.
      // The SERIALIZABLE restore transaction must roll back the deleted rows.
      const targetOnlyAfterRestore = await phase3CreateApproved(targetStore, {
        id: "journal:postgresql-target-rollback-survivor",
        context: fixture.context,
        chart: fixture.chart,
      });
      const failurePool = new Pool!({
        connectionString: restoreConnectionString!,
        max: 1,
      });
      const token = randomUUID().replaceAll("-", "");
      const functionName = "ae_test_restore_fn_" + token;
      const triggerName = "ae_test_restore_tr_" + token;
      try {
        await failurePool.query(
          "CREATE FUNCTION " + functionName + "() RETURNS trigger LANGUAGE plpgsql AS $body$ " +
          "BEGIN IF NEW.namespace = TG_ARGV[0] THEN RAISE EXCEPTION 'injected restore failure'; " +
          "END IF; RETURN NEW; END; $body$",
        );
        await failurePool.query(
          "CREATE TRIGGER " + triggerName +
          " BEFORE INSERT ON accounting_engine_domain_snapshots FOR EACH ROW EXECUTE FUNCTION " +
          functionName + "('" + namespace + "')",
        );
        await expect(targetAdapter.restoreBackup(backup)).rejects.toThrow("injected restore failure");
        expect(await targetStore.journals.getJournal(
          fixture.context.ledgerBook.id,
          targetOnlyAfterRestore.id,
        )).toBeDefined();
        expect(await targetStore.journals.getJournal(
          fixture.context.ledgerBook.id,
          sourcePosted.id,
        )).toBeDefined();
      } finally {
        await failurePool.query("DROP TRIGGER IF EXISTS " + triggerName + " ON accounting_engine_domain_snapshots");
        await failurePool.query("DROP FUNCTION IF EXISTS " + functionName + "()");
        await failurePool.end?.();
      }
    },
  );
});

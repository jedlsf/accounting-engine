import { applySQLiteMigrations } from "./migrations.js";
import { createSQLiteNamespaceBackup, restoreSQLiteNamespaceBackup } from "./backup.js";
import { SQLitePersistenceSnapshotStorageDriver } from "./snapshot-driver.js";
import { BaseAdapter } from "../../base-adapter.js";
import { SQLiteAccountingPeriodRepository } from "./period-repository.js";
import { SQLiteGeneralLedgerRepository } from "./general-ledger-repository.js";
import { SQLiteJournalRepository } from "./journal-repository.js";
import type { SQLiteDatabase } from "./database.js";

/** Options for the first-party SQLite Accounting Store adapter. */
export interface SQLiteAdapterOptions {
  /** Stable adapter identity. Defaults to sqlite:<namespace>. */
  readonly id?: string;
  /** Logical tenant/schema namespace. Defaults to default. */
  readonly namespace?: string;
  /** Adapter implementation version. Defaults to 1.0.0. */
  readonly version?: string;
  /**
   * Declare durable storage only when the supplied database survives application
   * process restarts (for example, a file-backed database rather than :memory:).
   */
  readonly durable?: boolean;
  /**
   * Declare cross-process locking only when the supplied SQLiteDatabase maps
   * IMMEDIATE transactions to native SQLite locks on a shared database file.
   */
  readonly crossProcessConcurrency?: boolean;
  /** Close the supplied connection when BaseAdapter.close() is called. Defaults to false. */
  readonly closeDatabaseOnClose?: boolean;
}

/**
 * First-party SQLite AccountingPersistenceAdapter.
 *
 * The adapter supplies SQLite-backed Journal, General Ledger, and Period
 * repositories plus the shared Wave E/F snapshot repositories. The database
 * connection is supplied by the application, allowing node:sqlite or another
 * driver that implements the SQLiteDatabase transaction contract.
 */
export class SQLiteAdapter extends BaseAdapter<Pick<SQLiteAdapterOptions, "namespace">> {
  public readonly journals: SQLiteJournalRepository;
  public readonly generalLedger: SQLiteGeneralLedgerRepository;
  public readonly periods: SQLiteAccountingPeriodRepository;

  /** Creates a SQLite adapter around an application-owned SQLiteDatabase connection. */
  public constructor(database: SQLiteDatabase, options: SQLiteAdapterOptions = {}) {
    const namespace = options.namespace ?? "default";
    let initialization: Promise<void> | undefined;
    const ensureSchema = (): Promise<void> => {
      if (initialization !== undefined) return initialization;
      initialization = applySQLiteMigrations(database).then(() => undefined).catch((error: unknown) => {
        initialization = undefined;
        throw error;
      });
      return initialization;
    };

    const snapshotStorageDriver = new SQLitePersistenceSnapshotStorageDriver(database, { namespace });
    super({
      descriptor: {
        id: options.id ?? "sqlite:" + namespace,
        provider: "sqlite",
        version: options.version ?? "1.0.0",
        namespace,
      },
      configuration: { namespace },
      capabilities: {
        durable: options.durable ?? false,
        atomicTransactions: true,
        crossProcessConcurrency: options.crossProcessConcurrency ?? false,
        schemaMigrations: true,
        backupRestore: true,
      },
      lifecycle: {
        initialize: ensureSchema,
        migrate: () => applySQLiteMigrations(database),
        createBackup: async () => {
          await ensureSchema();
          return createSQLiteNamespaceBackup(database, {
            namespace,
            adapterId: options.id ?? "sqlite:" + namespace,
          });
        },
        restoreBackup: async (backup) => {
          await ensureSchema();
          await restoreSQLiteNamespaceBackup(database, backup, namespace);
        },
        healthCheck: async () => {
          try {
            await database.transaction(async (transaction) => {
              const result = await transaction.get<{ readonly ok: number }>("SELECT 1 AS ok");
              if (result?.ok !== 1) throw new Error("SQLite health query returned an unexpected result.");
            }, { mode: "deferred" });
            return {
              status: "healthy",
              checkedAt: new Date().toISOString(),
              message: "SQLite connection and query execution are available.",
              metadata: { adapterId: options.id ?? "sqlite:" + namespace, provider: "sqlite" },
            };
          } catch {
            return {
              status: "unavailable",
              checkedAt: new Date().toISOString(),
              message: "SQLite health query failed; inspect provider-side logs for connection details.",
              metadata: { adapterId: options.id ?? "sqlite:" + namespace, provider: "sqlite" },
            };
          }
        },
        ...(options.closeDatabaseOnClose === true
          ? { close: async () => { await database.close?.(); } }
          : {}),
      },
      snapshotStorageDriver,
    });

    this.journals = new SQLiteJournalRepository(database, namespace, ensureSchema);
    this.generalLedger = new SQLiteGeneralLedgerRepository(database, namespace, ensureSchema);
    this.periods = new SQLiteAccountingPeriodRepository(database, namespace, ensureSchema);
  }
}

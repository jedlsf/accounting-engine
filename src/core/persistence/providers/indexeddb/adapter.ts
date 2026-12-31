import { BaseAdapter } from "../../base-adapter.js";
import type { PersistenceMigrationResult } from "../../types.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import { closeIndexedDBDatabase, runIndexedDBTransaction } from "./database.js";
import { createIndexedDBNamespaceBackup, restoreIndexedDBNamespaceBackup } from "./backup.js";
import { IndexedDBPersistenceSnapshotStorageDriver } from "./snapshot-driver.js";
import { IndexedDBAccountingPeriodRepository } from "./period-repository.js";
import { IndexedDBGeneralLedgerRepository } from "./general-ledger-repository.js";
import { IndexedDBJournalRepository } from "./journal-repository.js";
import { INDEXEDDB_MIGRATION_CHECKSUM, INDEXEDDB_MIGRATION_ID, INDEXEDDB_SCHEMA_VERSION } from "./schema.js";

/** Options for the first-party IndexedDB Accounting Store adapter. */
export interface IndexedDBAdapterOptions {
  /** Stable adapter identity. Defaults to indexeddb:<namespace>. */
  readonly id?: string;
  /** Logical tenant namespace. Defaults to default. */
  readonly namespace?: string;
  /** Adapter implementation version. Defaults to 1.0.0. */
  readonly version?: string;
  /**
   * Explicitly attest that the application has obtained persistent storage where
   * supported and has an operational policy for browser data eviction. Defaults to false.
   */
  readonly durable?: boolean;
  /** Close the supplied database connection when the adapter is closed. Defaults to false. */
  readonly closeDatabaseOnClose?: boolean;
}

/**
 * First-party IndexedDB AccountingPersistenceAdapter.
 *
 * The database connection is opened by openIndexedDBDatabase and passed to this
 * adapter. Journal, General Ledger, Period, and Wave E/F repositories share
 * provider-native object stores and transaction boundaries.
 */
export class IndexedDBAdapter extends BaseAdapter<Pick<IndexedDBAdapterOptions, "namespace">> {
  public readonly journals: IndexedDBJournalRepository;
  public readonly generalLedger: IndexedDBGeneralLedgerRepository;
  public readonly periods: IndexedDBAccountingPeriodRepository;

  /** Creates an IndexedDB adapter around an opened, schema-compatible database. */
  public constructor(database: IDBDatabase, options: IndexedDBAdapterOptions = {}) {
    const namespace = options.namespace ?? "default";
    validateNamespace(namespace);
    const adapterId = options.id ?? "indexeddb:" + namespace;
    let initialization: Promise<void> | undefined;
    const ensureInitialized = (): Promise<void> => {
      if (initialization !== undefined) return initialization;
      initialization = validateIndexedDBSchema(database).catch((error: unknown) => {
        initialization = undefined;
        throw error;
      });
      return initialization;
    };

    const snapshotStorageDriver = new IndexedDBPersistenceSnapshotStorageDriver(database, { namespace });
    super({
      descriptor: {
        id: adapterId,
        provider: "indexeddb",
        version: options.version ?? "1.0.0",
        namespace,
      },
      configuration: { namespace },
      capabilities: {
        durable: options.durable ?? false,
        atomicTransactions: true,
        // Independent-tab concurrency is not marked complete until the provider conformance suite passes.
        crossProcessConcurrency: false,
        schemaMigrations: true,
        backupRestore: true,
      },
      lifecycle: {
        initialize: ensureInitialized,
        migrate: async (): Promise<PersistenceMigrationResult> => {
          await ensureInitialized();
          return Object.freeze({
            previousVersion: INDEXEDDB_SCHEMA_VERSION,
            currentVersion: INDEXEDDB_SCHEMA_VERSION,
            appliedMigrations: Object.freeze([]),
          });
        },
        createBackup: async () => {
          await ensureInitialized();
          return createIndexedDBNamespaceBackup(database, namespace, adapterId);
        },
        restoreBackup: async (backup) => {
          await ensureInitialized();
          await restoreIndexedDBNamespaceBackup(database, namespace, backup);
        },
        healthCheck: async () => {
          try {
            await ensureInitialized();
            return {
              status: "healthy",
              checkedAt: new Date().toISOString(),
              message: "IndexedDB connection and schema validation are available.",
              metadata: { adapterId, provider: "indexeddb", schemaVersion: String(INDEXEDDB_SCHEMA_VERSION) },
            };
          } catch {
            return {
              status: "unavailable",
              checkedAt: new Date().toISOString(),
              message: "IndexedDB schema validation failed; inspect browser storage diagnostics for details.",
              metadata: { adapterId, provider: "indexeddb" },
            };
          }
        },
        ...(options.closeDatabaseOnClose === true
          ? { close: async () => { closeIndexedDBDatabase(database); } }
          : {}),
      },
      snapshotStorageDriver,
    });

    this.journals = new IndexedDBJournalRepository(database, namespace, ensureInitialized);
    this.generalLedger = new IndexedDBGeneralLedgerRepository(database, namespace, ensureInitialized);
    this.periods = new IndexedDBAccountingPeriodRepository(database, namespace, ensureInitialized);
  }
}

async function validateIndexedDBSchema(database: IDBDatabase): Promise<void> {
  const requiredStores = [
    "migrations",
    "snapshots",
    "domainSnapshots",
    "domainHeads",
    "revisions",
    "batchRecords",
    "generalLedgerPostings",
  ];
  const missing = requiredStores.filter((name) => !database.objectStoreNames.contains(name));
  if (missing.length > 0) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path: "database",
      message: "IndexedDB database is missing provider object stores: " + missing.join(", ") + ". Open it with openIndexedDBDatabase first.",
    }]);
  }
  await runIndexedDBTransaction(database, ["migrations"], "readonly", async (transaction) => {
    const migration = await transaction.get<{
      readonly version: number;
      readonly migrationId: string;
      readonly checksum: string;
    }>("migrations", INDEXEDDB_SCHEMA_VERSION);
    if (migration?.version !== INDEXEDDB_SCHEMA_VERSION ||
        migration.migrationId !== INDEXEDDB_MIGRATION_ID ||
        migration.checksum !== INDEXEDDB_MIGRATION_CHECKSUM) {
      throw new AccountingPersistenceConflictError("IndexedDB migration history is missing or has a checksum mismatch.", {
        schemaVersion: INDEXEDDB_SCHEMA_VERSION,
      });
    }
  });
}

function validateNamespace(namespace: string): void {
  if (typeof namespace !== "string" || namespace.trim().length === 0 || namespace.length > 128) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path: "namespace",
      message: "IndexedDB namespace must contain between 1 and 128 characters.",
    }]);
  }
}

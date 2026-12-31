import { BaseAdapter } from "../../base-adapter.js";
import type { PersistenceMigrationResult } from "../../types.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import { applyPostgreSQLMigrations } from "./migrations.js";
import { createPostgreSQLNamespaceBackup, restorePostgreSQLNamespaceBackup } from "./backup.js";
import { PostgreSQLPersistenceSnapshotStorageDriver } from "./snapshot-driver.js";
import { PostgreSQLAccountingPeriodRepository } from "./period-repository.js";
import { PostgreSQLGeneralLedgerRepository } from "./general-ledger-repository.js";
import { PostgreSQLJournalRepository } from "./journal-repository.js";
import type { PostgreSQLDatabase } from "./database.js";

/** Options for the first-party PostgreSQL Accounting Store adapter. */
export interface PostgreSQLAdapterOptions {
  /** Stable adapter identity. Defaults to postgresql:<namespace>. */
  readonly id?: string;
  /** Logical tenant namespace. Defaults to default. */
  readonly namespace?: string;
  /** Adapter implementation version. Defaults to 1.0.0. */
  readonly version?: string;
  /**
   * Declare durable storage only when the supplied server/database configuration
   * and operational policy provide durable commits and tested recovery.
   */
  readonly durable?: boolean;
  /**
   * Declare cross-process concurrency only after independent-pool conformance
   * has been demonstrated against the selected PostgreSQL deployment.
   */
  readonly crossProcessConcurrency?: boolean;
  /** End the supplied pool when the adapter is closed. Defaults to false. */
  readonly closeDatabaseOnClose?: boolean;
}

/**
 * First-party PostgreSQL AccountingPersistenceAdapter.
 *
 * The application supplies a PostgreSQLDatabase around its preferred pool
 * (for example node-postgres Pool). The provider supplies the accounting
 * repositories and shared Wave E/F snapshot repositories.
 */
export class PostgreSQLAdapter extends BaseAdapter<Pick<PostgreSQLAdapterOptions, "namespace">> {
  public readonly journals: PostgreSQLJournalRepository;
  public readonly generalLedger: PostgreSQLGeneralLedgerRepository;
  public readonly periods: PostgreSQLAccountingPeriodRepository;

  public constructor(database: PostgreSQLDatabase, options: PostgreSQLAdapterOptions = {}) {
    const namespace = options.namespace ?? "default";
    validateNamespace(namespace);
    const adapterId = options.id ?? "postgresql:" + namespace;
    let initialization: Promise<void> | undefined;
    const ensureSchema = (): Promise<void> => {
      if (initialization !== undefined) return initialization;
      initialization = applyPostgreSQLMigrations(database).then(() => undefined).catch((error: unknown) => {
        initialization = undefined;
        throw error;
      });
      return initialization;
    };

    const snapshotStorageDriver = new PostgreSQLPersistenceSnapshotStorageDriver(database, { namespace });
    super({
      descriptor: {
        id: adapterId,
        provider: "postgresql",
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
        migrate: (): Promise<PersistenceMigrationResult> => applyPostgreSQLMigrations(database),
        createBackup: async () => {
          await ensureSchema();
          return createPostgreSQLNamespaceBackup(database, {
            namespace,
            adapterId,
          });
        },
        restoreBackup: async (backup) => {
          await ensureSchema();
          await restorePostgreSQLNamespaceBackup(database, backup, namespace);
        },
        healthCheck: async () => {
          try {
            const result = await database.get<{ readonly ok: number }>("SELECT 1 AS ok");
            if (result?.ok !== 1) throw new Error("PostgreSQL health query returned an unexpected result.");
            return {
              status: "healthy",
              checkedAt: new Date().toISOString(),
              message: "PostgreSQL pool and query execution are available.",
              metadata: { adapterId, provider: "postgresql" },
            };
          } catch {
            return {
              status: "unavailable",
              checkedAt: new Date().toISOString(),
              message: "PostgreSQL health query failed; inspect provider-side logs for connection details.",
              metadata: { adapterId, provider: "postgresql" },
            };
          }
        },
        ...(options.closeDatabaseOnClose === true
          ? { close: async () => { await database.close(); } }
          : {}),
      },
      snapshotStorageDriver,
    });

    this.journals = new PostgreSQLJournalRepository(database, namespace, ensureSchema);
    this.generalLedger = new PostgreSQLGeneralLedgerRepository(database, namespace, ensureSchema);
    this.periods = new PostgreSQLAccountingPeriodRepository(database, namespace, ensureSchema);
  }
}

function validateNamespace(namespace: string): void {
  if (typeof namespace !== "string" || namespace.trim().length === 0 || namespace.length > 128) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path: "namespace",
      message: "PostgreSQL namespace must contain between 1 and 128 characters.",
    }]);
  }
}

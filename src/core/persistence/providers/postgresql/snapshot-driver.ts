import {
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type {
  PersistenceSnapshotStorageDriver,
  PersistenceSnapshotStorageTransaction,
} from "../../snapshot-repository.js";
import type { PostgreSQLDatabase } from "./database.js";
import { decodePostgreSQLSnapshot, encodePostgreSQLSnapshot } from "./serialization.js";
import { applyPostgreSQLMigrations } from "./migrations.js";

interface SnapshotPayloadRow {
  readonly payload_json: string;
}

/** Options for the PostgreSQL-backed Wave E/F immutable snapshot storage driver. */
export interface PostgreSQLPersistenceSnapshotStorageDriverOptions {
  /** Logical tenant/schema scope; each namespace is isolated by the primary key. */
  readonly namespace?: string;
}

/**
 * PostgreSQL implementation of the shared Wave E/F snapshot storage contract.
 *
 * PostgreSQLAdapter composes this driver with the accounting-specific Journal,
 * General Ledger, and Period repositories. The driver remains independently
 * reusable by other BaseAdapter implementations.
 */
export class PostgreSQLPersistenceSnapshotStorageDriver implements PersistenceSnapshotStorageDriver {
  public readonly namespace: string;
  private initialization: Promise<void> | undefined;

  public constructor(
    private readonly database: PostgreSQLDatabase,
    options: PostgreSQLPersistenceSnapshotStorageDriverOptions = {},
  ) {
    const namespace = options.namespace ?? "default";
    if (typeof namespace !== "string" || namespace.trim().length === 0 || namespace.length > 128) {
      throw new AccountingPersistenceValidationError([{
        code: "invalid-value",
        path: "namespace",
        message: "PostgreSQL persistence namespace must contain between 1 and 128 characters.",
      }]);
    }
    this.namespace = namespace;
  }

  /** Applies the built-in checksummed snapshot schema migration once per driver instance. */
  public initialize(): Promise<void> {
    if (this.initialization !== undefined) return this.initialization;
    this.initialization = applyPostgreSQLMigrations(this.database).then(() => undefined).catch((error: unknown) => {
      this.initialization = undefined;
      throw error;
    });
    return this.initialization;
  }

  /** Runs read/latest/insert against one PostgreSQL IMMEDIATE transaction. */
  public async transaction<T>(
    operation: (transaction: PersistenceSnapshotStorageTransaction) => Promise<T>,
  ): Promise<T> {
    await this.initialize();
    return this.database.transaction(async (databaseTransaction) => {
      const transaction: PersistenceSnapshotStorageTransaction = {
        read: async (collection, id, version) => {
          validateSnapshotKey(collection, id, version);
          const row = await databaseTransaction.get<SnapshotPayloadRow>(
            "SELECT payload_json FROM accounting_engine_snapshots WHERE namespace = ? AND collection = ? AND snapshot_id = ? AND version = ?",
            [this.namespace, collection, id, version],
          );
          return row === undefined ? undefined : decodePostgreSQLSnapshot(row.payload_json);
        },
        readLatest: async (collection, id) => {
          validateSnapshotKey(collection, id, 1);
          const row = await databaseTransaction.get<SnapshotPayloadRow>(
            "SELECT payload_json FROM accounting_engine_snapshots WHERE namespace = ? AND collection = ? AND snapshot_id = ? ORDER BY version DESC LIMIT 1",
            [this.namespace, collection, id],
          );
          return row === undefined ? undefined : decodePostgreSQLSnapshot(row.payload_json);
        },
        insert: async (collection, id, version, snapshot) => {
          validateSnapshotKey(collection, id, version);
          const payload = encodePostgreSQLSnapshot(snapshot);
          await databaseTransaction.run(
            "INSERT INTO accounting_engine_snapshots (namespace, collection, snapshot_id, version, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            [this.namespace, collection, id, version, payload, new Date().toISOString()],
          );
        },
      };
      return operation(transaction);
    }, { mode: "immediate" });
  }
}

function validateSnapshotKey(collection: string, id: string, version: number): void {
  if (typeof collection !== "string" || collection.trim().length === 0 || collection.length > 256 ||
      typeof id !== "string" || id.length === 0 || id.length > 256 ||
      !Number.isSafeInteger(version) || version < 1) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path: "snapshotKey",
      message: "PostgreSQL snapshot collection, identity, and version must be valid and within their bounds.",
    }]);
  }
}

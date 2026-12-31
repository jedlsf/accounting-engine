import {
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type {
  PersistenceSnapshotStorageDriver,
  PersistenceSnapshotStorageTransaction,
} from "../../snapshot-repository.js";
import type { SQLiteDatabase } from "./database.js";
import { decodeSQLiteSnapshot, encodeSQLiteSnapshot } from "./serialization.js";
import { applySQLiteMigrations } from "./migrations.js";

interface SnapshotPayloadRow {
  readonly payload_json: string;
}

/** Options for the SQLite-backed Wave E/F immutable snapshot storage driver. */
export interface SQLitePersistenceSnapshotStorageDriverOptions {
  /** Logical tenant/schema scope; each namespace is isolated by the primary key. */
  readonly namespace?: string;
}

/**
 * SQLite implementation of the shared Wave E/F snapshot storage contract.
 *
 * SQLiteAdapter composes this driver with the accounting-specific Journal,
 * General Ledger, and Period repositories. The driver remains independently
 * reusable by other BaseAdapter implementations.
 */
export class SQLitePersistenceSnapshotStorageDriver implements PersistenceSnapshotStorageDriver {
  public readonly namespace: string;
  private initialization: Promise<void> | undefined;

  public constructor(
    private readonly database: SQLiteDatabase,
    options: SQLitePersistenceSnapshotStorageDriverOptions = {},
  ) {
    const namespace = options.namespace ?? "default";
    if (typeof namespace !== "string" || namespace.trim().length === 0 || namespace.length > 128) {
      throw new AccountingPersistenceValidationError([{
        code: "invalid-value",
        path: "namespace",
        message: "SQLite persistence namespace must contain between 1 and 128 characters.",
      }]);
    }
    this.namespace = namespace;
  }

  /** Applies the built-in checksummed snapshot schema migration once per driver instance. */
  public initialize(): Promise<void> {
    if (this.initialization !== undefined) return this.initialization;
    this.initialization = applySQLiteMigrations(this.database).then(() => undefined).catch((error: unknown) => {
      this.initialization = undefined;
      throw error;
    });
    return this.initialization;
  }

  /** Runs read/latest/insert against one SQLite IMMEDIATE transaction. */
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
          return row === undefined ? undefined : decodeSQLiteSnapshot(row.payload_json);
        },
        readLatest: async (collection, id) => {
          validateSnapshotKey(collection, id, 1);
          const row = await databaseTransaction.get<SnapshotPayloadRow>(
            "SELECT payload_json FROM accounting_engine_snapshots WHERE namespace = ? AND collection = ? AND snapshot_id = ? ORDER BY version DESC LIMIT 1",
            [this.namespace, collection, id],
          );
          return row === undefined ? undefined : decodeSQLiteSnapshot(row.payload_json);
        },
        insert: async (collection, id, version, snapshot) => {
          validateSnapshotKey(collection, id, version);
          const payload = encodeSQLiteSnapshot(snapshot);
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
      message: "SQLite snapshot collection, identity, and version must be valid and within their bounds.",
    }]);
  }
}

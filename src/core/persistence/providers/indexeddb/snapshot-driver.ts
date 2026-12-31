import { AccountingPersistenceValidationError } from "../../errors.js";
import type {
  PersistenceSnapshotStorageDriver,
  PersistenceSnapshotStorageTransaction,
} from "../../snapshot-repository.js";
import { runIndexedDBTransaction } from "./database.js";
import { decodeIndexedDBSnapshot, encodeIndexedDBSnapshot } from "./serialization.js";

/** Options for the IndexedDB-backed Wave E/F snapshot storage driver. */
export interface IndexedDBPersistenceSnapshotStorageDriverOptions {
  /** Logical tenant namespace; every snapshot key is partitioned by this value. */
  readonly namespace?: string;
}

/** Atomic IndexedDB storage driver for the shared BaseSnapshotRepository implementation. */
export class IndexedDBPersistenceSnapshotStorageDriver implements PersistenceSnapshotStorageDriver {
  public readonly namespace: string;

  public constructor(
    private readonly database: IDBDatabase,
    options: IndexedDBPersistenceSnapshotStorageDriverOptions = {},
  ) {
    const namespace = options.namespace ?? "default";
    if (typeof namespace !== "string" || namespace.trim().length === 0 || namespace.length > 128) {
      throw new AccountingPersistenceValidationError([{ code: "invalid-value", path: "namespace", message: "IndexedDB namespace must contain between 1 and 128 characters." }]);
    }
    this.namespace = namespace;
  }

  /** Executes read/latest/insert against one native readwrite transaction. */
  public async transaction<T>(
    operation: (transaction: PersistenceSnapshotStorageTransaction) => Promise<T>,
  ): Promise<T> {
    return runIndexedDBTransaction(this.database, ["snapshots"], "readwrite", async (transaction) => {
      const storage: PersistenceSnapshotStorageTransaction = {
        read: async (collection, id, version) => {
          validateSnapshotKey(collection, id, version);
          const row = await transaction.get<{ readonly payloadJson: string }>(
            "snapshots",
            [this.namespace, collection, id, version],
          );
          return row === undefined ? undefined : decodeIndexedDBSnapshot(row.payloadJson);
        },
        readLatest: async (collection, id) => {
          validateSnapshotKey(collection, id, 1);
          let latest: { readonly payloadJson: string; readonly version: number } | undefined;
          await transaction.iterate<{ readonly payloadJson: string; readonly version: number }>(
            "snapshots",
            "byIdentity",
            IDBKeyRange.bound(
              [this.namespace, collection, id, 1],
              [this.namespace, collection, id, Number.MAX_SAFE_INTEGER],
            ),
            "prev",
            (row) => {
              latest = row;
              return false;
            },
          );
          return latest === undefined ? undefined : decodeIndexedDBSnapshot(latest.payloadJson);
        },
        insert: async (collection, id, version, snapshot) => {
          validateSnapshotKey(collection, id, version);
          await transaction.add("snapshots", {
            namespace: this.namespace,
            collection,
            snapshotId: id,
            version,
            payloadJson: encodeIndexedDBSnapshot(snapshot),
            createdAt: new Date().toISOString(),
          });
        },
      };
      return operation(storage);
    });
  }
}

function validateSnapshotKey(collection: string, id: string, version: number): void {
  if (typeof collection !== "string" || collection.trim().length === 0 || collection.length > 256 ||
      typeof id !== "string" || id.length === 0 || id.length > 256 ||
      !Number.isSafeInteger(version) || version < 1) {
    throw new AccountingPersistenceValidationError([{ code: "invalid-value", path: "snapshotKey", message: "Snapshot collection, identity, and version must be valid and within their bounds." }]);
  }
}

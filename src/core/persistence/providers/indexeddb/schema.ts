/** IndexedDB schema version for the first-party Accounting Engine provider. */
export const INDEXEDDB_SCHEMA_VERSION = 1;
/** Stable identifier for the first IndexedDB schema migration. */
export const INDEXEDDB_MIGRATION_ID = "0001-indexeddb-accounting-schema-v1";
/** SHA-256 of the migration identifier and immutable object-store/index definition. */
export const INDEXEDDB_MIGRATION_CHECKSUM = "9865c06f1f64c7014c95e2e18fdf6e1f182cc6bc630570447d89b16460d51a3b";

/** Object-store names owned by the IndexedDB provider. */
export const INDEXEDDB_STORES = Object.freeze({
  migrations: "migrations",
  snapshots: "snapshots",
  domainSnapshots: "domainSnapshots",
  domainHeads: "domainHeads",
  revisions: "revisions",
  batchRecords: "batchRecords",
  generalLedgerPostings: "generalLedgerPostings",
} as const);

/** Creates all version-one stores and indexes within the browser's upgrade transaction. */
export function createIndexedDBStores(
  database: IDBDatabase,
  transaction: IDBTransaction | null,
  oldVersion: number,
): void {
  if (transaction === null) throw new Error("IndexedDB upgrade did not provide a version-change transaction.");

  if (oldVersion < 1) {
    const migrations = database.createObjectStore(INDEXEDDB_STORES.migrations, { keyPath: "version" });
    migrations.put({
      version: 1,
      migrationId: INDEXEDDB_MIGRATION_ID,
      checksum: INDEXEDDB_MIGRATION_CHECKSUM,
      appliedAt: new Date().toISOString(),
    });

    const snapshots = database.createObjectStore(INDEXEDDB_STORES.snapshots, {
      keyPath: ["namespace", "collection", "snapshotId", "version"],
    });
    snapshots.createIndex("byIdentity", ["namespace", "collection", "snapshotId", "version"], { unique: true });

    const domainSnapshots = database.createObjectStore(INDEXEDDB_STORES.domainSnapshots, {
      keyPath: ["namespace", "collection", "scopeId", "recordId", "version"],
    });
    domainSnapshots.createIndex("byIdentity", ["namespace", "collection", "scopeId", "recordId", "version"], { unique: true });
    domainSnapshots.createIndex("byScope", ["namespace", "collection", "scopeId", "recordId", "version"]);

    const domainHeads = database.createObjectStore(INDEXEDDB_STORES.domainHeads, {
      keyPath: ["namespace", "collection", "scopeId", "recordId"],
    });
    domainHeads.createIndex("byScope", ["namespace", "collection", "scopeId", "recordId"]);
    domainHeads.createIndex("byJournalQuery", [
      "namespace", "collection", "scopeId", "status", "accountingPeriodId", "accountingDate", "recordId",
    ]);

    database.createObjectStore(INDEXEDDB_STORES.revisions, {
      keyPath: ["namespace", "collection", "scopeId"],
    });

    const batches = database.createObjectStore(INDEXEDDB_STORES.batchRecords, {
      keyPath: ["namespace", "collection", "scopeId", "idempotencyKey"],
    });
    batches.createIndex("byBatchId", ["namespace", "collection", "scopeId", "batchId"], { unique: true });

    const postings = database.createObjectStore(INDEXEDDB_STORES.generalLedgerPostings, {
      keyPath: ["namespace", "bookId", "journalId", "journalLineId"],
    });
    postings.createIndex("byBookDate", ["namespace", "bookId", "accountingDate", "journalId", "lineNumber"]);
    postings.createIndex("byBookAccountDate", [
      "namespace", "bookId", "accountId", "accountingDate", "journalId", "lineNumber",
    ]);
  }

  // Access the upgrade transaction to make the migration record part of the version commit.
  const migrationStore = transaction.objectStore(INDEXEDDB_STORES.migrations);
  migrationStore.put({
    version: INDEXEDDB_SCHEMA_VERSION,
    migrationId: INDEXEDDB_MIGRATION_ID,
    checksum: INDEXEDDB_MIGRATION_CHECKSUM,
    appliedAt: new Date().toISOString(),
  });
}

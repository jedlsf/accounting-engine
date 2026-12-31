/** IndexedDB schema version for the first-party Accounting Engine provider. */
export const INDEXEDDB_SCHEMA_VERSION = 1;
/** Stable identifier for the first IndexedDB schema migration. */
export const INDEXEDDB_MIGRATION_ID = "0001-indexeddb-accounting-schema-v1";
/**
 * Canonical object-store and index definition used to generate the migration checksum.
 * Keep this definition immutable after the schema is published.
 */
export const INDEXEDDB_SCHEMA_DEFINITION = [
  "migrations|keyPath=version",
  "snapshots|keyPath=namespace,collection,snapshotId,version|indexes=byIdentity,byNamespace",
  "domainSnapshots|keyPath=namespace,collection,scopeId,recordId,version|indexes=byIdentity,byScope,byNamespace",
  "domainHeads|keyPath=namespace,collection,scopeId,recordId|indexes=byScope,byJournalQuery,byNamespace",
  "revisions|keyPath=namespace,collection,scopeId|indexes=byNamespace",
  "batchRecords|keyPath=namespace,collection,scopeId,idempotencyKey|indexes=byScope,byBatchId,byNamespace",
  "generalLedgerPostings|keyPath=namespace,bookId,journalId,journalLineId|indexes=byBookDate,byBookAccountDate,byNamespace",
].join("\n");
/** SHA-256 of the UTF-8 canonical INDEXEDDB_SCHEMA_DEFINITION above. */
export const INDEXEDDB_MIGRATION_CHECKSUM = "ca888ef70dc1271bd8b86e9b8fbd4dca58501317ce3833fcea8f776d4b8f535a";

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
    database.createObjectStore(INDEXEDDB_STORES.migrations, { keyPath: "version" });

    const snapshots = database.createObjectStore(INDEXEDDB_STORES.snapshots, {
      keyPath: ["namespace", "collection", "snapshotId", "version"],
    });
    snapshots.createIndex("byIdentity", ["namespace", "collection", "snapshotId", "version"], { unique: true });
    snapshots.createIndex("byNamespace", "namespace");

    const domainSnapshots = database.createObjectStore(INDEXEDDB_STORES.domainSnapshots, {
      keyPath: ["namespace", "collection", "scopeId", "recordId", "version"],
    });
    domainSnapshots.createIndex("byIdentity", ["namespace", "collection", "scopeId", "recordId", "version"], { unique: true });
    domainSnapshots.createIndex("byScope", ["namespace", "collection", "scopeId", "recordId", "version"]);
    domainSnapshots.createIndex("byNamespace", "namespace");

    const domainHeads = database.createObjectStore(INDEXEDDB_STORES.domainHeads, {
      keyPath: ["namespace", "collection", "scopeId", "recordId"],
    });
    domainHeads.createIndex("byScope", ["namespace", "collection", "scopeId", "recordId"]);
    domainHeads.createIndex("byJournalQuery", [
      "namespace", "collection", "scopeId", "status", "accountingPeriodId", "accountingDate", "recordId",
    ]);
    domainHeads.createIndex("byNamespace", "namespace");

    const revisions = database.createObjectStore(INDEXEDDB_STORES.revisions, {
      keyPath: ["namespace", "collection", "scopeId"],
    });
    revisions.createIndex("byNamespace", "namespace");

    const batches = database.createObjectStore(INDEXEDDB_STORES.batchRecords, {
      keyPath: ["namespace", "collection", "scopeId", "idempotencyKey"],
    });
    batches.createIndex("byScope", ["namespace", "collection", "scopeId"]);
    batches.createIndex("byBatchId", ["namespace", "collection", "scopeId", "batchId"], { unique: true });
    batches.createIndex("byNamespace", "namespace");

    const postings = database.createObjectStore(INDEXEDDB_STORES.generalLedgerPostings, {
      keyPath: ["namespace", "bookId", "journalId", "journalLineId"],
    });
    postings.createIndex("byBookDate", ["namespace", "bookId", "accountingDate", "journalId", "lineNumber"]);
    postings.createIndex("byBookAccountDate", [
      "namespace", "bookId", "accountId", "accountingDate", "journalId", "lineNumber",
    ]);
    postings.createIndex("byNamespace", "namespace");
  }

  transaction.objectStore(INDEXEDDB_STORES.migrations).put({
    version: INDEXEDDB_SCHEMA_VERSION,
    migrationId: INDEXEDDB_MIGRATION_ID,
    checksum: INDEXEDDB_MIGRATION_CHECKSUM,
    appliedAt: new Date().toISOString(),
  });
}

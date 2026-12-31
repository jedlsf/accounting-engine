import { AccountingPersistenceValidationError } from "../../errors.js";
import type { PersistenceBackup } from "../../types.js";
import { runIndexedDBTransaction } from "./database.js";
import type {
  IndexedDBBatchRow,
  IndexedDBDomainSnapshotRow,
  IndexedDBRevisionRow,
} from "./repository-utils.js";
import { decodeIndexedDBSnapshot } from "./serialization.js";
import {
  INDEXEDDB_MIGRATION_CHECKSUM,
  INDEXEDDB_MIGRATION_ID,
  INDEXEDDB_SCHEMA_VERSION,
} from "./schema.js";

const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
const MAX_BACKUP_ROWS = 250_000;
const BACKUP_FORMAT = "majikah-indexeddb-namespace-backup";

interface IndexedDBSnapshotRow {
  readonly namespace: string;
  readonly collection: string;
  readonly snapshotId: string;
  readonly version: number;
  readonly payloadJson: string;
  readonly createdAt: string;
}

interface IndexedDBPostingBackupRow {
  readonly namespace: string;
  readonly bookId: string;
  readonly journalId: string;
  readonly journalLineId: string;
  readonly accountingPeriodId: string;
  readonly accountId: string;
  readonly accountingDate: string;
  readonly lineNumber: number;
  readonly payloadJson: string;
}

interface IndexedDBMigrationBackup {
  readonly version: number;
  readonly migrationId: string;
  readonly checksum: string;
}

interface IndexedDBNamespaceBackupPayload {
  readonly format: typeof BACKUP_FORMAT;
  readonly payloadVersion: 1;
  readonly namespace: string;
  readonly schemaVersion: number;
  readonly migration: IndexedDBMigrationBackup;
  readonly stores: {
    readonly snapshots: readonly IndexedDBSnapshotRow[];
    readonly domainSnapshots: readonly IndexedDBDomainSnapshotRow[];
    readonly domainHeads: readonly IndexedDBDomainSnapshotRow[];
    readonly revisions: readonly IndexedDBRevisionRow[];
    readonly batchRecords: readonly IndexedDBBatchRow[];
    readonly generalLedgerPostings: readonly IndexedDBPostingBackupRow[];
  };
}

const BACKUP_STORES = [
  "snapshots",
  "domainSnapshots",
  "domainHeads",
  "revisions",
  "batchRecords",
  "generalLedgerPostings",
] as const;

/** Creates a consistent, checksummed logical export of one IndexedDB namespace. */
export async function createIndexedDBNamespaceBackup(
  database: IDBDatabase,
  namespace: string,
  sourceAdapterId: string,
): Promise<PersistenceBackup> {
  validateText(namespace, "namespace", 128);
  validateText(sourceAdapterId, "sourceAdapterId", 128);

  const payload = await runIndexedDBTransaction(
    database,
    [...BACKUP_STORES, "migrations"],
    "readonly",
    async (transaction) => {
      const migration = await transaction.get<IndexedDBMigrationBackup>("migrations", INDEXEDDB_SCHEMA_VERSION);
      if (migration === undefined ||
          migration.version !== INDEXEDDB_SCHEMA_VERSION ||
          migration.migrationId !== INDEXEDDB_MIGRATION_ID ||
          migration.checksum !== INDEXEDDB_MIGRATION_CHECKSUM) {
        throw validation("migration", "IndexedDB migration history is missing or has a checksum mismatch.");
      }

      let remainingRows = MAX_BACKUP_ROWS;
      let estimatedPayloadBytes = 512;
      const read = async <T>(storeName: string): Promise<readonly T[]> => {
        const rows: T[] = [];
        await transaction.iterate<T>(
          storeName,
          "byNamespace",
          IDBKeyRange.only(namespace),
          "next",
          (row) => {
            if (remainingRows === 0) {
              throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_ROWS + "-row limit.");
            }
            const rowJson = JSON.stringify(row);
            if (typeof rowJson !== "string") {
              throw validation("payload", "IndexedDB namespace contains a record that cannot be serialized.");
            }
            estimatedPayloadBytes += byteLength(rowJson) + 1;
            if (estimatedPayloadBytes > MAX_BACKUP_BYTES) {
              throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte limit.");
            }
            rows.push(row);
            remainingRows -= 1;
            return true;
          },
        );
        return rows;
      };

      const snapshots = await read<IndexedDBSnapshotRow>("snapshots");
      const domainSnapshots = await read<IndexedDBDomainSnapshotRow>("domainSnapshots");
      const domainHeads = await read<IndexedDBDomainSnapshotRow>("domainHeads");
      const revisions = await read<IndexedDBRevisionRow>("revisions");
      const batchRecords = await read<IndexedDBBatchRow>("batchRecords");
      const generalLedgerPostings = await read<IndexedDBPostingBackupRow>("generalLedgerPostings");

      return {
        format: BACKUP_FORMAT,
        payloadVersion: 1,
        namespace,
        schemaVersion: INDEXEDDB_SCHEMA_VERSION,
        migration: {
          version: migration.version,
          migrationId: migration.migrationId,
          checksum: migration.checksum,
        },
        stores: {
          snapshots,
          domainSnapshots,
          domainHeads,
          revisions,
          batchRecords,
          generalLedgerPostings,
        },
      } satisfies IndexedDBNamespaceBackupPayload;
    },
  );

  validateIndexedDBBackupPayload(payload, namespace);
  const digest = await calculatePayloadDigest(payload);
  return Object.freeze({
    format: "majikah-accounting-backup",
    formatVersion: 1,
    sourceProvider: "indexeddb",
    sourceAdapterId,
    namespace,
    schemaVersion: INDEXEDDB_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    sha256: digest,
    payload,
  });
}

/** Verifies and atomically replaces one namespace from an IndexedDB logical backup. */
export async function restoreIndexedDBNamespaceBackup(
  database: IDBDatabase,
  namespace: string,
  backup: PersistenceBackup,
): Promise<void> {
  validateText(namespace, "namespace", 128);
  if (backup === null || typeof backup !== "object" ||
      !hasExactKeys(backup as unknown as Record<string, unknown>, [
        "format", "formatVersion", "sourceProvider", "sourceAdapterId",
        "namespace", "schemaVersion", "createdAt", "sha256", "payload",
      ])) {
    throw validation("backup", "Backup envelope is malformed or contains unsupported fields.");
  }
  if (backup.format !== "majikah-accounting-backup" || backup.formatVersion !== 1) {
    throw validation("backup.format", "Backup format or envelope version is unsupported.");
  }
  if (backup.sourceProvider !== "indexeddb") {
    throw validation("backup.sourceProvider", "Backup source provider is not IndexedDB.");
  }
  if (!isText(backup.sourceAdapterId, 128)) {
    throw validation("backup.sourceAdapterId", "Backup source adapter identifier is invalid.");
  }
  if (backup.namespace !== namespace) {
    throw validation("backup.namespace", "Backup namespace does not match this IndexedDB adapter.");
  }
  if (backup.schemaVersion !== INDEXEDDB_SCHEMA_VERSION) {
    throw validation("backup.schemaVersion", "Backup schema version is incompatible with this IndexedDB adapter.");
  }
  if (typeof backup.createdAt !== "string" || Number.isNaN(Date.parse(backup.createdAt))) {
    throw validation("backup.createdAt", "Backup creation timestamp is invalid.");
  }
  if (typeof backup.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(backup.sha256)) {
    throw validation("backup.sha256", "Backup checksum must be a 64-character hexadecimal SHA-256 digest.");
  }

  const payload = assertBackupPayload(backup.payload, namespace);
  validateIndexedDBBackupPayload(payload, namespace);
  const digest = await calculatePayloadDigest(payload);
  if (digest !== backup.sha256.toLowerCase()) {
    throw validation("backup.sha256", "IndexedDB backup payload checksum does not match its contents.");
  }

  await runIndexedDBTransaction(
    database,
    BACKUP_STORES,
    "readwrite",
    async (transaction) => {
      for (const storeName of BACKUP_STORES) {
        await transaction.deleteFromIndex(
          storeName,
          "byNamespace",
          IDBKeyRange.only(namespace),
        );
      }
      for (const row of payload.stores.snapshots) await transaction.add("snapshots", row);
      for (const row of payload.stores.domainSnapshots) await transaction.add("domainSnapshots", row);
      for (const row of payload.stores.domainHeads) await transaction.add("domainHeads", row);
      for (const row of payload.stores.revisions) await transaction.add("revisions", row);
      for (const row of payload.stores.batchRecords) await transaction.add("batchRecords", row);
      for (const row of payload.stores.generalLedgerPostings) await transaction.add("generalLedgerPostings", row);
    },
  );
}

function assertBackupPayload(value: unknown, namespace: string): IndexedDBNamespaceBackupPayload {
  if (!isPlainRecord(value) ||
      value.format !== BACKUP_FORMAT ||
      value.payloadVersion !== 1 ||
      value.namespace !== namespace ||
      value.schemaVersion !== INDEXEDDB_SCHEMA_VERSION ||
      !hasExactKeys(value, ["format", "payloadVersion", "namespace", "schemaVersion", "migration", "stores"]) ||
      !isPlainRecord(value.migration) ||
      !hasExactKeys(value.migration, ["version", "migrationId", "checksum"]) ||
      !isPlainRecord(value.stores) ||
      !hasExactKeys(value.stores, ["snapshots", "domainSnapshots", "domainHeads", "revisions", "batchRecords", "generalLedgerPostings"])) {
    throw validation("backup.payload", "IndexedDB backup payload has an unsupported format, namespace, or schema.");
  }

  const migration = value.migration;
  if (migration.version !== INDEXEDDB_SCHEMA_VERSION ||
      migration.migrationId !== INDEXEDDB_MIGRATION_ID ||
      migration.checksum !== INDEXEDDB_MIGRATION_CHECKSUM) {
    throw validation("backup.payload.migration", "IndexedDB backup migration identifier or checksum is incompatible.");
  }

  const stores = value.stores;
  const storeNames = [
    "snapshots",
    "domainSnapshots",
    "domainHeads",
    "revisions",
    "batchRecords",
    "generalLedgerPostings",
  ] as const;
  for (const name of storeNames) {
    if (!Array.isArray(stores[name])) {
      throw validation("backup.payload.stores." + name, "Backup store data must be an array.");
    }
  }

  return value as unknown as IndexedDBNamespaceBackupPayload;
}

function validateIndexedDBBackupPayload(payload: IndexedDBNamespaceBackupPayload, namespace: string): void {
  if (payload.format !== BACKUP_FORMAT ||
      payload.payloadVersion !== 1 ||
      payload.namespace !== namespace ||
      payload.schemaVersion !== INDEXEDDB_SCHEMA_VERSION ||
      payload.migration.version !== INDEXEDDB_SCHEMA_VERSION ||
      payload.migration.migrationId !== INDEXEDDB_MIGRATION_ID ||
      payload.migration.checksum !== INDEXEDDB_MIGRATION_CHECKSUM) {
    throw validation("payload", "IndexedDB backup payload metadata is invalid or incompatible.");
  }

  const stores = payload.stores;
  const totalRows = stores.snapshots.length +
    stores.domainSnapshots.length +
    stores.domainHeads.length +
    stores.revisions.length +
    stores.batchRecords.length +
    stores.generalLedgerPostings.length;
  if (totalRows > MAX_BACKUP_ROWS) {
    throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_ROWS + "-row limit.");
  }

  for (const [index, row] of stores.snapshots.entries()) {
    validateSnapshotRow(row, namespace, "stores.snapshots[" + index + "]");
  }
  for (const [index, row] of stores.domainSnapshots.entries()) {
    validateDomainSnapshotRow(row, namespace, "stores.domainSnapshots[" + index + "]");
  }
  for (const [index, row] of stores.domainHeads.entries()) {
    validateDomainSnapshotRow(row, namespace, "stores.domainHeads[" + index + "]");
  }
  for (const [index, row] of stores.revisions.entries()) {
    if (!isPlainRecord(row) ||
        !hasExactKeys(row, ["namespace", "collection", "scopeId", "revision"]) ||
        row.namespace !== namespace ||
        !isText(row.collection, 256) ||
        !isText(row.scopeId, 512) ||
        !Number.isSafeInteger(row.revision) ||
        Number(row.revision) < 0) {
      throw validation("stores.revisions[" + index + "]", "IndexedDB revision row is invalid or belongs to another namespace.");
    }
  }
  const batchKeys = new Set<string>();
  const batchIds = new Set<string>();
  for (const [index, row] of stores.batchRecords.entries()) {
    if (!isPlainRecord(row) ||
        !hasExactKeys(row, ["namespace", "collection", "scopeId", "idempotencyKey", "batchId", "requestFingerprint", "payloadJson"]) ||
        row.namespace !== namespace ||
        !isText(row.collection, 256) ||
        !isText(row.scopeId, 512) ||
        !isText(row.idempotencyKey, 256) ||
        !isText(row.batchId, 512) ||
        !isText(row.requestFingerprint, MAX_BACKUP_BYTES) ||
        !isText(row.payloadJson, MAX_BACKUP_BYTES)) {
      throw validation("stores.batchRecords[" + index + "]", "IndexedDB batch record is invalid or belongs to another namespace.");
    }
    const key = JSON.stringify([row.collection, row.scopeId, row.idempotencyKey]);
    const batchIdKey = JSON.stringify([row.collection, row.scopeId, row.batchId]);
    if (batchKeys.has(key) || batchIds.has(batchIdKey)) {
      throw validation("stores.batchRecords[" + index + "]", "IndexedDB backup contains duplicate batch identities.");
    }
    batchKeys.add(key);
    batchIds.add(batchIdKey);
    decodeIndexedDBSnapshot(row.payloadJson);
  }
  const postingKeys = new Set<string>();
  for (const [index, row] of stores.generalLedgerPostings.entries()) {
    if (!isPlainRecord(row) ||
        !hasExactKeys(row, ["namespace", "bookId", "journalId", "journalLineId", "accountingPeriodId", "accountId", "accountingDate", "lineNumber", "payloadJson"]) ||
        row.namespace !== namespace ||
        !isText(row.bookId, 512) ||
        !isText(row.journalId, 512) ||
        !isText(row.journalLineId, 512) ||
        !isText(row.accountingPeriodId, 512) ||
        !isText(row.accountId, 512) ||
        !isText(row.accountingDate, 32) ||
        !Number.isSafeInteger(row.lineNumber) ||
        Number(row.lineNumber) < 1 ||
        !isText(row.payloadJson, MAX_BACKUP_BYTES)) {
      throw validation("stores.generalLedgerPostings[" + index + "]", "IndexedDB General Ledger posting row is invalid or belongs to another namespace.");
    }
    const key = JSON.stringify([row.bookId, row.journalId, row.journalLineId]);
    if (postingKeys.has(key)) {
      throw validation("stores.generalLedgerPostings[" + index + "]", "IndexedDB backup contains duplicate General Ledger source identities.");
    }
    postingKeys.add(key);
    const posting = decodeIndexedDBSnapshot(row.payloadJson) as Record<string, unknown>;
    if (posting.bookId !== row.bookId ||
        posting.journalId !== row.journalId ||
        posting.journalLineId !== row.journalLineId ||
        posting.accountingPeriodId !== row.accountingPeriodId ||
        posting.accountId !== row.accountId ||
        posting.accountingDate !== row.accountingDate ||
        posting.lineNumber !== row.lineNumber) {
      throw validation("stores.generalLedgerPostings[" + index + "]", "IndexedDB General Ledger payload does not match its indexed row identity.");
    }
  }

  const snapshotHeads = new Map<string, IndexedDBDomainSnapshotRow>();
  for (const row of stores.domainSnapshots) {
    const key = JSON.stringify([row.collection, row.scopeId, row.recordId]);
    const previous = snapshotHeads.get(key);
    if (previous === undefined || row.version > previous.version) snapshotHeads.set(key, row);
  }
  const seenHeads = new Set<string>();
  for (const [index, row] of stores.domainHeads.entries()) {
    const key = JSON.stringify([row.collection, row.scopeId, row.recordId]);
    const latest = snapshotHeads.get(key);
    if (seenHeads.has(key) ||
        latest === undefined ||
        latest.version !== row.version ||
        latest.payloadJson !== row.payloadJson ||
        latest.status !== row.status ||
        latest.accountingPeriodId !== row.accountingPeriodId ||
        latest.accountingDate !== row.accountingDate ||
        latest.accountId !== row.accountId ||
        latest.lineNumber !== row.lineNumber) {
      throw validation("stores.domainHeads[" + index + "]", "Domain head must exactly match the latest immutable snapshot row.");
    }
    seenHeads.add(key);
  }
  if (seenHeads.size !== snapshotHeads.size) {
    throw validation("stores.domainHeads", "Every immutable domain snapshot chain must have exactly one current head.");
  }

  let estimatedBytes = 512;
  const allRows: readonly unknown[] = [
    ...stores.snapshots,
    ...stores.domainSnapshots,
    ...stores.domainHeads,
    ...stores.revisions,
    ...stores.batchRecords,
    ...stores.generalLedgerPostings,
  ];
  for (const row of allRows) {
    const json = JSON.stringify(row);
    if (typeof json !== "string") throw validation("payload", "IndexedDB backup row is not serializable.");
    estimatedBytes += byteLength(json) + 1;
    if (estimatedBytes > MAX_BACKUP_BYTES) {
      throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte limit.");
    }
  }
  if (byteLength(canonicalJson(payload)) > MAX_BACKUP_BYTES) {
    throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte limit.");
  }
}

function validateSnapshotRow(row: unknown, namespace: string, path: string): asserts row is IndexedDBSnapshotRow {
  if (!isPlainRecord(row) ||
      !hasExactKeys(row, ["namespace", "collection", "snapshotId", "version", "payloadJson", "createdAt"]) ||
      row.namespace !== namespace ||
      !isText(row.collection, 256) ||
      !isText(row.snapshotId, 512) ||
      !Number.isSafeInteger(row.version) ||
      Number(row.version) < 1 ||
      !isText(row.payloadJson, MAX_BACKUP_BYTES) ||
      !isText(row.createdAt, 64) ||
      Number.isNaN(Date.parse(row.createdAt))) {
    throw validation(path, "IndexedDB snapshot row is invalid or belongs to another namespace.");
  }
  decodeIndexedDBSnapshot(row.payloadJson);
}

function validateDomainSnapshotRow(
  row: unknown,
  namespace: string,
  path: string,
): asserts row is IndexedDBDomainSnapshotRow {
  if (!isPlainRecord(row) ||
      !hasAllowedKeys(
        row,
        ["namespace", "collection", "scopeId", "recordId", "version", "payloadJson"],
        ["status", "accountingPeriodId", "accountingDate", "accountId", "lineNumber"],
      ) ||
      row.namespace !== namespace ||
      !isText(row.collection, 256) ||
      !isText(row.scopeId, 512) ||
      !isText(row.recordId, 512) ||
      !Number.isSafeInteger(row.version) ||
      Number(row.version) < 1 ||
      !isText(row.payloadJson, MAX_BACKUP_BYTES) ||
      (row.status !== undefined && !isText(row.status, 128)) ||
      (row.accountingPeriodId !== undefined && !isText(row.accountingPeriodId, 512)) ||
      (row.accountingDate !== undefined && !isText(row.accountingDate, 32)) ||
      (row.accountId !== undefined && !isText(row.accountId, 512)) ||
      (row.lineNumber !== undefined && (!Number.isSafeInteger(row.lineNumber) || Number(row.lineNumber) < 1))) {
    throw validation(path, "IndexedDB domain snapshot row is invalid or belongs to another namespace.");
  }
  decodeIndexedDBSnapshot(row.payloadJson);
}

async function calculatePayloadDigest(payload: IndexedDBNamespaceBackupPayload): Promise<string> {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi === undefined || cryptoApi.subtle === undefined) {
    throw validation("crypto", "Web Crypto SHA-256 is required to create or restore IndexedDB backups.");
  }
  const bytes = new TextEncoder().encode(canonicalJson(payload));
  if (bytes.byteLength > MAX_BACKUP_BYTES) {
    throw validation("payload", "IndexedDB namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte limit.");
  }
  const digest = await cryptoApi.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortJsonValue(value, 0, new WeakSet<object>()));
}

function sortJsonValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (depth > 64) throw validation("payload", "IndexedDB backup exceeds the maximum nesting depth.");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw validation("payload", "IndexedDB backup contains a non-finite number.");
    return value;
  }
  if (typeof value !== "object") throw validation("payload", "IndexedDB backup contains a non-JSON value.");
  if (seen.has(value)) throw validation("payload", "IndexedDB backup contains cyclic data.");
  seen.add(value);
  let result: unknown;
  if (Array.isArray(value)) result = value.map((item) => sortJsonValue(item, depth + 1, seen));
  else {
    if (!isPlainRecord(value)) throw validation("payload", "IndexedDB backup contains a non-plain record.");
    result = Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, sortJsonValue(value[key], depth + 1, seen)]),
    );
  }
  seen.delete(value);
  return result;
}

function hasExactKeys(
  value: Record<string, unknown>,
  required: readonly string[],
): boolean {
  return Object.keys(value).length === required.length &&
    required.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function hasAllowedKeys(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
): boolean {
  const allowed = new Set([...required, ...optional]);
  return required.every((key) => Object.prototype.hasOwnProperty.call(value, key)) &&
    Object.keys(value).every((key) => allowed.has(key));
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function validateText(value: string, path: string, maxLength: number): void {
  if (!isText(value, maxLength) || value.trim().length === 0) {
    throw new AccountingPersistenceValidationError([{
      code: "invalid-value",
      path,
      message: "Value must be a non-empty string no longer than " + maxLength + " characters.",
    }]);
  }
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function validation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{ code: "invalid-value", path, message }]);
}

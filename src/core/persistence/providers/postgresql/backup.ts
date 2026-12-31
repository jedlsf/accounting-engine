import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import type { PersistenceBackup } from "../../types.js";
import type { PostgreSQLDatabase, PostgreSQLTransaction } from "./database.js";
import { POSTGRESQL_PERSISTENCE_MIGRATIONS, applyPostgreSQLMigrations, calculatePostgreSQLMigrationChecksum } from "./migrations.js";
import { decodePostgreSQLSnapshot } from "./serialization.js";

const BACKUP_FORMAT = "majikah-postgresql-namespace-backup";
const BACKUP_FORMAT_VERSION = 1;
const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
const MAX_BACKUP_ROWS = 250_000;

interface PostgreSQLMigrationBackupRow {
  readonly version: number;
  readonly migration_id: string;
  readonly checksum: string;
}

interface PostgreSQLSnapshotBackupRow {
  readonly namespace: string;
  readonly collection: string;
  readonly snapshot_id: string;
  readonly version: number;
  readonly payload_json: string;
  readonly created_at: string;
}

interface PostgreSQLDomainSnapshotBackupRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scope_id: string;
  readonly record_id: string;
  readonly version: number;
  readonly status: string | null;
  readonly accounting_period_id: string | null;
  readonly accounting_date: string | null;
  readonly account_id: string | null;
  readonly line_number: number | null;
  readonly payload_json: string;
  readonly created_at: string;
}

interface PostgreSQLRevisionBackupRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scope_id: string;
  readonly revision: number;
}

interface PostgreSQLBatchBackupRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scope_id: string;
  readonly idempotency_key: string;
  readonly batch_id: string;
  readonly request_fingerprint: string;
  readonly payload_json: string;
  readonly created_at: string;
}

interface PostgreSQLLedgerPostingBackupRow {
  readonly namespace: string;
  readonly book_id: string;
  readonly journal_id: string;
  readonly journal_line_id: string;
  readonly accounting_period_id: string;
  readonly account_id: string;
  readonly accounting_date: string;
  readonly line_number: number;
  readonly payload_json: string;
}

interface PostgreSQLLedgerDimensionBackupRow {
  readonly namespace: string;
  readonly book_id: string;
  readonly journal_id: string;
  readonly journal_line_id: string;
  readonly dimension_id: string;
  readonly value_code: string;
}

interface PostgreSQLNamespaceBackupPayload {
  readonly format: typeof BACKUP_FORMAT;
  readonly version: typeof BACKUP_FORMAT_VERSION;
  readonly namespace: string;
  readonly migrations: readonly PostgreSQLMigrationBackupRow[];
  readonly snapshots: readonly PostgreSQLSnapshotBackupRow[];
  readonly domainSnapshots: readonly PostgreSQLDomainSnapshotBackupRow[];
  readonly revisions: readonly PostgreSQLRevisionBackupRow[];
  readonly batchRecords: readonly PostgreSQLBatchBackupRow[];
  readonly generalLedgerPostings: readonly PostgreSQLLedgerPostingBackupRow[];
  readonly generalLedgerDimensions: readonly PostgreSQLLedgerDimensionBackupRow[];
}

interface PostgreSQLBackupOptions {
  readonly namespace: string;
  readonly adapterId: string;
}

/**
 * Creates a consistent logical backup of one PostgreSQL adapter namespace.
 *
 * The returned envelope contains provider-owned rows, applied migration metadata,
 * and a SHA-256 digest over the canonical payload. This is a logical export, not
 * a byte-for-byte copy of the PostgreSQL database file or its WAL.
 */
export async function createPostgreSQLNamespaceBackup(
  database: PostgreSQLDatabase,
  options: PostgreSQLBackupOptions,
): Promise<PersistenceBackup> {
  validateNamespace(options.namespace);
  validateText(options.adapterId, "adapterId", 128);
  await applyPostgreSQLMigrations(database);

  return database.transaction(async (transaction) => {
    const payload = await readNamespacePayload(transaction, options.namespace);
    const canonical = canonicalJson(payload);
    const payloadBytes = Buffer.byteLength(canonical, "utf8");
    if (payloadBytes > MAX_BACKUP_BYTES) {
      throw persistenceValidation(
        "backup",
        "The namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte limit.",
      );
    }
    const rowCount = countPayloadRows(payload);
    if (rowCount > MAX_BACKUP_ROWS) {
      throw persistenceValidation(
        "backup",
        "The namespace backup exceeds the " + MAX_BACKUP_ROWS + "-row limit.",
      );
    }

    const currentVersion = POSTGRESQL_PERSISTENCE_MIGRATIONS[POSTGRESQL_PERSISTENCE_MIGRATIONS.length - 1]?.version ?? 0;
    return Object.freeze({
      format: "majikah-accounting-backup",
      formatVersion: 1,
      sourceProvider: "postgresql",
      sourceAdapterId: options.adapterId,
      namespace: options.namespace,
      schemaVersion: currentVersion,
      createdAt: new Date().toISOString(),
      sha256: createHash("sha256").update(canonical, "utf8").digest("hex"),
      payload,
    });
  }, { mode: "deferred" });
}

/**
 * Restores a verified namespace backup atomically.
 *
 * Restore replaces only the target namespace. Other namespaces and the database
 * migration ledger are left untouched. The backup schema must exactly match this
 * provider version; unsupported forward/backward schema conversion fails closed.
 */
export async function restorePostgreSQLNamespaceBackup(
  database: PostgreSQLDatabase,
  backup: PersistenceBackup,
  targetNamespace: string,
): Promise<void> {
  validateNamespace(targetNamespace);
  const payload = validateBackupEnvelope(backup, targetNamespace);
  const migration = await applyPostgreSQLMigrations(database);
  const currentSchemaVersion = POSTGRESQL_PERSISTENCE_MIGRATIONS[POSTGRESQL_PERSISTENCE_MIGRATIONS.length - 1]?.version ?? 0;
  if (migration.currentVersion !== currentSchemaVersion || backup.schemaVersion !== currentSchemaVersion) {
    throw new AccountingPersistenceConflictError(
      "The PostgreSQL backup schema version does not match the initialized provider schema.",
      { backupSchemaVersion: backup.schemaVersion, currentSchemaVersion: migration.currentVersion },
    );
  }

  await database.transaction(async (transaction) => {
    await deleteNamespaceRows(transaction, targetNamespace);
    await insertNamespaceRows(transaction, payload);
  }, { mode: "immediate" });
}

async function readNamespacePayload(
  transaction: PostgreSQLTransaction,
  namespace: string,
): Promise<PostgreSQLNamespaceBackupPayload> {
  const migrations = await transaction.all<PostgreSQLMigrationBackupRow>(
    "SELECT version, migration_id, checksum FROM accounting_engine_schema_migrations ORDER BY version ASC",
  );
  const payloadSize = await transaction.get<{ readonly total_bytes: number }>(
    "SELECT CAST((" +
      "(SELECT COALESCE(SUM(OCTET_LENGTH(convert_to(payload_json, 'UTF8'))), 0) FROM accounting_engine_snapshots WHERE namespace = ?) + " +
      "(SELECT COALESCE(SUM(OCTET_LENGTH(convert_to(payload_json, 'UTF8'))), 0) FROM accounting_engine_domain_snapshots WHERE namespace = ?) + " +
      "(SELECT COALESCE(SUM(OCTET_LENGTH(convert_to(payload_json, 'UTF8'))), 0) FROM accounting_engine_batch_records WHERE namespace = ?) + " +
      "(SELECT COALESCE(SUM(OCTET_LENGTH(convert_to(request_fingerprint, 'UTF8'))), 0) FROM accounting_engine_batch_records WHERE namespace = ?) + " +
      "(SELECT COALESCE(SUM(OCTET_LENGTH(convert_to(payload_json, 'UTF8'))), 0) FROM accounting_engine_general_ledger_postings WHERE namespace = ?) " +
      ") AS INTEGER) AS total_bytes",
    [namespace, namespace, namespace, namespace, namespace],
  );
  if (payloadSize === undefined || !Number.isSafeInteger(payloadSize.total_bytes) ||
      payloadSize.total_bytes < 0 || payloadSize.total_bytes > MAX_BACKUP_BYTES) {
    throw persistenceValidation("backup", "The namespace backup exceeds the " + MAX_BACKUP_BYTES + "-byte payload limit.");
  }
  let remainingRows = MAX_BACKUP_ROWS;
  const readBoundedRows = async <T>(query: string): Promise<readonly T[]> => {
    const rows = await transaction.all<T>(query + " LIMIT " + String(remainingRows + 1), [namespace]);
    if (rows.length > remainingRows) {
      throw persistenceValidation("backup", "The namespace backup exceeds the " + MAX_BACKUP_ROWS + "-row limit.");
    }
    remainingRows -= rows.length;
    return rows;
  };
  const snapshots = await readBoundedRows<PostgreSQLSnapshotBackupRow>(
    "SELECT namespace, collection, snapshot_id, version, payload_json, created_at FROM accounting_engine_snapshots WHERE namespace = ? ORDER BY collection, snapshot_id, version",
  );
  const domainSnapshots = await readBoundedRows<PostgreSQLDomainSnapshotBackupRow>(
    "SELECT namespace, collection, scope_id, record_id, version, status, accounting_period_id, accounting_date, account_id, line_number, payload_json, created_at FROM accounting_engine_domain_snapshots WHERE namespace = ? ORDER BY collection, scope_id, record_id, version",
  );
  const revisions = await readBoundedRows<PostgreSQLRevisionBackupRow>(
    "SELECT namespace, collection, scope_id, revision FROM accounting_engine_revisions WHERE namespace = ? ORDER BY collection, scope_id",
  );
  const batchRecords = await readBoundedRows<PostgreSQLBatchBackupRow>(
    "SELECT namespace, collection, scope_id, idempotency_key, batch_id, request_fingerprint, payload_json, created_at FROM accounting_engine_batch_records WHERE namespace = ? ORDER BY collection, scope_id, idempotency_key",
  );
  const generalLedgerPostings = await readBoundedRows<PostgreSQLLedgerPostingBackupRow>(
    "SELECT namespace, book_id, journal_id, journal_line_id, accounting_period_id, account_id, accounting_date, line_number, payload_json FROM accounting_engine_general_ledger_postings WHERE namespace = ? ORDER BY book_id, accounting_date, journal_id, line_number, journal_line_id",
  );
  const generalLedgerDimensions = await readBoundedRows<PostgreSQLLedgerDimensionBackupRow>(
    "SELECT namespace, book_id, journal_id, journal_line_id, dimension_id, value_code FROM accounting_engine_general_ledger_dimensions WHERE namespace = ? ORDER BY book_id, journal_id, journal_line_id, dimension_id, value_code",
  );

  const payload: PostgreSQLNamespaceBackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_FORMAT_VERSION,
    namespace,
    migrations: migrations.map((row) => ({ ...row })),
    snapshots: snapshots.map((row) => ({ ...row })),
    domainSnapshots: domainSnapshots.map((row) => ({ ...row })),
    revisions: revisions.map((row) => ({ ...row })),
    batchRecords: batchRecords.map((row) => ({ ...row })),
    generalLedgerPostings: generalLedgerPostings.map((row) => ({ ...row })),
    generalLedgerDimensions: generalLedgerDimensions.map((row) => ({ ...row })),
  };
  validatePayload(payload, namespace);
  return Object.freeze({
    ...payload,
    migrations: Object.freeze(payload.migrations.map((row) => Object.freeze(row))),
    snapshots: Object.freeze(payload.snapshots.map((row) => Object.freeze(row))),
    domainSnapshots: Object.freeze(payload.domainSnapshots.map((row) => Object.freeze(row))),
    revisions: Object.freeze(payload.revisions.map((row) => Object.freeze(row))),
    batchRecords: Object.freeze(payload.batchRecords.map((row) => Object.freeze(row))),
    generalLedgerPostings: Object.freeze(payload.generalLedgerPostings.map((row) => Object.freeze(row))),
    generalLedgerDimensions: Object.freeze(payload.generalLedgerDimensions.map((row) => Object.freeze(row))),
  });
}

function validateBackupEnvelope(
  backup: PersistenceBackup,
  targetNamespace: string,
): PostgreSQLNamespaceBackupPayload {
  if (backup === null || typeof backup !== "object" || Array.isArray(backup)) {
    throw persistenceValidation("backup", "The PostgreSQL backup envelope must be an object.");
  }
  assertExactKeys(backup as unknown as Record<string, unknown>, [
    "format",
    "formatVersion",
    "sourceProvider",
    "sourceAdapterId",
    "namespace",
    "schemaVersion",
    "createdAt",
    "sha256",
    "payload",
  ], "backup");
  if (backup.format !== "majikah-accounting-backup" || backup.formatVersion !== 1) {
    throw persistenceValidation("backup.format", "The PostgreSQL backup format or envelope version is unsupported.");
  }
  if (backup.sourceProvider !== "postgresql") {
    throw persistenceValidation("backup.sourceProvider", "The backup was not created by the PostgreSQL provider.");
  }
  if (typeof backup.sourceAdapterId !== "string" || backup.sourceAdapterId.length === 0 || backup.sourceAdapterId.length > 128) {
    throw persistenceValidation("backup.sourceAdapterId", "The PostgreSQL backup adapter identifier is invalid.");
  }
  if (backup.namespace !== targetNamespace) {
    throw persistenceValidation("backup.namespace", "The PostgreSQL backup namespace does not match the exact target namespace.");
  }
  if (!Number.isSafeInteger(backup.schemaVersion) || backup.schemaVersion < 1) {
    throw persistenceValidation("backup.schemaVersion", "The PostgreSQL backup schema version is invalid.");
  }
  if (typeof backup.createdAt !== "string" || Number.isNaN(Date.parse(backup.createdAt))) {
    throw persistenceValidation("backup.createdAt", "The PostgreSQL backup creation timestamp is invalid.");
  }
  if (typeof backup.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(backup.sha256)) {
    throw persistenceValidation("backup.sha256", "The PostgreSQL backup checksum is not a 64-character lowercase hexadecimal digest.");
  }
  const payload = validatePayload(backup.payload, targetNamespace);
  const canonical = canonicalJson(payload);
  if (Buffer.byteLength(canonical, "utf8") > MAX_BACKUP_BYTES) {
    throw persistenceValidation("backup", "The PostgreSQL backup payload exceeds the supported byte limit.");
  }
  if (countPayloadRows(payload) > MAX_BACKUP_ROWS) {
    throw persistenceValidation("backup", "The PostgreSQL backup payload exceeds the supported row limit.");
  }
  const actualChecksum = createHash("sha256").update(canonical, "utf8").digest("hex");
  if (actualChecksum !== backup.sha256) {
    throw persistenceValidation("backup.sha256", "The PostgreSQL backup payload checksum does not match its envelope.");
  }
  const expectedSchemaVersion = POSTGRESQL_PERSISTENCE_MIGRATIONS[POSTGRESQL_PERSISTENCE_MIGRATIONS.length - 1]?.version ?? 0;
  if (backup.schemaVersion !== expectedSchemaVersion) {
    throw new AccountingPersistenceConflictError(
      "The PostgreSQL backup was created with an unsupported schema version.",
      { backupSchemaVersion: backup.schemaVersion, supportedSchemaVersion: expectedSchemaVersion },
    );
  }

  // Detach the validated data from the caller before the following async migration
  // and restore transaction; a mutable input object must not create a TOCTOU gap.
  const detachedValue: unknown = JSON.parse(canonical);
  return validatePayload(detachedValue, targetNamespace);
}

function validatePayload(value: unknown, expectedNamespace: string): PostgreSQLNamespaceBackupPayload {
  assertExactKeys(value, [
    "format",
    "version",
    "namespace",
    "migrations",
    "snapshots",
    "domainSnapshots",
    "revisions",
    "batchRecords",
    "generalLedgerPostings",
    "generalLedgerDimensions",
  ], "payload");
  const record = value as Record<string, unknown>;
  if (record.format !== BACKUP_FORMAT || record.version !== BACKUP_FORMAT_VERSION ||
      record.namespace !== expectedNamespace) {
    throw persistenceValidation("backup.payload", "The PostgreSQL backup payload format, version, or namespace is invalid.");
  }
  const migrations = readArray<PostgreSQLMigrationBackupRow>(record.migrations, "payload.migrations");
  const snapshots = readArray<PostgreSQLSnapshotBackupRow>(record.snapshots, "payload.snapshots");
  const domainSnapshots = readArray<PostgreSQLDomainSnapshotBackupRow>(record.domainSnapshots, "payload.domainSnapshots");
  const revisions = readArray<PostgreSQLRevisionBackupRow>(record.revisions, "payload.revisions");
  const batchRecords = readArray<PostgreSQLBatchBackupRow>(record.batchRecords, "payload.batchRecords");
  const generalLedgerPostings = readArray<PostgreSQLLedgerPostingBackupRow>(record.generalLedgerPostings, "payload.generalLedgerPostings");
  const generalLedgerDimensions = readArray<PostgreSQLLedgerDimensionBackupRow>(record.generalLedgerDimensions, "payload.generalLedgerDimensions");

  validateMigrationRows(migrations);
  for (const [index, row] of snapshots.entries()) validateSnapshotRow(row, expectedNamespace, "payload.snapshots[" + index + "]");
  for (const [index, row] of domainSnapshots.entries()) validateDomainSnapshotRow(row, expectedNamespace, "payload.domainSnapshots[" + index + "]");
  for (const [index, row] of revisions.entries()) validateRevisionRow(row, expectedNamespace, "payload.revisions[" + index + "]");
  for (const [index, row] of batchRecords.entries()) validateBatchRow(row, expectedNamespace, "payload.batchRecords[" + index + "]");
  for (const [index, row] of generalLedgerPostings.entries()) validateLedgerPostingRow(row, expectedNamespace, "payload.generalLedgerPostings[" + index + "]");
  for (const [index, row] of generalLedgerDimensions.entries()) validateLedgerDimensionRow(row, expectedNamespace, "payload.generalLedgerDimensions[" + index + "]");

  const payload: PostgreSQLNamespaceBackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_FORMAT_VERSION,
    namespace: expectedNamespace,
    migrations,
    snapshots,
    domainSnapshots,
    revisions,
    batchRecords,
    generalLedgerPostings,
    generalLedgerDimensions,
  };
  if (countPayloadRows(payload) > MAX_BACKUP_ROWS) {
    throw persistenceValidation("backup.payload", "The PostgreSQL backup exceeds the supported row limit.");
  }
  return payload;
}

function validateMigrationRows(rows: readonly PostgreSQLMigrationBackupRow[]): void {
  if (rows.length !== POSTGRESQL_PERSISTENCE_MIGRATIONS.length) {
    throw persistenceValidation("backup.payload.migrations", "The PostgreSQL backup must include the complete migration ledger.");
  }
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const migration = POSTGRESQL_PERSISTENCE_MIGRATIONS[index];
    if (row === undefined || migration === undefined) {
      throw persistenceValidation("backup.payload.migrations", "The PostgreSQL backup migration ledger is incomplete.");
    }
    assertExactKeys(row, ["version", "migration_id", "checksum"], "backup.payload.migrations[" + index + "]");
    validateInteger(row.version, "backup.payload.migrations[" + index + "].version", 1);
    validateText(row.migration_id, "backup.payload.migrations[" + index + "].migration_id", 128);
    validateHex(row.checksum, "backup.payload.migrations[" + index + "].checksum");
    const expectedChecksum = calculatePostgreSQLMigrationChecksum(migration);
    if (row.version !== migration.version || row.migration_id !== migration.id || row.checksum !== expectedChecksum) {
      throw new AccountingPersistenceConflictError(
        "The PostgreSQL backup migration history does not match the installed provider migrations.",
        { version: row.version, migrationId: row.migration_id },
      );
    }
  }
}

function validateSnapshotRow(row: PostgreSQLSnapshotBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, ["namespace", "collection", "snapshot_id", "version", "payload_json", "created_at"], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.collection, path + ".collection", 256);
  validateText(row.snapshot_id, path + ".snapshot_id", 256);
  validateInteger(row.version, path + ".version", 1);
  validatePayloadJson(row.payload_json, path + ".payload_json");
  validateTimestamp(row.created_at, path + ".created_at");
}

function validateDomainSnapshotRow(row: PostgreSQLDomainSnapshotBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, [
    "namespace", "collection", "scope_id", "record_id", "version", "status",
    "accounting_period_id", "accounting_date", "account_id", "line_number", "payload_json", "created_at",
  ], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.collection, path + ".collection", 128);
  validateText(row.scope_id, path + ".scope_id", 1024);
  validateText(row.record_id, path + ".record_id", 256);
  validateInteger(row.version, path + ".version", 1);
  validateNullableText(row.status, path + ".status", 128);
  validateNullableText(row.accounting_period_id, path + ".accounting_period_id", 256);
  validateNullableText(row.accounting_date, path + ".accounting_date", 64);
  validateNullableText(row.account_id, path + ".account_id", 256);
  if (row.line_number !== null) validateInteger(row.line_number, path + ".line_number", 1);
  validatePayloadJson(row.payload_json, path + ".payload_json");
  validateTimestamp(row.created_at, path + ".created_at");
}

function validateRevisionRow(row: PostgreSQLRevisionBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, ["namespace", "collection", "scope_id", "revision"], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.collection, path + ".collection", 128);
  validateText(row.scope_id, path + ".scope_id", 1024);
  validateInteger(row.revision, path + ".revision", 0);
}

function validateBatchRow(row: PostgreSQLBatchBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, [
    "namespace", "collection", "scope_id", "idempotency_key", "batch_id",
    "request_fingerprint", "payload_json", "created_at",
  ], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.collection, path + ".collection", 128);
  validateText(row.scope_id, path + ".scope_id", 1024);
  validateText(row.idempotency_key, path + ".idempotency_key", 512);
  validateText(row.batch_id, path + ".batch_id", 512);
  // The journal contract stores the full canonical JSON request, not a short digest.
  validateText(row.request_fingerprint, path + ".request_fingerprint", MAX_BACKUP_BYTES);
  validatePayloadJson(row.payload_json, path + ".payload_json");
  validateTimestamp(row.created_at, path + ".created_at");
}

function validateLedgerPostingRow(row: PostgreSQLLedgerPostingBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, [
    "namespace", "book_id", "journal_id", "journal_line_id", "accounting_period_id",
    "account_id", "accounting_date", "line_number", "payload_json",
  ], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.book_id, path + ".book_id", 256);
  validateText(row.journal_id, path + ".journal_id", 256);
  validateText(row.journal_line_id, path + ".journal_line_id", 256);
  validateText(row.accounting_period_id, path + ".accounting_period_id", 256);
  validateText(row.account_id, path + ".account_id", 256);
  validateText(row.accounting_date, path + ".accounting_date", 64);
  validateInteger(row.line_number, path + ".line_number", 1);
  validatePayloadJson(row.payload_json, path + ".payload_json");
}

function validateLedgerDimensionRow(row: PostgreSQLLedgerDimensionBackupRow, namespace: string, path: string): void {
  assertExactKeys(row, [
    "namespace", "book_id", "journal_id", "journal_line_id", "dimension_id", "value_code",
  ], path);
  validateNamespaceField(row.namespace, namespace, path + ".namespace");
  validateText(row.book_id, path + ".book_id", 256);
  validateText(row.journal_id, path + ".journal_id", 256);
  validateText(row.journal_line_id, path + ".journal_line_id", 256);
  validateText(row.dimension_id, path + ".dimension_id", 256);
  validateText(row.value_code, path + ".value_code", 512);
}

async function deleteNamespaceRows(transaction: PostgreSQLTransaction, namespace: string): Promise<void> {
  await transaction.run("DELETE FROM accounting_engine_general_ledger_dimensions WHERE namespace = ?", [namespace]);
  await transaction.run("DELETE FROM accounting_engine_general_ledger_postings WHERE namespace = ?", [namespace]);
  await transaction.run("DELETE FROM accounting_engine_batch_records WHERE namespace = ?", [namespace]);
  await transaction.run("DELETE FROM accounting_engine_revisions WHERE namespace = ?", [namespace]);
  await transaction.run("DELETE FROM accounting_engine_domain_snapshots WHERE namespace = ?", [namespace]);
  await transaction.run("DELETE FROM accounting_engine_snapshots WHERE namespace = ?", [namespace]);
}

async function insertNamespaceRows(
  transaction: PostgreSQLTransaction,
  payload: PostgreSQLNamespaceBackupPayload,
): Promise<void> {
  for (const row of payload.snapshots) {
    await transaction.run(
      "INSERT INTO accounting_engine_snapshots (namespace, collection, snapshot_id, version, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [row.namespace, row.collection, row.snapshot_id, row.version, row.payload_json, row.created_at],
    );
  }
  for (const row of payload.domainSnapshots) {
    await transaction.run(
      "INSERT INTO accounting_engine_domain_snapshots (namespace, collection, scope_id, record_id, version, status, accounting_period_id, accounting_date, account_id, line_number, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [row.namespace, row.collection, row.scope_id, row.record_id, row.version, row.status, row.accounting_period_id, row.accounting_date, row.account_id, row.line_number, row.payload_json, row.created_at],
    );
  }
  for (const row of payload.revisions) {
    await transaction.run(
      "INSERT INTO accounting_engine_revisions (namespace, collection, scope_id, revision) VALUES (?, ?, ?, ?)",
      [row.namespace, row.collection, row.scope_id, row.revision],
    );
  }
  for (const row of payload.batchRecords) {
    await transaction.run(
      "INSERT INTO accounting_engine_batch_records (namespace, collection, scope_id, idempotency_key, batch_id, request_fingerprint, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [row.namespace, row.collection, row.scope_id, row.idempotency_key, row.batch_id, row.request_fingerprint, row.payload_json, row.created_at],
    );
  }
  for (const row of payload.generalLedgerPostings) {
    await transaction.run(
      "INSERT INTO accounting_engine_general_ledger_postings (namespace, book_id, journal_id, journal_line_id, accounting_period_id, account_id, accounting_date, line_number, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [row.namespace, row.book_id, row.journal_id, row.journal_line_id, row.accounting_period_id, row.account_id, row.accounting_date, row.line_number, row.payload_json],
    );
  }
  for (const row of payload.generalLedgerDimensions) {
    await transaction.run(
      "INSERT INTO accounting_engine_general_ledger_dimensions (namespace, book_id, journal_id, journal_line_id, dimension_id, value_code) VALUES (?, ?, ?, ?, ?, ?)",
      [row.namespace, row.book_id, row.journal_id, row.journal_line_id, row.dimension_id, row.value_code],
    );
  }
}

function countPayloadRows(payload: PostgreSQLNamespaceBackupPayload): number {
  return payload.snapshots.length +
    payload.domainSnapshots.length +
    payload.revisions.length +
    payload.batchRecords.length +
    payload.generalLedgerPostings.length +
    payload.generalLedgerDimensions.length;
}

function canonicalJson(value: unknown): string {
  const serialized = JSON.stringify(sortKeys(value));
  if (serialized === undefined) throw persistenceValidation("backup.payload", "The PostgreSQL backup payload cannot be serialized.");
  return serialized;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(record).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    ).map(([key, item]) => [key, sortKeys(item)]));
  }
  return value;
}

function assertExactKeys(value: unknown, keys: readonly string[], path: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw persistenceValidation(path, "The PostgreSQL backup contains an invalid record.");
  }
  const actual = Object.keys(value as Record<string, unknown>).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw persistenceValidation(path, "The PostgreSQL backup record contains missing or unexpected fields.");
  }
}

function readArray<T>(value: unknown, path: string): readonly T[] {
  if (!Array.isArray(value) || value.length > MAX_BACKUP_ROWS) {
    throw persistenceValidation(path, "The PostgreSQL backup field must be an array within the supported row limit.");
  }
  return value as readonly T[];
}

function validatePayloadJson(value: string, path: string): void {
  validateText(value, path, 2 * 1024 * 1024);
  decodePostgreSQLSnapshot(value);
}

function validateNamespaceField(value: string, expected: string, path: string): void {
  validateNamespace(value);
  if (value !== expected) throw persistenceValidation(path, "A backup row belongs to a different namespace.");
}

function validateNamespace(value: string): void {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 128) {
    throw persistenceValidation("namespace", "A PostgreSQL namespace must contain between 1 and 128 characters.");
  }
}

function validateText(value: string, path: string, maximumLength: number): void {
  if (typeof value !== "string" || value.length === 0 || value.length > maximumLength) {
    throw persistenceValidation(path, "The PostgreSQL backup field must be a non-empty bounded string.");
  }
}

function validateNullableText(value: string | null, path: string, maximumLength: number): void {
  if (value !== null) validateText(value, path, maximumLength);
}

function validateInteger(value: number, path: string, minimum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw persistenceValidation(path, "The PostgreSQL backup field must be a safe integer within its supported range.");
  }
}

function validateTimestamp(value: string, path: string): void {
  validateText(value, path, 64);
  if (Number.isNaN(Date.parse(value))) throw persistenceValidation(path, "The PostgreSQL backup timestamp is invalid.");
}

function validateHex(value: string, path: string): void {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
    throw persistenceValidation(path, "The PostgreSQL migration checksum must be a 64-character lowercase hexadecimal digest.");
  }
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{
    code: "invalid-value",
    path,
    message,
  }]);
}

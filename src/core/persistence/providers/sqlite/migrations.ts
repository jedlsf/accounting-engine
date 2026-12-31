import { createHash } from "node:crypto";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PersistenceMigrationResult } from "../../types.js";
import type { SQLiteDatabase, SQLiteTransaction } from "./database.js";
import {
  SQLITE_PERSISTENCE_ACCOUNTING_SCHEMA,
  SQLITE_PERSISTENCE_MIGRATION_SCHEMA,
  SQLITE_PERSISTENCE_SNAPSHOT_SCHEMA,
} from "./schema.js";

/** One immutable, ordered SQLite schema migration. */
export interface SQLiteMigration {
  readonly version: number;
  readonly id: string;
  /** Static SQL statements executed in order in one IMMEDIATE transaction. */
  readonly statements: readonly string[];
}

/** Migration metadata persisted in the migration ledger. */
export interface SQLiteMigrationRecord {
  readonly version: number;
  readonly migration_id: string;
  readonly checksum: string;
  readonly applied_at: string;
}

interface ValidatedMigration extends SQLiteMigration {
  readonly checksum: string;
}

/** Initial schema for the shared immutable snapshot storage driver. */
export const SQLITE_PERSISTENCE_MIGRATIONS: readonly SQLiteMigration[] = Object.freeze([
  Object.freeze({
    version: 1,
    id: "0001-create-immutable-snapshots",
    statements: SQLITE_PERSISTENCE_SNAPSHOT_SCHEMA,
  }),
  Object.freeze({
    version: 2,
    id: "0002-create-accounting-repositories",
    statements: SQLITE_PERSISTENCE_ACCOUNTING_SCHEMA,
  }),
]);

/**
 * Applies ordered migrations using one IMMEDIATE transaction per version.
 * The database lock and unique migration version/id enforce cross-connection
 * serialization; this is not implemented with a process-local mutex.
 */
export async function applySQLiteMigrations(
  database: SQLiteDatabase,
  migrations: readonly SQLiteMigration[] = SQLITE_PERSISTENCE_MIGRATIONS,
): Promise<PersistenceMigrationResult> {
  const validated = validateSQLiteMigrations(migrations);

  await database.transaction(async (transaction) => {
    await transaction.exec(SQLITE_PERSISTENCE_MIGRATION_SCHEMA);
  }, { mode: "immediate" });

  const initialRows = await database.all<SQLiteMigrationRecord>(
    "SELECT version, migration_id, checksum, applied_at FROM accounting_engine_schema_migrations ORDER BY version ASC",
  );
  const previousVersion = initialRows.length === 0
    ? 0
    : initialRows[initialRows.length - 1]!.version;
  const highestDefinedVersion = validated[validated.length - 1]?.version ?? 0;

  if (previousVersion > highestDefinedVersion) {
    throw new AccountingPersistenceConflictError(
      "The SQLite database schema is newer than the migrations supplied by this package.",
      { databaseVersion: previousVersion, availableVersion: highestDefinedVersion },
    );
  }

  const appliedMigrations: string[] = [];
  for (const migration of validated) {
    const applied = await database.transaction(async (transaction) =>
      applyOneSQLiteMigration(transaction, migration),
    { mode: "immediate" });
    if (applied) appliedMigrations.push(migration.id);
  }

  const finalRows = await database.all<SQLiteMigrationRecord>(
    "SELECT version, migration_id, checksum, applied_at FROM accounting_engine_schema_migrations ORDER BY version ASC",
  );
  const currentVersion = finalRows.length === 0
    ? 0
    : finalRows[finalRows.length - 1]!.version;

  return Object.freeze({
    previousVersion,
    currentVersion,
    appliedMigrations: Object.freeze(appliedMigrations),
  });
}

/** Calculates the checksum used to detect modified migration history. */
export function calculateSQLiteMigrationChecksum(migration: SQLiteMigration): string {
  const canonical = [
    String(migration.version),
    migration.id,
    ...migration.statements.map((statement) => statement.trim()),
  ].join("\n-- statement --\n");
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function validateSQLiteMigrations(
  migrations: readonly SQLiteMigration[],
): readonly ValidatedMigration[] {
  if (!Array.isArray(migrations)) {
    throw persistenceValidation("migrations", "Migrations must be provided as an array.");
  }
  const seenIds = new Set<string>();
  const result: ValidatedMigration[] = [];

  for (const [index, migration] of migrations.entries()) {
    if (migration === null || typeof migration !== "object" ||
        !Number.isSafeInteger(migration.version) || migration.version !== index + 1 ||
        typeof migration.id !== "string" ||
        !/^[a-z0-9][a-z0-9-]{2,127}$/.test(migration.id) ||
        seenIds.has(migration.id) ||
        !Array.isArray(migration.statements) ||
        migration.statements.length === 0 ||
        migration.statements.some((statement: unknown) =>
          typeof statement !== "string" || statement.trim().length === 0 || statement.length > 65_536)) {
      throw persistenceValidation(
        "migrations[" + index + "]",
        "Migrations must start at version 1, be contiguous, have unique bounded IDs, and contain non-empty bounded SQL statements.",
      );
    }
    seenIds.add(migration.id);
    result.push(Object.freeze({
      version: migration.version,
      id: migration.id,
      statements: Object.freeze([...migration.statements]),
      checksum: calculateSQLiteMigrationChecksum(migration),
    }));
  }
  return Object.freeze(result);
}

async function applyOneSQLiteMigration(
  transaction: SQLiteTransaction,
  migration: ValidatedMigration,
): Promise<boolean> {
  const existing = await transaction.get<SQLiteMigrationRecord>(
    "SELECT version, migration_id, checksum, applied_at FROM accounting_engine_schema_migrations WHERE version = ?",
    [migration.version],
  );

  if (existing !== undefined) {
    if (existing.migration_id !== migration.id || existing.checksum !== migration.checksum) {
      throw new AccountingPersistenceConflictError(
        "An applied SQLite migration has an identifier or checksum mismatch.",
        { version: migration.version, expectedId: migration.id, actualId: existing.migration_id },
      );
    }
    return false;
  }

  const rows = await transaction.all<SQLiteMigrationRecord>(
    "SELECT version, migration_id, checksum, applied_at FROM accounting_engine_schema_migrations ORDER BY version ASC",
  );
  const currentVersion = rows.length === 0 ? 0 : rows[rows.length - 1]!.version;
  if (migration.version !== currentVersion + 1) {
    throw new AccountingPersistenceConflictError(
      "SQLite migrations must be applied sequentially without gaps.",
      { currentVersion, requestedVersion: migration.version },
    );
  }

  for (const statement of migration.statements) await transaction.exec(statement);
  await transaction.run(
    "INSERT INTO accounting_engine_schema_migrations (version, migration_id, checksum, applied_at) VALUES (?, ?, ?, ?)",
    [migration.version, migration.id, migration.checksum, new Date().toISOString()],
  );
  return true;
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{
    code: "invalid-value",
    path,
    message,
  }]);
}

import { createHash } from "node:crypto";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PersistenceMigrationResult } from "../../types.js";
import type { SQLiteDatabase, SQLiteTransaction } from "./database.js";
import {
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
]);

/**
 * Applies ordered migrations using one IMMEDIATE transaction per version.
 * The database lock and unique migration version/id enforce cross-connection
 * serialization; this is not implemented with a process-local mutex.
 */
export async function applySQLiteMigrations(
  database: SQLiteDatabase,
  migrations: readonly SQLiteMigration[] = SQLITE_PERSISTE
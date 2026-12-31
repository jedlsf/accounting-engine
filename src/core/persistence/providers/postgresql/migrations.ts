import { createHash } from "node:crypto";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PersistenceMigrationResult } from "../../types.js";
import type { PostgreSQLDatabase, PostgreSQLTransaction } from "./database.js";
import {
  POSTGRESQL_PERSISTENCE_ACCOUNTING_SCHEMA,
  POSTGRESQL_PERSISTENCE_MIGRATION_SCHEMA,
  POSTGRESQL_PERSISTENCE_SNAPSHOT_SCHEMA,
} from "./schema.js";

/** One immutable, ordered PostgreSQL schema migration. */
export interface PostgreSQLMigration {
  readonly version: number;
  readonly id: string;
  /** Static PostgreSQL DDL statements executed atomically under an advisory transaction lock. */
  readonly statements: readonly string[];
}

/** Migration metadata persisted in the provider migration ledger. */
export interface PostgreSQLMigrationRecord {
  readonly version: number;
  readonly migration_id: string;
  readonly checksum: string;
  readonly applied_at: string;
}

interface ValidatedMigration extends PostgreSQLMigration {
  readonly checksum: string;
}

/** Initial PostgreSQL schema for immutable Wave E/F snapshot storage. */
export const POSTGRESQL_PERSISTENCE_MIGRATIONS: readonly PostgreSQLMigration[] = Object.freeze([
  Object.freeze({
    version: 1,
    id: "0001-create-immutable-snapshots",
    statements: POSTGRESQL_PERSISTENCE_SNAPSHOT_SCHEMA,
  }),
  Object.freeze({
    version: 2,
    id: "0002-create-accounting-repositories",
    statements: POSTGRESQL_PERSISTENCE_ACCOUNTING_SCHEMA,
  }),
]);

const MIGRATION_ADVISORY_LOCK = "majikah.accounting-engine.postgresql.migrations";

/**
 * Applies all missing ordered migrations in one SERIALIZABLE transaction.
 *
 * A PostgreSQL transaction-scoped advisory lock coordinates independent
 * application processes. The migration ledger's primary/unique constraints
 * provide a second database-enforced guard. The lock is not process-local.
 */
export async function applyPostgreSQLMigrations(
  database: PostgreSQLDatabase,
  migrations: readonly PostgreSQLMigration[] = POSTGRESQL_PERSISTENCE_MIGRATIONS,
): Promise<PersistenceMigrationResult> {
  const validated = validatePostgreSQLMigrations(migrations);

  return database.transaction(async (transaction) => {
    await transaction.get(
      "SELECT pg_advisory_xact_lock(hashtext(?)) AS locked",
      [MIGRATION_ADVISORY_LOCK],
    );
    await transaction.exec(POSTGRESQL_PERSISTENCE_MIGRATION_SCHEMA);

    const initialRows = await transaction.all<PostgreSQLMigrationRecord>(
      "SELECT version, migration_id, checksum, applied_at FROM accounting_engine_schema_migrations ORDER BY version ASC",
    );
    const previousVersion = initialRows[initialRows.length - 1]?.version ?? 0;
    const highestDefinedVersion = validated[validated.length - 1]?.version ?? 0;

    if (previousVersion > highestDefinedVersion) {
      throw new AccountingPersistenceConflictError(
        "The PostgreSQL database schema is newer than the migrations supplied by this package.",
        { databaseVersion: previousVersion, availableVersion: highestDefinedVersion },
      );
    }

    const existingByVersion = new Map(initialRows.map((row) => [row.version, row]));
    let currentVersion = previousVersion;
    const appliedMigrations: string[] = [];

    for (const migration of validated) {
      const existing = existingByVersion.get(migration.version);
      if (existing !== undefined) {
        if (existing.migration_id !== migration.id || existing.checksum !== migration.checksum) {
          throw new AccountingPersistenceConflictError(
            "An applied PostgreSQL migration has an identifier or checksum mismatch.",
            { version: migration.version, expectedId: migration.id, actualId: existing.migration_id },
          );
        }
        continue;
      }

      if (migration.version !== currentVersion + 1) {
        throw new AccountingPersistenceConflictError(
          "The PostgreSQL migration ledger is not contiguous; refusing to apply a migration over a gap.",
          { expectedVersion: currentVersion + 1, receivedVersion: migration.version },
        );
      }

      for (const statement of migration.statements) await transaction.exec(statement);
      await transaction.run(
        "INSERT INTO accounting_engine_schema_migrations (version, migration_id, checksum, applied_at) VALUES (?, ?, ?, ?)",
        [migration.version, migration.id, migration.checksum, new Date().toISOString()],
      );
      currentVersion = migration.version;
      appliedMigrations.push(migration.id);
    }

    return Object.freeze({
      previousVersion,
      currentVersion,
      appliedMigrations: Object.freeze(appliedMigrations),
    });
  }, { mode: "immediate" });
}

/** Calculates the stable checksum used to detect a modified PostgreSQL migration definition. */
export function calculatePostgreSQLMigrationChecksum(migration: PostgreSQLMigration): string {
  const canonical = [
    String(migration.version),
    migration.id,
    ...migration.statements.map((statement) => statement.trim()),
  ].join("\n-- statement --\n");
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function validatePostgreSQLMigrations(
  migrations: readonly PostgreSQLMigration[],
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
      checksum: calculatePostgreSQLMigrationChecksum(migration),
    }));
  }
  return Object.freeze(result);
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{
    code: "invalid-value",
    path,
    message,
  }]);
}

/** SQLite object names owned by the Accounting Engine persistence provider. */
export const SQLITE_PERSISTENCE_TABLES = Object.freeze({
  migrations: "accounting_engine_schema_migrations",
  snapshots: "accounting_engine_snapshots",
} as const);

/** System migration ledger; migration DDL itself is serialized in an IMMEDIATE transaction. */
export const SQLITE_PERSISTENCE_MIGRATION_SCHEMA = `
CREATE TABLE IF NOT EXISTS accounting_engine_schema_migrations (
  version INTEGER NOT NULL PRIMARY KEY,
  migration_id TEXT NOT NULL UNIQUE,
  checksum TEXT NOT NULL CHECK (length(checksum) = 64),
  applied_at TEXT NOT NULL
);
`.trim();

/** Initial durable store used by the Wave E/F immutable snapshot driver. */
export const SQLITE_PERSISTENCE_SNAPSHOT_SCHEMA = [
  `
CREATE TABLE IF NOT EXISTS accounting_engine_snapshots (
  namespace TEXT NOT NULL CHECK (length(namespace) BETWEEN 1 AND 128),
  collection TEXT NOT NULL CHECK (length(collection) BETWEEN 1 AND 256),
  snapshot_id TEXT NOT NULL CHECK (length(snapshot_id) BETWEEN 1 AND 256),
  version INTEGER NOT NULL CHECK (version > 0),
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (namespace, collection, snapshot_id, version)
) WITHOUT ROWID;
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_snapshots_latest
ON accounting_engine_snapshots (namespace, collection, snapshot_id, version DESC);
  `.trim(),
] as const;

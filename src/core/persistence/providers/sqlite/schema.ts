/** SQLite object names owned by the Accounting Engine persistence provider. */
export const SQLITE_PERSISTENCE_TABLES = Object.freeze({
  migrations: "accounting_engine_schema_migrations",
  snapshots: "accounting_engine_snapshots",
  domainSnapshots: "accounting_engine_domain_snapshots",
  revisions: "accounting_engine_revisions",
  batchRecords: "accounting_engine_batch_records",
  generalLedgerPostings: "accounting_engine_general_ledger_postings",
  generalLedgerDimensions: "accounting_engine_general_ledger_dimensions",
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


/** Tables used by the durable accounting-specific SQLite repositories. */
export const SQLITE_PERSISTENCE_ACCOUNTING_SCHEMA = [
  `
CREATE TABLE IF NOT EXISTS accounting_engine_domain_snapshots (
  namespace TEXT NOT NULL CHECK (length(namespace) BETWEEN 1 AND 128),
  collection TEXT NOT NULL CHECK (length(collection) BETWEEN 1 AND 128),
  scope_id TEXT NOT NULL CHECK (length(scope_id) BETWEEN 1 AND 1024),
  record_id TEXT NOT NULL CHECK (length(record_id) BETWEEN 1 AND 256),
  version INTEGER NOT NULL CHECK (version > 0),
  status TEXT,
  accounting_period_id TEXT,
  accounting_date TEXT,
  account_id TEXT,
  line_number INTEGER,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (namespace, collection, scope_id, record_id, version)
) WITHOUT ROWID;
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_domain_snapshots_latest
ON accounting_engine_domain_snapshots (namespace, collection, scope_id, record_id, version DESC);
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_domain_snapshots_journal_query
ON accounting_engine_domain_snapshots (namespace, collection, scope_id, status, accounting_period_id, accounting_date, record_id, version DESC);
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS accounting_engine_revisions (
  namespace TEXT NOT NULL,
  collection TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 0),
  PRIMARY KEY (namespace, collection, scope_id)
) WITHOUT ROWID;
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS accounting_engine_batch_records (
  namespace TEXT NOT NULL,
  collection TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (namespace, collection, scope_id, idempotency_key),
  UNIQUE (namespace, collection, scope_id, batch_id)
) WITHOUT ROWID;
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS accounting_engine_general_ledger_postings (
  namespace TEXT NOT NULL,
  book_id TEXT NOT NULL,
  journal_id TEXT NOT NULL,
  journal_line_id TEXT NOT NULL,
  accounting_period_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  accounting_date TEXT NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number > 0),
  payload_json TEXT NOT NULL,
  PRIMARY KEY (namespace, book_id, journal_id, journal_line_id)
) WITHOUT ROWID;
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_general_ledger_query
ON accounting_engine_general_ledger_postings (namespace, book_id, accounting_date, journal_id, line_number);
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_general_ledger_account
ON accounting_engine_general_ledger_postings (namespace, book_id, account_id, accounting_date, journal_id, line_number);
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS accounting_engine_general_ledger_dimensions (
  namespace TEXT NOT NULL,
  book_id TEXT NOT NULL,
  journal_id TEXT NOT NULL,
  journal_line_id TEXT NOT NULL,
  dimension_id TEXT NOT NULL,
  value_code TEXT NOT NULL,
  PRIMARY KEY (namespace, book_id, journal_id, journal_line_id, dimension_id, value_code),
  FOREIGN KEY (namespace, book_id, journal_id, journal_line_id)
    REFERENCES accounting_engine_general_ledger_postings (namespace, book_id, journal_id, journal_line_id)
    ON DELETE CASCADE
) WITHOUT ROWID;
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_accounting_engine_general_ledger_dimensions_filter
ON accounting_engine_general_ledger_dimensions (namespace, book_id, dimension_id, value_code, journal_id, journal_line_id);
  `.trim(),
] as const;

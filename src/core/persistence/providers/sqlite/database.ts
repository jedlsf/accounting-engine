/**
 * Provider-neutral async contract for a SQLite connection.
 *
 * Concrete drivers (better-sqlite3 wrappers, node:sqlite wrappers, worker transports,
 * or application-owned bridges) implement this boundary. A transaction MUST use
 * one connection for its entire callback and honor the requested lock mode.
 */
export type SQLiteParameter = string | number | bigint | Uint8Array | null;

export interface SQLiteRunResult {
  readonly changes: number;
  readonly lastInsertRowid?: number | bigint;
}

export type SQLiteTransactionMode = "deferred" | "immediate" | "exclusive";

export interface SQLiteTransactionOptions {
  /** Use IMMEDIATE for read/modify/write accounting and migration operations. */
  readonly mode: SQLiteTransactionMode;
}

/** Operations available on one SQLite connection or transaction. */
export interface SQLiteTransaction {
  /** Executes DDL or a trusted, static SQL statement without parameters. */
  exec(sql: string): Promise<void>;
  /** Executes one parameterized statement. */
  run(sql: string, parameters?: readonly SQLiteParameter[]): Promise<SQLiteRunResult>;
  /** Returns the first matching row, if any. */
  get<T>(sql: string, parameters?: readonly SQLiteParameter[]): Promise<T | undefined>;
  /** Returns all rows matching a bounded or intentionally complete query. */
  all<T>(sql: string, parameters?: readonly SQLiteParameter[]): Promise<readonly T[]>;
}

/**
 * Async SQLite connection used by Accounting Engine's provider modules.
 *
 * Implementations must pin the callback to one physical connection. `immediate`
 * must map to SQLite BEGIN IMMEDIATE (or an equivalent native lock mode), not a
 * process-local mutex. The provider owns connection pooling and lifecycle.
 */
export interface SQLiteDatabase extends SQLiteTransaction {
  transaction<T>(
    operation: (transaction: SQLiteTransaction) => Promise<T>,
    options: SQLiteTransactionOptions,
  ): Promise<T>;
  /** Optional close hook for drivers that own the connection. */
  close?(): Promise<void>;
}

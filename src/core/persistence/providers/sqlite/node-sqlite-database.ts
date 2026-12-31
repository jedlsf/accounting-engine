import { resolve } from "node:path";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";
import type {
  SQLiteDatabase,
  SQLiteParameter,
  SQLiteRunResult,
  SQLiteTransaction,
  SQLiteTransactionOptions,
} from "./database.js";

export type NodeSQLiteJournalMode = "DELETE" | "TRUNCATE" | "PERSIST" | "MEMORY" | "WAL" | "OFF";

interface NodeSQLiteOperationQueue {
  tail: Promise<void>;
}

interface NodeSQLiteQueueEntry {
  readonly queue: NodeSQLiteOperationQueue;
  references: number;
}

interface NodeSQLiteQueueLease {
  readonly queue: NodeSQLiteOperationQueue;
  release(): void;
}

const queuesByDatabaseLocation = new Map<string, NodeSQLiteQueueEntry>();

function acquireQueueForLocation(location: string): NodeSQLiteQueueLease {
  // Separate :memory: connections are separate databases and must not share a queue.
  if (location === ":memory:") {
    return { queue: { tail: Promise.resolve() }, release: () => undefined };
  }
  const key = location.startsWith("file:") ? location : resolve(location);
  let entry = queuesByDatabaseLocation.get(key);
  if (entry === undefined) {
    entry = { queue: { tail: Promise.resolve() }, references: 0 };
    queuesByDatabaseLocation.set(key, entry);
  }
  entry.references += 1;
  let released = false;
  return {
    queue: entry.queue,
    release: () => {
      if (released) return;
      released = true;
      entry!.references -= 1;
      if (entry!.references === 0 && queuesByDatabaseLocation.get(key) === entry) {
        queuesByDatabaseLocation.delete(key);
      }
    },
  };
}

function validateNodeSQLiteOptions(options: NodeSQLiteDatabaseOptions): void {
  const busyTimeoutMs = options.busyTimeoutMs ?? 5_000;
  if (!Number.isSafeInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 120_000) {
    throw new RangeError("SQLite busyTimeoutMs must be an integer from 0 to 120000.");
  }
  const journalMode = options.journalMode ?? "WAL";
  if (!["DELETE", "TRUNCATE", "PERSIST", "MEMORY", "WAL", "OFF"].includes(journalMode)) {
    throw new TypeError("Unsupported SQLite journal mode.");
  }
}

/** Options for the optional Node.js built-in SQLite connection wrapper. */
export interface NodeSQLiteDatabaseOptions {
  /** SQLite busy timeout in milliseconds. Defaults to 5 seconds. */
  readonly busyTimeoutMs?: number;
  /** SQLite journal mode. WAL is the default for file-backed databases. */
  readonly journalMode?: NodeSQLiteJournalMode;
}

/**
 * Async SQLiteDatabase facade over Node.js DatabaseSync.
 *
 * Each operation is serialized on the owning connection. Connections opened for the
 * same file through openNodeSQLiteDatabase also share a same-process queue, preventing
 * DatabaseSync busy waits from blocking another async transaction callback. Native
 * BEGIN IMMEDIATE/EXCLUSIVE locks remain authoritative across processes; the queue
 * is never used as a substitute for SQLite locking.
 */
export class NodeSQLiteDatabase implements SQLiteDatabase {
  private closed = false;
  private readonly queue: NodeSQLiteOperationQueue;
  private readonly releaseQueue: () => void;

  public constructor(
    private readonly database: NodeDatabaseSync,
    options: NodeSQLiteDatabaseOptions = {},
    queueLease?: NodeSQLiteQueueLease,
  ) {
    validateNodeSQLiteOptions(options);
    this.queue = queueLease?.queue ?? { tail: Promise.resolve() };
    this.releaseQueue = queueLease?.release ?? (() => undefined);
    const busyTimeoutMs = options.busyTimeoutMs ?? 5_000;
    const journalMode = options.journalMode ?? "WAL";
    this.database.exec("PRAGMA foreign_keys = ON");
    this.database.exec("PRAGMA busy_timeout = " + String(busyTimeoutMs));
    this.database.exec("PRAGMA journal_mode = " + journalMode);
  }

  /** Executes static SQL outside an explicit transaction. */
  public exec(sql: string): Promise<void> {
    return this.enqueue(() => {
      this.assertOpen();
      this.database.exec(sql);
    });
  }

  /** Executes one parameterized SQL statement outside an explicit transaction. */
  public run(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<SQLiteRunResult> {
    return this.enqueue(() => {
      this.assertOpen();
      return this.runNow(sql, parameters);
    });
  }

  /** Reads the first row outside an explicit transaction. */
  public get<T>(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<T | undefined> {
    return this.enqueue(() => {
      this.assertOpen();
      return this.getNow<T>(sql, parameters);
    });
  }

  /** Reads all rows outside an explicit transaction. */
  public all<T>(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<readonly T[]> {
    return this.enqueue(() => {
      this.assertOpen();
      return this.allNow<T>(sql, parameters);
    });
  }

  /** Runs a callback on this connection under a native SQLite transaction. */
  public transaction<T>(
    operation: (transaction: SQLiteTransaction) => Promise<T>,
    options: SQLiteTransactionOptions,
  ): Promise<T> {
    return this.enqueue(async () => {
      this.assertOpen();
      if (options === null || !["deferred", "immediate", "exclusive"].includes(options.mode)) {
        throw new TypeError("SQLite transaction mode must be deferred, immediate, or exclusive.");
      }
      this.database.exec("BEGIN " + options.mode.toUpperCase());
      let transactionActive = true;
      const assertTransactionActive = (): void => {
        this.assertOpen();
        if (!transactionActive) {
          throw new Error("The SQLite transaction callback has already completed.");
        }
      };
      const transaction: SQLiteTransaction = {
        exec: async (sql) => {
          assertTransactionActive();
          this.database.exec(sql);
        },
        run: async (sql, parameters = []) => {
          assertTransactionActive();
          return this.runNow(sql, parameters);
        },
        get: async <TRow>(sql: string, parameters: readonly SQLiteParameter[] = []) => {
          assertTransactionActive();
          return this.getNow<TRow>(sql, parameters);
        },
        all: async <TRow>(sql: string, parameters: readonly SQLiteParameter[] = []) => {
          assertTransactionActive();
          return this.allNow<TRow>(sql, parameters);
        },
      };

      try {
        const result = await operation(transaction);
        this.database.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          this.database.exec("ROLLBACK");
        } catch {
          // Preserve the transaction/callback failure; SQLite may already have rolled back.
        }
        throw error;
      } finally {
        transactionActive = false;
      }
    });
  }

  /** Closes the native connection after all queued work has completed. */
  public close(): Promise<void> {
    return this.enqueue(() => {
      if (this.closed) return;
      this.database.close();
      this.closed = true;
      this.releaseQueue();
    });
  }

  private runNow(sql: string, parameters: readonly SQLiteParameter[]): SQLiteRunResult {
    const statement = this.database.prepare(sql);
    const values = parameters as unknown as Parameters<ReturnType<NodeDatabaseSync["prepare"]>["run"]>;
    const result = statement.run(...values);
    const changes = Number(result.changes);
    if (!Number.isSafeInteger(changes) || changes < 0) {
      throw new RangeError("SQLite returned an invalid row-change count.");
    }
    return {
      changes,
      ...(result.lastInsertRowid === undefined ? {} : { lastInsertRowid: result.lastInsertRowid }),
    };
  }

  private getNow<T>(sql: string, parameters: readonly SQLiteParameter[]): T | undefined {
    const statement = this.database.prepare(sql);
    const values = parameters as unknown as Parameters<ReturnType<NodeDatabaseSync["prepare"]>["get"]>;
    return statement.get(...values) as T | undefined;
  }

  private allNow<T>(sql: string, parameters: readonly SQLiteParameter[]): readonly T[] {
    const statement = this.database.prepare(sql);
    const values = parameters as unknown as Parameters<ReturnType<NodeDatabaseSync["prepare"]>["all"]>;
    return statement.all(...values) as unknown as readonly T[];
  }

  private assertOpen(): void {
    if (this.closed) throw new Error("The SQLite database connection is closed.");
  }

  private async enqueue<T>(operation: () => T | Promise<T>): Promise<T> {
    let release: (() => void) | undefined;
    const previous = this.queue.tail;
    this.queue.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      return await operation();
    } finally {
      release?.();
    }
  }
}

/**
 * Opens Node.js' built-in SQLite database and wraps it in the async provider contract.
 *
 * Node 22.5–22.12 requires the --experimental-sqlite runtime flag. Node 22.13+
 * and supported newer releases no longer require that flag.
 */
export async function openNodeSQLiteDatabase(
  location: string,
  options: NodeSQLiteDatabaseOptions = {},
): Promise<NodeSQLiteDatabase> {
  if (typeof location !== "string" || location.trim().length === 0 || location.length > 4_096) {
    throw new TypeError("SQLite database location must be a non-empty path or :memory:.");
  }
  validateNodeSQLiteOptions(options);
  let sqlite: typeof import("node:sqlite");
  try {
    sqlite = await import("node:sqlite");
  } catch (error) {
    throw new Error(
      "Node.js built-in SQLite could not be loaded. On Node 22.5–22.12, start Node with --experimental-sqlite.",
      { cause: error },
    );
  }
  const database = new sqlite.DatabaseSync(location);
  const queueLease = acquireQueueForLocation(location);
  try {
    return new NodeSQLiteDatabase(database, options, queueLease);
  } catch (error) {
    queueLease.release();
    database.close();
    throw error;
  }
}

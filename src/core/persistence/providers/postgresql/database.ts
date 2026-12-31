/**
 * PostgreSQL connection-pool contract used by the first-party persistence adapter.
 *
 * The surface is intentionally structural: applications can pass a node-postgres
 * Pool or a compatible managed PostgreSQL pool without this package importing or
 * bundling a database client. Every write transaction pins one checked-out client.
 */
export type PostgreSQLParameter = string | number | bigint | boolean | Date | Uint8Array | null;

export interface PostgreSQLQueryResult {
  readonly rows: readonly Record<string, unknown>[];
  readonly rowCount: number | null;
}

/** The checked-out physical connection returned by a PostgreSQL pool. */
export interface PostgreSQLClient {
  query(sql: string, parameters?: PostgreSQLParameter[]): Promise<PostgreSQLQueryResult>;
  release(error?: Error | boolean): void;
}

/** Minimal pool interface compatible with common PostgreSQL clients. */
export interface PostgreSQLPool {
  query(sql: string, parameters?: PostgreSQLParameter[]): Promise<PostgreSQLQueryResult>;
  connect(): Promise<PostgreSQLClient>;
  end?(): Promise<void>;
}

/** Transaction handle valid only for the lifetime of the callback that receives it. */
export interface PostgreSQLTransaction {
  exec(sql: string): Promise<void>;
  run(sql: string, parameters?: readonly PostgreSQLParameter[]): Promise<{ readonly changes: number }>;
  get<T>(sql: string, parameters?: readonly PostgreSQLParameter[]): Promise<T | undefined>;
  all<T>(sql: string, parameters?: readonly PostgreSQLParameter[]): Promise<readonly T[]>;
}

export type PostgreSQLTransactionMode = "deferred" | "immediate";

export interface PostgreSQLTransactionOptions {
  /**
   * `immediate` starts SERIALIZABLE for accounting read/modify/write operations.
   * `deferred` starts a repeatable, read-only snapshot for bounded reads/backups.
   */
  readonly mode: PostgreSQLTransactionMode;
}

export interface PostgreSQLDatabaseOptions {
  /** Maximum retries after serialization failures, deadlocks, or unique-key races. Defaults to 3. */
  readonly maxTransactionRetries?: number;
  /** Base retry delay in milliseconds. Defaults to 10. */
  readonly retryDelayMs?: number;
}

/**
 * Async PostgreSQL database wrapper with connection-scoped transactions.
 *
 * Each callback is pinned to one pool client from BEGIN through COMMIT/ROLLBACK.
 * Serializable failures (40001), deadlocks (40P01), and uniqueness races (23505)
 * are retried a bounded number of times. Transaction callbacks may therefore be
 * replayed and must contain database work only; callers must not perform external
 * side effects inside them.
 */
export class PostgreSQLDatabase implements PostgreSQLTransaction {
  private readonly maxTransactionRetries: number;
  private readonly retryDelayMs: number;

  public constructor(
    private readonly pool: PostgreSQLPool,
    options: PostgreSQLDatabaseOptions = {},
  ) {
    this.maxTransactionRetries = options.maxTransactionRetries ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 10;
    if (!Number.isSafeInteger(this.maxTransactionRetries) ||
        this.maxTransactionRetries < 0 ||
        this.maxTransactionRetries > 10) {
      throw new RangeError("PostgreSQL maxTransactionRetries must be an integer between 0 and 10.");
    }
    if (!Number.isSafeInteger(this.retryDelayMs) || this.retryDelayMs < 0 || this.retryDelayMs > 5_000) {
      throw new RangeError("PostgreSQL retryDelayMs must be an integer between 0 and 5000.");
    }
  }

  public async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  public async run(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<{ readonly changes: number }> {
    const result = await this.pool.query(compilePostgreSQLParameters(sql), [...parameters]);
    return Object.freeze({ changes: result.rowCount ?? result.rows.length });
  }

  public async get<T>(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<T | undefined> {
    const result = await this.pool.query(compilePostgreSQLParameters(sql), [...parameters]);
    return result.rows[0] as T | undefined;
  }

  public async all<T>(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<readonly T[]> {
    const result = await this.pool.query(compilePostgreSQLParameters(sql), [...parameters]);
    return result.rows as readonly T[];
  }

  public async transaction<T>(
    operation: (transaction: PostgreSQLTransaction) => Promise<T>,
    options: PostgreSQLTransactionOptions,
  ): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      const client = await this.pool.connect();
      const transaction = new PostgreSQLTransactionHandle(client);
      let began = false;
      let retry = false;
      let releaseError: Error | boolean | undefined;
      try {
        const beginSql = options.mode === "immediate"
          ? "BEGIN ISOLATION LEVEL SERIALIZABLE"
          : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
        await client.query(beginSql);
        began = true;
        const result = await operation(transaction);
        await client.query("COMMIT");
        transaction.finish();
        return result;
      } catch (error) {
        if (began) {
          try {
            await client.query("ROLLBACK");
          } catch (rollbackError) {
            // Discard a connection whose transaction state could not be recovered.
            releaseError = rollbackError instanceof Error ? rollbackError : true;
          }
        } else if (isBrokenPostgreSQLConnectionError(error)) {
          releaseError = error instanceof Error ? error : true;
        }
        transaction.finish();
        if (attempt < this.maxTransactionRetries && isRetryablePostgreSQLError(error)) {
          retry = true;
        } else {
          throw error;
        }
      } finally {
        client.release(releaseError);
      }

      if (retry) await delay(this.retryDelayMs * (attempt + 1));
    }
  }

  /** Closes the underlying pool only when the caller explicitly requests it. */
  public async close(): Promise<void> {
    await this.pool.end?.();
  }
}

class PostgreSQLTransactionHandle implements PostgreSQLTransaction {
  private active = true;

  public constructor(private readonly client: PostgreSQLClient) {}

  public finish(): void {
    this.active = false;
  }

  public async exec(sql: string): Promise<void> {
    this.assertActive();
    await this.client.query(sql);
  }

  public async run(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<{ readonly changes: number }> {
    this.assertActive();
    const result = await this.client.query(compilePostgreSQLParameters(sql), [...parameters]);
    return Object.freeze({ changes: result.rowCount ?? result.rows.length });
  }

  public async get<T>(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<T | undefined> {
    this.assertActive();
    const result = await this.client.query(compilePostgreSQLParameters(sql), [...parameters]);
    return result.rows[0] as T | undefined;
  }

  public async all<T>(
    sql: string,
    parameters: readonly PostgreSQLParameter[] = [],
  ): Promise<readonly T[]> {
    this.assertActive();
    const result = await this.client.query(compilePostgreSQLParameters(sql), [...parameters]);
    return result.rows as readonly T[];
  }

  private assertActive(): void {
    if (!this.active) {
      throw new Error("PostgreSQL transaction callback has already completed.");
    }
  }
}

/**
 * Converts the provider repositories' positional question-mark parameters to
 * PostgreSQL $1..$n placeholders while preserving quoted text, identifiers,
 * dollar-quoted bodies, and SQL comments.
 */
export function compilePostgreSQLParameters(sql: string): string {
  let output = "";
  let parameterIndex = 0;
  let index = 0;
  let state: "normal" | "single" | "double" | "line-comment" | "block-comment" | "dollar" = "normal";
  let dollarDelimiter = "";
  let escapeStringLiteral = false;

  while (index < sql.length) {
    const character = sql[index] ?? "";
    const next = sql[index + 1] ?? "";

    if (state === "single") {
      output += character;
      if (escapeStringLiteral && character === "\\") {
        if (index + 1 < sql.length) {
          output += next;
          index += 2;
        } else {
          index += 1;
        }
        continue;
      }
      if (character === "'" && next === "'") {
        output += next;
        index += 2;
        continue;
      }
      if (character === "'") {
        state = "normal";
        escapeStringLiteral = false;
      }
      index += 1;
      continue;
    }
    if (state === "double") {
      output += character;
      if (character === '"' && next === '"') {
        output += next;
        index += 2;
        continue;
      }
      if (character === '"') state = "normal";
      index += 1;
      continue;
    }
    if (state === "line-comment") {
      output += character;
      if (character === "\n") state = "normal";
      index += 1;
      continue;
    }
    if (state === "block-comment") {
      if (character === "*" && next === "/") {
        output += "*/";
        index += 2;
        state = "normal";
      } else {
        output += character;
        index += 1;
      }
      continue;
    }
    if (state === "dollar") {
      if (sql.startsWith(dollarDelimiter, index)) {
        output += dollarDelimiter;
        index += dollarDelimiter.length;
        state = "normal";
      } else {
        output += character;
        index += 1;
      }
      continue;
    }

    if (character === "'") {
      output += character;
      const previous = sql[index - 1] ?? "";
      const beforePrevious = sql[index - 2] ?? "";
      escapeStringLiteral = (previous === "E" || previous === "e") &&
        !/[A-Za-z0-9_$]/.test(beforePrevious);
      state = "single";
      index += 1;
    } else if (character === '"') {
      output += character;
      state = "double";
      index += 1;
    } else if (character === "-" && next === "-") {
      output += "--";
      state = "line-comment";
      index += 2;
    } else if (character === "/" && next === "*") {
      output += "/*";
      state = "block-comment";
      index += 2;
    } else if (character === "$") {
      const match = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(index));
      if (match !== null) {
        dollarDelimiter = match[0];
        output += dollarDelimiter;
        state = "dollar";
        index += dollarDelimiter.length;
      } else {
        output += character;
        index += 1;
      }
    } else if (character === "?") {
      parameterIndex += 1;
      output += "$" + String(parameterIndex);
      index += 1;
    } else {
      output += character;
      index += 1;
    }
  }
  return output;
}

function isRetryablePostgreSQLError(error: unknown): boolean {
  if (error === null || typeof error !== "object" || !("code" in error)) return false;
  const code = (error as { readonly code?: unknown }).code;
  return code === "40001" || code === "40P01" || code === "23505";
}

function isBrokenPostgreSQLConnectionError(error: unknown): boolean {
  if (error === null || typeof error !== "object" || !("code" in error)) return false;
  const code = (error as { readonly code?: unknown }).code;
  return typeof code === "string" &&
    (code.startsWith("08") || code === "57P01" || code === "57P02" || code === "57P03");
}

function delay(milliseconds: number): Promise<void> {
  if (milliseconds === 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

import { describe, expect, it } from "vitest";
import {
  compilePostgreSQLParameters,
  PostgreSQLDatabase,
} from "../../src/core/persistence/providers/postgresql/index.js";
import type {
  PostgreSQLClient,
  PostgreSQLParameter,
  PostgreSQLPool,
  PostgreSQLQueryResult,
  PostgreSQLTransaction,
} from "../../src/core/persistence/providers/postgresql/index.js";

class ScriptedPostgreSQLPool implements PostgreSQLPool {
  public readonly statements: string[] = [];
  public connectionCount = 0;
  public releaseCount = 0;
  public serializationFailuresRemaining = 0;
  public rollbackFailuresRemaining = 0;
  public releaseWithErrorCount = 0;

  public async query(
    sql: string,
    parameters: PostgreSQLParameter[] = [],
  ): Promise<PostgreSQLQueryResult> {
    return this.execute(sql, parameters);
  }

  public async connect(): Promise<PostgreSQLClient> {
    this.connectionCount += 1;
    return {
      query: async (sql, parameters = []) => this.execute(sql, parameters),
      release: (error) => {
        this.releaseCount += 1;
        if (error !== undefined) this.releaseWithErrorCount += 1;
      },
    };
  }

  public async end(): Promise<void> {}

  private async execute(
    sql: string,
    _parameters: PostgreSQLParameter[],
  ): Promise<PostgreSQLQueryResult> {
    this.statements.push(sql);
    if (sql === "ROLLBACK" && this.rollbackFailuresRemaining > 0) {
      this.rollbackFailuresRemaining -= 1;
      const error = new Error("connection lost during rollback") as Error & { code: string };
      error.code = "08006";
      throw error;
    }
    if (sql.startsWith("UPDATE retry_probe") && this.serializationFailuresRemaining > 0) {
      this.serializationFailuresRemaining -= 1;
      const error = new Error("serialization failure") as Error & { code: string };
      error.code = "40001";
      throw error;
    }
    return { rows: [], rowCount: 1 };
  }
}

describe("PostgreSQL persistence driver", () => {
  it("converts positional parameters without modifying quoted strings or comments", () => {
    const sql = "SELECT '?' AS literal, ? AS first, $$?$$ AS body, ? AS second -- ?\n/* ? */";
    expect(compilePostgreSQLParameters(sql))
      .toBe("SELECT '?' AS literal, $1 AS first, $$?$$ AS body, $2 AS second -- ?\n/* ? */");
    const escapedString = "SELECT E'it\\'s ?' AS literal, ? AS value";
    expect(compilePostgreSQLParameters(escapedString))
      .toBe("SELECT E'it\\'s ?' AS literal, $1 AS value");
  });

  it("pins serializable accounting work to one connection and releases it after commit", async () => {
    const pool = new ScriptedPostgreSQLPool();
    const database = new PostgreSQLDatabase(pool);
    await database.transaction(async (transaction) => {
      await transaction.run("INSERT INTO accounting_probe (tenant) VALUES (?)", ["tenant-a"]);
    }, { mode: "immediate" });

    expect(pool.statements).toEqual([
      "BEGIN ISOLATION LEVEL SERIALIZABLE",
      "INSERT INTO accounting_probe (tenant) VALUES ($1)",
      "COMMIT",
    ]);
    expect(pool.connectionCount).toBe(1);
    expect(pool.releaseCount).toBe(1);
  });

  it("uses a repeatable read-only snapshot for deferred operations", async () => {
    const pool = new ScriptedPostgreSQLPool();
    const database = new PostgreSQLDatabase(pool);
    await database.transaction(async (transaction) => {
      await transaction.get<{ readonly ok: number }>("SELECT 1 AS ok");
    }, { mode: "deferred" });

    expect(pool.statements[0]).toBe("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    expect(pool.statements[1]).toBe("SELECT 1 AS ok");
    expect(pool.statements[2]).toBe("COMMIT");
  });

  it("retries a serialization failure using a fresh connection and replays the database callback", async () => {
    const pool = new ScriptedPostgreSQLPool();
    pool.serializationFailuresRemaining = 1;
    const database = new PostgreSQLDatabase(pool, { maxTransactionRetries: 2, retryDelayMs: 0 });
    let callbackCount = 0;

    await database.transaction(async (transaction) => {
      callbackCount += 1;
      await transaction.run("UPDATE retry_probe SET revision = revision + 1 WHERE id = ?", ["one"]);
    }, { mode: "immediate" });

    expect(callbackCount).toBe(2);
    expect(pool.connectionCount).toBe(2);
    expect(pool.releaseCount).toBe(2);
    expect(pool.statements.filter((statement) => statement === "ROLLBACK")).toHaveLength(1);
    expect(pool.statements.filter((statement) => statement === "COMMIT")).toHaveLength(1);
  });

  it("discards a pooled connection when rollback fails", async () => {
    const pool = new ScriptedPostgreSQLPool();
    pool.serializationFailuresRemaining = 1;
    pool.rollbackFailuresRemaining = 1;
    const database = new PostgreSQLDatabase(pool, { maxTransactionRetries: 0, retryDelayMs: 0 });

    await expect(database.transaction(async (transaction) => {
      await transaction.run("UPDATE retry_probe SET revision = revision + 1 WHERE id = ?", ["one"]);
    }, { mode: "immediate" })).rejects.toMatchObject({ code: "40001" });

    expect(pool.releaseCount).toBe(1);
    expect(pool.releaseWithErrorCount).toBe(1);
  });

  it("rejects transaction handles retained after the callback completes", async () => {
    const pool = new ScriptedPostgreSQLPool();
    const database = new PostgreSQLDatabase(pool);
    let escaped: PostgreSQLTransaction | undefined;

    await database.transaction(async (transaction) => {
      escaped = transaction;
    }, { mode: "immediate" });

    if (escaped === undefined) throw new Error("Expected to capture the PostgreSQL transaction handle.");
    await expect(escaped.run("SELECT ?", [1])).rejects.toThrow("transaction callback has already completed");
  });
});

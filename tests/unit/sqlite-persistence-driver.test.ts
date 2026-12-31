import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import { BaseSnapshotRepository } from "../../src/core/persistence/snapshot-repository.js";
import {
  applySQLiteMigrations,
  calculateSQLiteMigrationChecksum,
  type SQLiteMigration,
} from "../../src/core/persistence/providers/sqlite/migrations.js";
import type {
  SQLiteDatabase,
  SQLiteParameter,
  SQLiteRunResult,
  SQLiteTransaction,
  SQLiteTransactionOptions,
} from "../../src/core/persistence/providers/sqlite/database.js";
import { SQLitePersistenceSnapshotStorageDriver } from "../../src/core/persistence/providers/sqlite/snapshot-driver.js";
import { decodeSQLiteSnapshot, encodeSQLiteSnapshot } from "../../src/core/persistence/providers/sqlite/serialization.js";
import type { ImmutableReportingSnapshot } from "../../src/core/persistence/types.js";
import { AccountingPersistenceConflictError } from "../../src/core/persistence/errors.js";

interface TestSnapshot extends ImmutableReportingSnapshot {
  readonly amount: MajikMoney;
  readonly note: string;
}
interface MigrationRow { readonly version: number; readonly migration_id: string; readonly checksum: string; readonly applied_at: string; }
interface SnapshotRow { readonly namespace: string; readonly collection: string; readonly snapshot_id: string; readonly version: number; readonly payload_json: string; }
interface State { migrations: MigrationRow[]; snapshots: SnapshotRow[]; }

class FakeTransaction implements SQLiteTransaction {
  public constructor(private readonly state: State) {}
  public async exec(_sql: string): Promise<void> {}
  public async run(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<SQLiteRunResult> {
    if (sql.includes("INSERT INTO accounting_engine_schema_migrations")) {
      const [version, migrationId, checksum, appliedAt] = parameters;
      this.state.migrations.push({ version: Number(version), migration_id: String(migrationId), checksum: String(checksum), applied_at: String(appliedAt) });
      this.state.migrations.sort((a, b) => a.version - b.version);
      return { changes: 1 };
    }
    if (sql.includes("INSERT INTO accounting_engine_snapshots")) {
      const [namespace, collection, snapshotId, version, payload] = parameters;
      const duplicate = this.state.snapshots.some((row) => row.namespace === namespace && row.collection === collection && row.snapshot_id === snapshotId && row.version === Number(version));
      if (duplicate) throw new Error("UNIQUE constraint failed: accounting_engine_snapshots");
      this.state.snapshots.push({ namespace: String(namespace), collection: String(collection), snapshot_id: String(snapshotId), version: Number(version), payload_json: String(payload) });
      return { changes: 1 };
    }
    throw new Error("Unexpected SQL run in fake SQLite transaction.");
  }
  public async get<T>(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<T | undefined> {
    if (sql.includes("FROM accounting_engine_schema_migrations")) {
      return this.state.migrations.find((row) => row.version === Number(parameters[0])) as T | undefined;
    }
    if (sql.includes("FROM accounting_engine_snapshots")) {
      const [namespace, collection, snapshotId, version] = parameters;
      const rows = this.state.snapshots.filter((row) => row.namespace === namespace && row.collection === collection && row.snapshot_id === snapshotId);
      const row = sql.includes("version = ?") ? rows.find((item) => item.version === Number(version)) : rows.sort((a, b) => b.version - a.version)[0];
      return row === undefined ? undefined : { payload_json: row.payload_json } as T;
    }
    throw new Error("Unexpected SQL get in fake SQLite transaction.");
  }
  public async all<T>(sql: string, _parameters: readonly SQLiteParameter[] = []): Promise<readonly T[]> {
    if (sql.includes("FROM accounting_engine_schema_migrations")) return [...this.state.migrations] as T[];
    throw new Error("Unexpected SQL all in fake SQLite transaction.");
  }
}

class FakeSQLiteDatabase implements SQLiteDatabase {
  private queue: Promise<void> = Promise.resolve();
  private state: State = { migrations: [], snapshots: [] };
  public async exec(sql: string): Promise<void> { await new FakeTransaction(this.state).exec(sql); }
  public async run(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<SQLiteRunResult> { return new FakeTransaction(this.state).run(sql, parameters); }
  public async get<T>(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<T | undefined> { return new FakeTransaction(this.state).get<T>(sql, parameters); }
  public async all<T>(sql: string, parameters: readonly SQLiteParameter[] = []): Promise<readonly T[]> { return new FakeTransaction(this.state).all<T>(sql, parameters); }
  public async transaction<T>(operation: (transaction: SQLiteTransaction) => Promise<T>, _options: SQLiteTransactionOptions): Promise<T> {
    let release: (() => void) | undefined;
    const previous = this.queue;
    this.queue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const staged: State = { migrations: [...this.state.migrations], snapshots: [...this.state.snapshots] };
    try { const result = await operation(new FakeTransaction(staged)); this.state = staged; return result; }
    finally { release?.(); }
  }
}

describe("SQLite snapshot persistence foundation", () => {
  it("persists immutable snapshots and rehydrates exact MajikMoney values", async () => {
    const driver = new SQLitePersistenceSnapshotStorageDriver(new FakeSQLiteDatabase(), { namespace: "tenant-a" });
    const repository = new BaseSnapshotRepository<TestSnapshot>(driver, "reporting.test");
    const snapshot: TestSnapshot = { id: "report:one", version: 1, amount: MajikMoney.fromMinor("900719925474099312345", "PHP"), note: "exact amount" };
    await repository.create(snapshot);
    const loaded = await repository.get(snapshot.id, 1);
    expect(loaded?.amount).toBeInstanceOf(MajikMoney);
    expect(loaded?.amount.toMinorString()).toBe("900719925474099312345");
    expect(loaded?.amount.currency.code).toBe("PHP");
    expect(Object.isFrozen(loaded)).toBe(true);
  });

  it("preserves sequential replay and conflict semantics", async () => {
    const repository = new BaseSnapshotRepository<TestSnapshot>(new SQLitePersistenceSnapshotStorageDriver(new FakeSQLiteDatabase()), "reporting.replay");
    const first: TestSnapshot = { id: "report:replay", version: 1, amount: MajikMoney.fromMinor("100", "PHP"), note: "one" };
    await repository.create(first);
    await expect(repository.create({ ...first })).resolves.toMatchObject(first);
    await expect(repository.create({ ...first, note: "changed" })).rejects.toBeInstanceOf(AccountingPersistenceConflictError);
    await expect(repository.create({ ...first, version: 3 })).rejects.toBeInstanceOf(AccountingPersistenceConflictError);
  });

  it("isolates namespaces on a shared SQLite database", async () => {
    const database = new FakeSQLiteDatabase();
    const left = new BaseSnapshotRepository<TestSnapshot>(new SQLitePersistenceSnapshotStorageDriver(database, { namespace: "left" }), "reporting.shared");
    const right = new BaseSnapshotRepository<TestSnapshot>(new SQLitePersistenceSnapshotStorageDriver(database, { namespace: "right" }), "reporting.shared");
    await left.create({ id: "same", version: 1, amount: MajikMoney.fromMinor("10", "PHP"), note: "left" });
    await right.create({ id: "same", version: 1, amount: MajikMoney.fromMinor("10", "PHP"), note: "right" });
    expect((await left.getLatest("same"))?.note).toBe("left");
    expect((await right.getLatest("same"))?.note).toBe("right");
  });

  it("rolls back writes when the provider transaction rejects", async () => {
    const driver = new SQLitePersistenceSnapshotStorageDriver(new FakeSQLiteDatabase());
    await expect(driver.transaction(async (transaction) => {
      await transaction.insert("test.rollback", "snapshot:one", 1, { id: "snapshot:one", version: 1 });
      throw new Error("injected failure");
    })).rejects.toThrow("injected failure");
    const repository = new BaseSnapshotRepository<ImmutableReportingSnapshot>(driver, "test.rollback");
    await expect(repository.get("snapshot:one", 1)).resolves.toBeUndefined();
  });

  it("rejects malformed and non-integer serialized monetary values", () => {
    expect(() => decodeSQLiteSnapshot(JSON.stringify({
      id: "bad-money",
      version: 1,
      amount: { __type: "MajikMoney", amount: "12.5", currency: "PHP" },
    }))).toThrow();

    expect(() => encodeSQLiteSnapshot({
      id: "non-finite",
      version: 1,
      amount: Number.POSITIVE_INFINITY,
    })).toThrow();
  });

  it("rejects migration checksum drift", async () => {
    const database = new FakeSQLiteDatabase();
    const driver = new SQLitePersistenceSnapshotStorageDriver(database);
    await driver.initialize();
    const altered: SQLiteMigration = { version: 1, id: "0001-create-immutable-snapshots", statements: ["CREATE TABLE changed_schema (id TEXT PRIMARY KEY)"] };
    expect(calculateSQLiteMigrationChecksum(altered)).toMatch(/^[a-f0-9]{64}$/);
    await expect(applySQLiteMigrations(database, [altered])).rejects.toBeInstanceOf(AccountingPersistenceConflictError);
  });
});

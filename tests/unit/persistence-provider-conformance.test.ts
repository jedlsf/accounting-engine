import "fake-indexeddb/auto";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAccountingStore } from "../../src/index.js";
import {
  openNodeSQLiteDatabase,
  SQLiteAdapter,
} from "../../src/core/persistence/providers/sqlite/index.js";
import type { NodeSQLiteDatabase } from "../../src/core/persistence/providers/sqlite/index.js";
import {
  IndexedDBAdapter,
  IndexedDBPersistenceSnapshotStorageDriver,
  openIndexedDBDatabase,
} from "../../src/core/persistence/providers/indexeddb/index.js";
import {
  PostgreSQLAdapter,
  PostgreSQLDatabase,
} from "../../src/core/persistence/providers/postgresql/index.js";
import type { PostgreSQLPool } from "../../src/core/persistence/providers/postgresql/index.js";
import type {
  PersistenceProviderConformanceFactory,
  PersistenceProviderTestHandle,
} from "../conformance/persistence-provider-conformance.js";
import { phase3CreateApproved, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";
import { registerPersistenceProviderConformance } from "../conformance/persistence-provider-conformance.js";

type PostgreSQLPoolConstructor = new (options: {
  readonly connectionString: string;
  readonly max: number;
}) => PostgreSQLPool;

const requireFromTest = createRequire(import.meta.url);
let PostgreSQLPoolConstructorValue: PostgreSQLPoolConstructor | undefined;
try {
  const pgModule = requireFromTest("pg") as { readonly Pool?: PostgreSQLPoolConstructor };
  PostgreSQLPoolConstructorValue = pgModule.Pool;
} catch {
  // The PostgreSQL provider suite is opt-in and never makes pg a development dependency.
}

const postgresConnectionString = process.env.ACCOUNTING_ENGINE_POSTGRES_URL;
const postgresAvailable = postgresConnectionString !== undefined &&
  postgresConnectionString.length > 0 &&
  PostgreSQLPoolConstructorValue !== undefined;
const requirePostgreSQL = process.env.ACCOUNTING_ENGINE_REQUIRE_POSTGRES === "1";
const requireSQLite = process.env.ACCOUNTING_ENGINE_REQUIRE_SQLITE === "1";

let sqliteAvailable = false;
let sqliteLoadError: unknown;
try {
  await import("node:sqlite");
  sqliteAvailable = true;
} catch (error) {
  sqliteLoadError = error;
}

if (requireSQLite && !sqliteAvailable) {
  throw new Error(
    "ACCOUNTING_ENGINE_REQUIRE_SQLITE=1 but node:sqlite is unavailable. " +
    "Use a supported Node.js runtime and enable --experimental-sqlite where required.",
    { cause: sqliteLoadError },
  );
}

if (requirePostgreSQL && !postgresAvailable) {
  const reasons = [
    PostgreSQLPoolConstructorValue === undefined ? "the pg client is unavailable" : undefined,
    postgresConnectionString === undefined || postgresConnectionString.length === 0
      ? "ACCOUNTING_ENGINE_POSTGRES_URL is not configured"
      : undefined,
  ].filter((reason): reason is string => reason !== undefined);
  throw new Error("ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1 but " + reasons.join(" and ") + ".");
}

const indexedDBFactory: PersistenceProviderConformanceFactory = {
  async createIndependentPair(namespace) {
    const databaseName = "accounting-conformance-" + randomUUID();
    const [firstDatabase, secondDatabase] = await Promise.all([
      openIndexedDBDatabase(databaseName),
      openIndexedDBDatabase(databaseName),
    ]);
    const firstAdapter = new IndexedDBAdapter(firstDatabase, {
      namespace,
      closeDatabaseOnClose: true,
    });
    const secondAdapter = new IndexedDBAdapter(secondDatabase, {
      namespace,
      closeDatabaseOnClose: true,
    });
    return createHandlePair(firstAdapter, secondAdapter);
  },
};

const sqliteFactory: PersistenceProviderConformanceFactory = {
  async createIndependentPair(namespace) {
    const directory = await mkdtemp(join(tmpdir(), "accounting-engine-conformance-"));
    const filename = join(directory, "provider.sqlite");
    let firstDatabase: NodeSQLiteDatabase | undefined;
    let secondDatabase: NodeSQLiteDatabase | undefined;
    try {
      [firstDatabase, secondDatabase] = await Promise.all([
        openNodeSQLiteDatabase(filename, { busyTimeoutMs: 5_000 }),
        openNodeSQLiteDatabase(filename, { busyTimeoutMs: 5_000 }),
      ]);
      const firstAdapter = new SQLiteAdapter(firstDatabase, {
        namespace,
        closeDatabaseOnClose: true,
      });
      const secondAdapter = new SQLiteAdapter(secondDatabase, {
        namespace,
        closeDatabaseOnClose: true,
      });
      const pair = createHandlePair(firstAdapter, secondAdapter);
      let cleanup: Promise<void> | undefined;
      const closeAll = (): Promise<void> => {
        cleanup ??= (async () => {
          await pair[0].close();
          await pair[1].close();
          await rm(directory, { recursive: true, force: true });
        })();
        return cleanup;
      };
      return [
        { adapter: pair[0].adapter, store: pair[0].store, close: closeAll },
        { adapter: pair[1].adapter, store: pair[1].store, close: closeAll },
      ];
    } catch (error) {
      await Promise.all([
        firstDatabase?.close(),
        secondDatabase?.close(),
      ]);
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
  },
};

const postgresFactory: PersistenceProviderConformanceFactory = {
  async createIndependentPair(namespace) {
    if (PostgreSQLPoolConstructorValue === undefined || postgresConnectionString === undefined) {
      throw new Error("PostgreSQL conformance requires pg and ACCOUNTING_ENGINE_POSTGRES_URL.");
    }
    const firstPool = new PostgreSQLPoolConstructorValue({
      connectionString: postgresConnectionString,
      max: 4,
    });
    const secondPool = new PostgreSQLPoolConstructorValue({
      connectionString: postgresConnectionString,
      max: 4,
    });
    const firstDatabase = new PostgreSQLDatabase(firstPool, {
      maxTransactionRetries: 5,
      retryDelayMs: 5,
    });
    const secondDatabase = new PostgreSQLDatabase(secondPool, {
      maxTransactionRetries: 5,
      retryDelayMs: 5,
    });
    const firstAdapter = new PostgreSQLAdapter(firstDatabase, {
      namespace,
      closeDatabaseOnClose: true,
    });
    const secondAdapter = new PostgreSQLAdapter(secondDatabase, {
      namespace,
      closeDatabaseOnClose: true,
    });
    return createHandlePair(firstAdapter, secondAdapter);
  },
};

registerPersistenceProviderConformance("IndexedDB", indexedDBFactory);

describe.skipIf(!sqliteAvailable)("SQLite provider conformance availability", () => {
  registerPersistenceProviderConformance("SQLite", sqliteFactory);
});

describe.skipIf(!postgresAvailable)("PostgreSQL provider conformance availability", () => {
  registerPersistenceProviderConformance("PostgreSQL", postgresFactory);
});

function createHandlePair(
  firstAdapter: PersistenceProviderTestHandle["adapter"],
  secondAdapter: PersistenceProviderTestHandle["adapter"],
): readonly [PersistenceProviderTestHandle, PersistenceProviderTestHandle] {
  const firstStore = createStore(firstAdapter);
  const secondStore = createStore(secondAdapter);
  return [
    {
      adapter: firstAdapter,
      store: firstStore,
      close: async () => { await firstAdapter.close(); },
    },
    {
      adapter: secondAdapter,
      store: secondStore,
      close: async () => { await secondAdapter.close(); },
    },
  ];
}

function createStore(adapter: PersistenceProviderTestHandle["adapter"]) {
  // Kept local so this test harness depends only on the public provider-neutral factory.
  return createAccountingStore({ adapter });
}




describe("IndexedDB namespace restore failure conformance", () => {
  it("rolls back namespace deletion and earlier inserts when an object-store write fails", async () => {
    const databaseName = "accounting-restore-failure-" + randomUUID();
    const sourceDatabase = await openIndexedDBDatabase(databaseName + "-source");
    const targetDatabase = await openIndexedDBDatabase(databaseName + "-target");
    const sourceAdapter = new IndexedDBAdapter(sourceDatabase, {
      namespace: "tenant-restore-failure",
      closeDatabaseOnClose: true,
    });
    const targetAdapter = new IndexedDBAdapter(targetDatabase, {
      namespace: "tenant-restore-failure",
      closeDatabaseOnClose: true,
    });
    const sourceStore = createAccountingStore({ adapter: sourceAdapter });
    const targetStore = createAccountingStore({ adapter: targetAdapter });

    try {
      const fixture = phase3Fixture();
      const sourcePosted = await phase3PostJournal(sourceStore, {
        id: "journal:indexeddb-restore-failure-source",
        context: fixture.context,
        chart: fixture.chart,
      });
      const targetOnly = await phase3CreateApproved(targetStore, {
        id: "journal:indexeddb-restore-failure-target",
        context: fixture.context,
        chart: fixture.chart,
      });
      const sourceSnapshotDriver = new IndexedDBPersistenceSnapshotStorageDriver(sourceDatabase, {
        namespace: "tenant-restore-failure",
      });
      await sourceSnapshotDriver.transaction((transaction) =>
        transaction.insert("report-artifacts", "artifact:indexeddb-restore-failure", 1, {
          id: "artifact:indexeddb-restore-failure",
          version: 1,
          createdAt: "2026-12-31T10:00:00.000Z",
        }));
      const backup = await sourceAdapter.createBackup();

      const nativeTransaction = targetDatabase.transaction.bind(targetDatabase);
      let failureInjected = false;
      const interceptTransaction = (
        storeNames: string | string[],
        mode?: IDBTransactionMode,
        options?: IDBTransactionOptions,
      ): IDBTransaction => {
        const transaction = nativeTransaction(storeNames, mode, options);
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        if (mode === "readwrite" && names.includes("domainSnapshots")) {
          const nativeObjectStore = transaction.objectStore.bind(transaction);
          Object.defineProperty(transaction, "objectStore", {
            configurable: true,
            value: (name: string): IDBObjectStore => {
              const objectStore = nativeObjectStore(name);
              if (name === "domainSnapshots") {
                const nativeAdd = objectStore.add.bind(objectStore);
                Object.defineProperty(objectStore, "add", {
                  configurable: true,
                  value: (value: unknown, key?: IDBValidKey): IDBRequest<IDBValidKey> => {
                    if (!failureInjected) {
                      failureInjected = true;
                      throw new Error("injected IndexedDB restore failure");
                    }
                    return nativeAdd(value, key);
                  },
                });
              }
              return objectStore;
            },
          });
        }
        return transaction;
      };

      Object.defineProperty(targetDatabase, "transaction", {
        configurable: true,
        value: interceptTransaction,
      });
      try {
        await expect(targetAdapter.restoreBackup(backup))
          .rejects.toThrow("injected IndexedDB restore failure");
      } finally {
        Object.defineProperty(targetDatabase, "transaction", {
          configurable: true,
          value: nativeTransaction,
        });
      }

      expect(failureInjected).toBe(true);
      expect(await targetStore.journals.getJournal(
        fixture.context.ledgerBook.id,
        targetOnly.id,
      )).toBeDefined();
      expect(await targetStore.journals.getJournal(
        fixture.context.ledgerBook.id,
        sourcePosted.id,
      )).toBeUndefined();
      expect(await targetStore.reporting.reportArtifacts.getLatest("artifact:indexeddb-restore-failure"))
        .toBeUndefined();
      expect((await targetStore.generalLedger.queryPostings({
        bookId: fixture.context.ledgerBook.id,
      })).items).toHaveLength(0);
    } finally {
      await sourceAdapter.close();
      await targetAdapter.close();
    }
  });
});

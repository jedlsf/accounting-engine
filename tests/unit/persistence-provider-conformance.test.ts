import "fake-indexeddb/auto";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe } from "vitest";
import {
  openNodeSQLiteDatabase,
  SQLiteAdapter,
} from "../../src/core/persistence/providers/sqlite/index.js";
import type { NodeSQLiteDatabase } from "../../src/core/persistence/providers/sqlite/index.js";
import {
  IndexedDBAdapter,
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

let sqliteAvailable = false;
try {
  await import("node:sqlite");
  sqliteAvailable = true;
} catch {
  // Node releases without node:sqlite skip the real SQLite conformance suite.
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

import { createAccountingStore } from "../../src/index.js";

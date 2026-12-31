import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import { INDEXEDDB_MIGRATION_CHECKSUM, INDEXEDDB_MIGRATION_ID, INDEXEDDB_SCHEMA_VERSION, createIndexedDBStores } from "./schema.js";

/** Supported operations for an IndexedDB object-store transaction. */
export interface IndexedDBTransaction {
  /** Reads one record by its object-store key. */
  get<T>(storeName: string, key: IDBValidKey): Promise<T | undefined>;
  /** Inserts a new record and rejects when its key already exists. */
  add<T>(storeName: string, value: T): Promise<IDBValidKey>;
  /** Inserts or replaces one record. */
  put<T>(storeName: string, value: T): Promise<IDBValidKey>;
  /** Deletes one record by key. */
  delete(storeName: string, key: IDBValidKey): Promise<void>;
  /** Reads records from a store or index with an optional bound. */
  getAll<T>(storeName: string, query?: IDBValidKey | IDBKeyRange, count?: number): Promise<readonly T[]>;
  /** Reads records from an index with an optional bound. */
  getAllFromIndex<T>(storeName: string, indexName: string, query?: IDBValidKey | IDBKeyRange, count?: number): Promise<readonly T[]>;
  /** Deletes every record matching an index query inside this transaction. */
  deleteFromIndex(storeName: string, indexName: string, query: IDBValidKey | IDBKeyRange): Promise<number>;
  /** Iterates an index in key order until the visitor returns false. */
  iterate<T>(storeName: string, indexName: string, query: IDBValidKey | IDBKeyRange | undefined, direction: IDBCursorDirection, visitor: (value: T, primaryKey: IDBValidKey) => boolean): Promise<void>;
  /** Iterates object-store records in key order until the visitor returns false. */
  iterateStore<T>(storeName: string, query: IDBValidKey | IDBKeyRange | undefined, direction: IDBCursorDirection, visitor: (value: T, primaryKey: IDBValidKey) => boolean): Promise<void>;
}

/** Opens an Accounting Engine IndexedDB database and validates its migration ledger. */
export async function openIndexedDBDatabase(name: string, options: IndexedDBOpenOptions = {}): Promise<IDBDatabase> {
  validateDatabaseName(name);
  const factory = options.factory ?? getIndexedDBFactory();
  const version = options.version ?? INDEXEDDB_SCHEMA_VERSION;
  if (!Number.isSafeInteger(version) || version !== INDEXEDDB_SCHEMA_VERSION) {
    throw validation("version", "Only the current IndexedDB schema version is supported by this package release.");
  }
  const request = factory.open(name, version);
  const opened = await new Promise<IDBDatabase>((resolve, reject) => {
    request.onupgradeneeded = (event) => createIndexedDBStores(request.result, request.transaction, event.oldVersion);
    request.onblocked = () => options.onBlocked?.();
    request.onerror = () => reject(request.error ?? new Error("IndexedDB database open failed."));
    request.onsuccess = () => resolve(request.result);
  });
  opened.onversionchange = (event: IDBVersionChangeEvent) => {
    opened.close();
    options.onVersionChange?.(event);
  };
  try {
    await validateMigrationLedger(opened);
    return opened;
  } catch (error) {
    opened.close();
    throw error;
  }
}

/** Runs an operation inside one native IndexedDB transaction with abort-on-error semantics. */
export async function runIndexedDBTransaction<T>(
  database: IDBDatabase,
  storeNames: readonly string[],
  mode: IDBTransactionMode,
  operation: (transaction: IndexedDBTransaction) => Promise<T>,
): Promise<T> {
  const uniqueStores = [...new Set(storeNames)];
  if (uniqueStores.length === 0 || uniqueStores.some((name) => !database.objectStoreNames.contains(name))) {
    throw validation("storeNames", "A transaction must name existing IndexedDB object stores.");
  }
  const native = database.transaction(uniqueStores, mode);
  const completed = new Promise<void>((resolve, reject) => {
    native.oncomplete = () => resolve();
    native.onabort = () => reject(native.error ?? new Error("IndexedDB transaction was aborted."));
    native.onerror = () => reject(native.error ?? new Error("IndexedDB transaction failed."));
  });
  const transaction: IndexedDBTransaction = {
    get: async <TRecord>(storeName: string, key: IDBValidKey) => {
      const value = await requestResult(native.objectStore(storeName).get(key));
      return value as TRecord | undefined;
    },
    add: async <TRecord>(storeName: string, value: TRecord) => requestResult(native.objectStore(storeName).add(value)),
    put: async <TRecord>(storeName: string, value: TRecord) => requestResult(native.objectStore(storeName).put(value)),
    delete: async (storeName: string, key: IDBValidKey) => { await requestResult(native.objectStore(storeName).delete(key)); },
    getAll: async <TRecord>(storeName: string, query?: IDBValidKey | IDBKeyRange, count?: number) => {
      const request = count === undefined ? native.objectStore(storeName).getAll(query) : native.objectStore(storeName).getAll(query, count);
      return await requestResult(request) as readonly TRecord[];
    },
    getAllFromIndex: async <TRecord>(storeName: string, indexName: string, query?: IDBValidKey | IDBKeyRange, count?: number) => {
      const index = native.objectStore(storeName).index(indexName);
      const request = count === undefined ? index.getAll(query) : index.getAll(query, count);
      return await requestResult(request) as readonly TRecord[];
    },
    deleteFromIndex: async (storeName: string, indexName: string, query: IDBValidKey | IDBKeyRange) =>
      deleteCursor(native.objectStore(storeName).index(indexName).openCursor(query)),
    iterate: async <TRecord>(storeName: string, indexName: string, query: IDBValidKey | IDBKeyRange | undefined, direction: IDBCursorDirection, visitor: (value: TRecord, primaryKey: IDBValidKey) => boolean) =>
      iterateRequest(native.objectStore(storeName).index(indexName).openCursor(query, direction), visitor),
    iterateStore: async <TRecord>(storeName: string, query: IDBValidKey | IDBKeyRange | undefined, direction: IDBCursorDirection, visitor: (value: TRecord, primaryKey: IDBValidKey) => boolean) =>
      iterateRequest(native.objectStore(storeName).openCursor(query, direction), visitor),
  };
  try {
    const result = await operation(transaction);
    await completed;
    return result;
  } catch (error) {
    try { native.abort(); } catch { /* The transaction may already have committed or aborted. */ }
    await completed.catch(() => undefined);
    throw error;
  }
}

/** Closes an IndexedDB connection when the owning adapter is shut down. */
export function closeIndexedDBDatabase(database: IDBDatabase): void { database.close(); }

/** Resolves an IndexedDB request without losing its typed result. */
export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

/** Creates a bounded key range for a string prefix in a compound key. */
export function indexedDBPrefixRange(prefix: readonly (string | number)[]): IDBKeyRange {
  if (prefix.length === 0) throw validation("prefix", "A compound-key prefix cannot be empty.");
  const lower = [...prefix];
  const upper = [...prefix.slice(0, -1), String(prefix[prefix.length - 1]) + "\uffff"];
  return IDBKeyRange.bound(lower, upper);
}

async function validateMigrationLedger(database: IDBDatabase): Promise<void> {
  const transaction = database.transaction(["migrations"], "readonly");
  const completed = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Migration validation transaction aborted."));
    transaction.onerror = () => reject(transaction.error ?? new Error("Migration validation transaction failed."));
  });
  const row = await requestResult(transaction.objectStore("migrations").get(INDEXEDDB_SCHEMA_VERSION)) as
    | { readonly version?: number; readonly migrationId?: string; readonly checksum?: string }
    | undefined;
  await completed;
  if (row?.version !== INDEXEDDB_SCHEMA_VERSION || row.migrationId !== INDEXEDDB_MIGRATION_ID || row.checksum !== INDEXEDDB_MIGRATION_CHECKSUM) {
    throw new AccountingPersistenceConflictError("IndexedDB migration history is missing or has a checksum mismatch.", { version: INDEXEDDB_SCHEMA_VERSION });
  }
}

function iterateRequest<T>(
  request: IDBRequest<IDBCursorWithValue | null>,
  visitor: (value: T, primaryKey: IDBValidKey) => boolean,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error("IndexedDB cursor request failed."));
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor === null) { resolve(); return; }
      let shouldContinue: boolean;
      try { shouldContinue = visitor(cursor.value as T, cursor.primaryKey); }
      catch (error) { reject(error); return; }
      if (shouldContinue) cursor.continue(); else resolve();
    };
  });
}

function deleteCursor(request: IDBRequest<IDBCursorWithValue | null>): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    let deleted = 0;
    request.onerror = () => reject(request.error ?? new Error("IndexedDB delete cursor failed."));
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor === null) { resolve(deleted); return; }
      const deletion = cursor.delete();
      deletion.onerror = () => reject(deletion.error ?? new Error("IndexedDB cursor delete failed."));
      deleted += 1;
      cursor.continue();
    };
  });
}

function getIndexedDBFactory(): IDBFactory {
  if (typeof indexedDB === "undefined") throw validation("indexedDB", "IndexedDB is unavailable in this runtime; supply an IDBFactory or use a browser/worker context.");
  return indexedDB;
}
function validateDatabaseName(name: string): void {
  if (typeof name !== "string" || name.trim().length === 0 || name.length > 128) throw validation("name", "IndexedDB database name must contain between 1 and 128 characters.");
}
function validation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{ code: "invalid-value", path, message }]);
}

/** Options for opening the provider database. */
export interface IndexedDBOpenOptions {
  /** Explicit IndexedDB factory, useful for isolated runtimes and tests. */
  readonly factory?: IDBFactory;
  /** Database version. Only the schema version shipped by this package is accepted. */
  readonly version?: number;
  /** Called when another open connection blocks a schema upgrade. */
  readonly onBlocked?: () => void;
  /** Called when a newer application version requests an upgrade; this connection closes first. */
  readonly onVersionChange?: (event: IDBVersionChangeEvent) => void;
}

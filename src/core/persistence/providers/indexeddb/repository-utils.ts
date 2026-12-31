import {
  AccountingPersistenceConflictError,
  AccountingPersistenceCursorError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { IndexedDBTransaction } from "./database.js";
import { decodeIndexedDBSnapshot, encodeIndexedDBSnapshot, sameIndexedDBJson, stableIndexedDBJson } from "./serialization.js";

export interface IndexedDBDomainSnapshot<T> {
  readonly version: number;
  readonly value: T;
}

export interface IndexedDBDomainSnapshotRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scopeId: string;
  readonly recordId: string;
  readonly version: number;
  readonly status?: string;
  readonly accountingPeriodId?: string;
  readonly accountingDate?: string;
  readonly accountId?: string;
  readonly lineNumber?: number;
  readonly payloadJson: string;
}

export interface IndexedDBBatchRecord<T> {
  readonly batchId: string;
  readonly requestFingerprint: string;
  readonly value: T;
}

export interface IndexedDBBatchRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scopeId: string;
  readonly idempotencyKey: string;
  readonly batchId: string;
  readonly requestFingerprint: string;
  readonly payloadJson: string;
}

export interface IndexedDBRevisionRow {
  readonly namespace: string;
  readonly collection: string;
  readonly scopeId: string;
  readonly revision: number;
}

export async function readLatestDomainSnapshot<T>(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
): Promise<IndexedDBDomainSnapshot<T> | undefined> {
  const row = await transaction.get<IndexedDBDomainSnapshotRow>(
    "domainHeads",
    [namespace, collection, scopeId, recordId],
  );
  if (row === undefined) return undefined;
  return { version: row.version, value: decodeIndexedDBSnapshot(row.payloadJson) as T };
}

export async function readExactDomainSnapshot<T>(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  version: number,
): Promise<T | undefined> {
  const row = await transaction.get<IndexedDBDomainSnapshotRow>(
    "domainSnapshots",
    [namespace, collection, scopeId, recordId, version],
  );
  return row === undefined ? undefined : decodeIndexedDBSnapshot(row.payloadJson) as T;
}

/** Appends immutable history and advances its current-head record in the caller's transaction. */
export async function insertDomainSnapshot(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  version: number,
  value: unknown,
  metadata: {
    readonly status?: string;
    readonly accountingPeriodId?: string;
    readonly accountingDate?: string;
    readonly accountId?: string;
    readonly lineNumber?: number;
  } = {},
): Promise<void> {
  const payloadJson = encodeIndexedDBSnapshot(value);
  const row: IndexedDBDomainSnapshotRow = {
    namespace,
    collection,
    scopeId,
    recordId,
    version,
    payloadJson,
    ...metadata,
  };
  await transaction.add("domainSnapshots", row);
  await transaction.put("domainHeads", row);
}

export async function readIndexedDBRevision(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
): Promise<number> {
  const row = await transaction.get<IndexedDBRevisionRow>("revisions", [namespace, collection, scopeId]);
  return row?.revision ?? 0;
}

/** Increments a revision under the caller's native IndexedDB readwrite transaction. */
export async function incrementIndexedDBRevision(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
): Promise<number> {
  const current = await readIndexedDBRevision(transaction, namespace, collection, scopeId);
  const next = current + 1;
  if (!Number.isSafeInteger(next)) {
    throw new AccountingPersistenceValidationError([{ code: "out-of-range", path: "revision", message: "Persistence revision exceeded the safe integer range." }]);
  }
  await transaction.put("revisions", { namespace, collection, scopeId, revision: next } satisfies IndexedDBRevisionRow);
  return next;
}

export async function readIndexedDBBatchRecord<T>(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  keyColumn: "idempotencyKey" | "batchId",
  key: string,
): Promise<IndexedDBBatchRecord<T> | undefined> {
  const row = keyColumn === "idempotencyKey"
    ? await transaction.get<IndexedDBBatchRow>("batchRecords", [namespace, collection, scopeId, key])
    : await transaction.getAllFromIndex<IndexedDBBatchRow>(
        "batchRecords",
        "byBatchId",
        IDBKeyRange.only([namespace, collection, scopeId, key]),
        1,
      ).then((rows) => rows[0]);
  if (row === undefined) return undefined;
  return {
    batchId: row.batchId,
    requestFingerprint: row.requestFingerprint,
    value: decodeIndexedDBSnapshot(row.payloadJson) as T,
  };
}

export async function insertIndexedDBBatchRecord(
  transaction: IndexedDBTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  idempotencyKey: string,
  batchId: string,
  requestFingerprint: string,
  value: unknown,
): Promise<void> {
  await transaction.add("batchRecords", {
    namespace,
    collection,
    scopeId,
    idempotencyKey,
    batchId,
    requestFingerprint,
    payloadJson: encodeIndexedDBSnapshot(value),
  } satisfies IndexedDBBatchRow);
}

export interface IndexedDBCursorPayload {
  readonly revision: number;
  readonly filter: string;
  readonly after: string;
}

/** Creates an opaque cursor pinned to the repository revision and canonical query filters. */
export function createIndexedDBCursor(revision: number, filter: string, after: string): string {
  return encodeURIComponent(JSON.stringify({ revision, filter, after } satisfies IndexedDBCursorPayload));
}

/** Validates a cursor and returns its deterministic last-seen sort key. */
export function readIndexedDBCursor(
  cursor: string | undefined,
  revision: number,
  filter: string,
): string | undefined {
  if (cursor === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(cursor)) as unknown;
  } catch {
    throw new AccountingPersistenceCursorError("Query cursor is malformed.");
  }
  if (parsed === null || typeof parsed !== "object") throw new AccountingPersistenceCursorError("Query cursor is malformed.");
  const payload = parsed as Record<string, unknown>;
  if (payload.revision !== revision || payload.filter !== filter || typeof payload.after !== "string") {
    throw new AccountingPersistenceCursorError("Query cursor is stale or belongs to a different filter.", { expectedRevision: revision });
  }
  return payload.after;
}

/** Validates the shared bounded page-size contract. */
export function indexedDBPageLimit(value: number | undefined): number {
  const limit = value ?? 100;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
    throw new AccountingPersistenceValidationError([{ code: "resource-limit", path: "limit", message: "Page size must be an integer between 1 and 500." }]);
  }
  return limit;
}

/** Validates an inclusive-start/exclusive-end accounting date range. */
export function validateIndexedDBDateRange(from: string | undefined, toExclusive: string | undefined): void {
  if (from !== undefined && toExclusive !== undefined && from >= toExclusive) {
    throw new AccountingPersistenceValidationError([{ code: "out-of-range", path: "accountingDateToExclusive", message: "The exclusive end date must be later than the inclusive start date." }]);
  }
}

/** Canonical locale-independent JSON for request and source fingerprints. */
export function stableIndexedDBValue(value: unknown): string {
  return stableIndexedDBJson(value);
}

/** Compares values with canonical MajikMoney-aware serialization. */
export function sameIndexedDBValue(left: unknown, right: unknown): boolean {
  return sameIndexedDBJson(left, right);
}

/** Produces a collision-safe composite scope key for period-related snapshots. */
export function indexedDBScopeKey(...parts: readonly string[]): string {
  return JSON.stringify(parts);
}

/** Throws when the latest snapshot's stored identity differs from its requested key. */
export function assertIndexedDBSnapshotIdentity(
  value: { readonly id: string; readonly version: number },
  id: string,
  version: number,
): void {
  if (value.id !== id || value.version !== version) {
    throw new AccountingPersistenceConflictError("IndexedDB snapshot identity does not match its storage key.", {
      requestedId: id,
      requestedVersion: version,
      actualId: value.id,
      actualVersion: value.version,
    });
  }
}

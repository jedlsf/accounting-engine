import {
  AccountingPersistenceCursorError,
  AccountingPersistenceValidationError,
} from "../../errors.js";
import type { PostgreSQLTransaction } from "./database.js";
import { decodePostgreSQLSnapshot, encodePostgreSQLSnapshot } from "./serialization.js";

export interface PostgreSQLDomainSnapshot<T> {
  readonly version: number;
  readonly value: T;
}

export interface PostgreSQLDomainSnapshotMetadata {
  readonly status?: string;
  readonly accountingPeriodId?: string;
  readonly accountingDate?: string;
  readonly accountId?: string;
  readonly lineNumber?: number;
}

export interface PostgreSQLBatchRecord<T> {
  readonly batchId: string;
  readonly requestFingerprint: string;
  readonly value: T;
}

export interface PostgreSQLBatchRow {
  readonly batch_id: string;
  readonly request_fingerprint: string;
  readonly payload_json: string;
}

interface RevisionRow {
  readonly revision: number;
}

interface DomainSnapshotRow {
  readonly version: number;
  readonly payload_json: string;
}

export async function readLatestDomainSnapshot<T>(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
): Promise<PostgreSQLDomainSnapshot<T> | undefined> {
  const row = await transaction.get<DomainSnapshotRow>(
    "SELECT version, payload_json FROM accounting_engine_domain_snapshots WHERE namespace = ? AND collection = ? AND scope_id = ? AND record_id = ? ORDER BY version DESC LIMIT 1",
    [namespace, collection, scopeId, recordId],
  );
  if (row === undefined) return undefined;
  return { version: row.version, value: decodePostgreSQLSnapshot(row.payload_json) as T };
}

export async function readExactDomainSnapshot<T>(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  version: number,
): Promise<T | undefined> {
  const row = await transaction.get<DomainSnapshotRow>(
    "SELECT version, payload_json FROM accounting_engine_domain_snapshots WHERE namespace = ? AND collection = ? AND scope_id = ? AND record_id = ? AND version = ?",
    [namespace, collection, scopeId, recordId, version],
  );
  return row === undefined ? undefined : decodePostgreSQLSnapshot(row.payload_json) as T;
}

export async function insertDomainSnapshot(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  version: number,
  value: unknown,
  metadata: PostgreSQLDomainSnapshotMetadata = {},
): Promise<void> {
  await transaction.run(
    "INSERT INTO accounting_engine_domain_snapshots (namespace, collection, scope_id, record_id, version, status, accounting_period_id, accounting_date, account_id, line_number, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      namespace,
      collection,
      scopeId,
      recordId,
      version,
      metadata.status ?? null,
      metadata.accountingPeriodId ?? null,
      metadata.accountingDate ?? null,
      metadata.accountId ?? null,
      metadata.lineNumber ?? null,
      encodePostgreSQLSnapshot(value),
      new Date().toISOString(),
    ],
  );
}

export async function readPostgreSQLRevision(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
): Promise<number> {
  const row = await transaction.get<RevisionRow>(
    "SELECT revision FROM accounting_engine_revisions WHERE namespace = ? AND collection = ? AND scope_id = ?",
    [namespace, collection, scopeId],
  );
  return row?.revision ?? 0;
}

/** Must be called inside the caller's provider-native IMMEDIATE transaction. */
export async function incrementPostgreSQLRevision(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
): Promise<number> {
  const current = await readPostgreSQLRevision(transaction, namespace, collection, scopeId);
  const next = current + 1;
  if (!Number.isSafeInteger(next)) {
    throw new AccountingPersistenceValidationError([{
      code: "out-of-range",
      path: "revision",
      message: "Persistence revision exceeded the safe integer range.",
    }]);
  }
  if (current === 0) {
    await transaction.run(
      "INSERT INTO accounting_engine_revisions (namespace, collection, scope_id, revision) VALUES (?, ?, ?, ?)",
      [namespace, collection, scopeId, next],
    );
  } else {
    await transaction.run(
      "UPDATE accounting_engine_revisions SET revision = ? WHERE namespace = ? AND collection = ? AND scope_id = ?",
      [next, namespace, collection, scopeId],
    );
  }
  return next;
}

export async function readPostgreSQLBatchRecord<T>(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  keyColumn: "idempotency_key" | "batch_id",
  key: string,
): Promise<PostgreSQLBatchRecord<T> | undefined> {
  const column = keyColumn === "idempotency_key" ? "idempotency_key" : "batch_id";
  const row = await transaction.get<PostgreSQLBatchRow>(
    `SELECT batch_id, request_fingerprint, payload_json FROM accounting_engine_batch_records WHERE namespace = ? AND collection = ? AND scope_id = ? AND ${column} = ?`,
    [namespace, collection, scopeId, key],
  );
  if (row === undefined) return undefined;
  return {
    batchId: row.batch_id,
    requestFingerprint: row.request_fingerprint,
    value: decodePostgreSQLSnapshot(row.payload_json) as T,
  };
}

export async function insertPostgreSQLBatchRecord(
  transaction: PostgreSQLTransaction,
  namespace: string,
  collection: string,
  scopeId: string,
  idempotencyKey: string,
  batchId: string,
  requestFingerprint: string,
  value: unknown,
): Promise<void> {
  await transaction.run(
    "INSERT INTO accounting_engine_batch_records (namespace, collection, scope_id, idempotency_key, batch_id, request_fingerprint, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      namespace,
      collection,
      scopeId,
      idempotencyKey,
      batchId,
      requestFingerprint,
      encodePostgreSQLSnapshot(value),
      new Date().toISOString(),
    ],
  );
}

export interface PostgreSQLCursorPayload {
  readonly revision: number;
  readonly filter: string;
  readonly after: string;
}

export function createPostgreSQLCursor(revision: number, filter: string, after: string): string {
  return encodeURIComponent(JSON.stringify({ revision, filter, after } satisfies PostgreSQLCursorPayload));
}

export function readPostgreSQLCursor(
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
  if (parsed === null || typeof parsed !== "object") {
    throw new AccountingPersistenceCursorError("Query cursor is malformed.");
  }
  const payload = parsed as Record<string, unknown>;
  if (payload.revision !== revision || payload.filter !== filter || typeof payload.after !== "string") {
    throw new AccountingPersistenceCursorError("Query cursor is stale or belongs to a different filter.", {
      expectedRevision: revision,
    });
  }
  return payload.after;
}

export function postgresqlPageLimit(value: number | undefined): number {
  const limit = value ?? 100;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
    throw new AccountingPersistenceValidationError([{
      code: "resource-limit",
      path: "limit",
      message: "Page size must be an integer between 1 and 500.",
    }]);
  }
  return limit;
}

export function validatePostgreSQLDateRange(from: string | undefined, toExclusive: string | undefined): void {
  if (from !== undefined && toExclusive !== undefined && from >= toExclusive) {
    throw new AccountingPersistenceValidationError([{
      code: "out-of-range",
      path: "accountingDateToExclusive",
      message: "The exclusive end date must be later than the inclusive start date.",
    }]);
  }
}

export function stablePostgreSQLJson(value: unknown): string {
  // Snapshot storage requires a plain-object root, but canonical comparisons also
  // cover event arrays and nested values. Wrap the value to reuse the same safe
  // MajikMoney-aware codec without imposing a root-object restriction on callers.
  const normalized = JSON.parse(encodePostgreSQLSnapshot({ value })) as { readonly value?: unknown };
  const serialized = JSON.stringify(sortKeys(normalized.value));
  if (serialized === undefined) throw new TypeError("Accounting persistence payload could not be serialized.");
  return serialized;
}

export function samePostgreSQLJson(left: unknown, right: unknown): boolean {
  return stablePostgreSQLJson(left) === stablePostgreSQLJson(right);
}

export function postgresqlScopeKey(...parts: readonly string[]): string {
  return JSON.stringify(parts);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(source).sort().map((key) => [key, sortKeys(source[key])]));
  }
  return value;
}

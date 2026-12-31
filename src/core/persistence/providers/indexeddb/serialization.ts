import { MajikMoney } from "@thezelijah/majik-money";
import { AccountingPersistenceValidationError } from "../../errors.js";

/** Maximum serialized size accepted for one IndexedDB snapshot payload. */
export const INDEXEDDB_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 64;

/** Serializes a plain immutable record while preserving MajikMoney minor units exactly. */
export function encodeIndexedDBSnapshot(value: unknown): string {
  assertRecord(value, "snapshot");
  const normalized = normalize(value, 0, new WeakSet<object>());
  const json = JSON.stringify(normalized);
  if (typeof json !== "string") throw validation("snapshot", "Snapshot data could not be serialized.");
  if (byteLength(json) > INDEXEDDB_SNAPSHOT_MAX_BYTES) {
    throw validation("snapshot", "Snapshot exceeds the " + INDEXEDDB_SNAPSHOT_MAX_BYTES + "-byte storage limit.");
  }
  return json;
}

/** Rehydrates and validates a stored snapshot without using Node-only APIs. */
export function decodeIndexedDBSnapshot(json: string): unknown {
  if (typeof json !== "string" || byteLength(json) > INDEXEDDB_SNAPSHOT_MAX_BYTES) {
    throw validation("snapshot", "Stored snapshot is missing or exceeds the storage size limit.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw validation("snapshot", "Stored snapshot contains malformed JSON.");
  }
  assertRecord(parsed, "snapshot");
  return revive(parsed, 0);
}

/** Returns a canonical key-ordered JSON representation for deterministic comparisons. */
export function stableIndexedDBJson(value: unknown): string {
  const wrapped = JSON.parse(encodeIndexedDBSnapshot({ value })) as { readonly value?: unknown };
  return JSON.stringify(sortKeys(wrapped.value));
}

/** Compares values through the provider's MajikMoney-aware canonical representation. */
export function sameIndexedDBJson(left: unknown, right: unknown): boolean {
  return stableIndexedDBJson(left) === stableIndexedDBJson(right);
}

function normalize(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (depth > MAX_DEPTH) throw validation("snapshot", "Snapshot exceeds the maximum supported nesting depth.");
  if (value instanceof MajikMoney) {
    return { __type: "MajikMoney", amount: value.toMinorString(), currency: value.currency.code };
  }
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw validation("snapshot", "Snapshot contains a non-finite number.");
    if (typeof value === "bigint" || typeof value === "function" || typeof value === "symbol" || typeof value === "undefined") {
      throw validation("snapshot", "Snapshot contains an unsupported value.");
    }
    return value;
  }
  if (seen.has(value)) throw validation("snapshot", "Cyclic snapshot values are not supported.");
  seen.add(value);
  let result: unknown;
  if (Array.isArray(value)) result = value.map((item: unknown) => normalize(item, depth + 1, seen));
  else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw validation("snapshot", "Snapshots may contain only plain records, arrays, primitives, and MajikMoney values.");
    result = Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, normalize(item, depth + 1, seen)]));
  }
  seen.delete(value);
  return result;
}

function revive(value: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) throw validation("snapshot", "Stored snapshot exceeds the maximum supported nesting depth.");
  if (Array.isArray(value)) return value.map((item: unknown) => revive(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.__type === "MajikMoney") {
      if (typeof record.amount !== "string" || !/^-?(?:0|[1-9][0-9]*)$/.test(record.amount) || typeof record.currency !== "string") {
        throw validation("snapshot", "Stored MajikMoney must contain a canonical integer amount and currency code.");
      }
      try {
        return MajikMoney.parseFromJSON({ __type: "MajikMoney", amount: record.amount, currency: record.currency });
      } catch {
        throw validation("snapshot", "Stored MajikMoney contains an unsupported currency or invalid amount.");
      }
    }
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, revive(item, depth + 1)]));
  }
  if (typeof value === "number" && !Number.isFinite(value)) throw validation("snapshot", "Stored snapshot contains a non-finite number.");
  return value;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, sortKeys(record[key])]));
  }
  return value;
}

function assertRecord(value: unknown, path: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw validation(path, "A persisted snapshot must be a plain object.");
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function validation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{ code: "invalid-value", path, message }]);
}

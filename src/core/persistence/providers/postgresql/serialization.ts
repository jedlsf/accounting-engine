import { Buffer } from "node:buffer";
import { MajikMoney } from "@thezelijah/majik-money";
import { AccountingPersistenceValidationError } from "../../errors.js";

/** Maximum serialized bytes for one immutable PostgreSQL snapshot. */
export const POSTGRESQL_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;
const POSTGRESQL_SNAPSHOT_MAX_DEPTH = 64;

/**
 * Serializes immutable snapshot data. MajikMoney is encoded explicitly using
 * toMinorString(), so even very large amounts remain canonical integer strings.
 */
export function encodePostgreSQLSnapshot(value: unknown): string {
  assertSnapshotObject(value);
  const normalized = normalizeSnapshotValue(value, 0, new WeakSet<object>());
  let json: string | undefined;
  try {
    json = JSON.stringify(normalized);
  } catch {
    throw persistenceValidation("snapshot", "Snapshot data must be serializable JSON without cycles or unsupported values.");
  }
  if (json === undefined) {
    throw persistenceValidation("snapshot", "Snapshot data could not be serialized.");
  }
  const bytes = Buffer.byteLength(json, "utf8");
  if (bytes > POSTGRESQL_SNAPSHOT_MAX_BYTES) {
    throw persistenceValidation(
      "snapshot",
      "Serialized snapshot exceeds the " + POSTGRESQL_SNAPSHOT_MAX_BYTES + "-byte storage limit.",
    );
  }
  return json;
}

/** Rehydrates stored MajikMoney markers after validating untrusted JSON. */
export function decodePostgreSQLSnapshot(json: string): unknown {
  if (typeof json !== "string" || Buffer.byteLength(json, "utf8") > POSTGRESQL_SNAPSHOT_MAX_BYTES) {
    throw persistenceValidation("snapshot", "Stored snapshot is missing or exceeds the storage size limit.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw persistenceValidation("snapshot", "Stored snapshot contains malformed JSON.");
  }
  assertSnapshotObject(parsed);
  return reviveSnapshotValue(parsed, 0);
}

function normalizeSnapshotValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (depth > POSTGRESQL_SNAPSHOT_MAX_DEPTH) {
    throw persistenceValidation("snapshot", "Snapshot exceeds the maximum supported nesting depth.");
  }
  if (value instanceof MajikMoney) {
    return {
      __type: "MajikMoney",
      amount: value.toMinorString(),
      currency: value.currency.code,
    };
  }
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw persistenceValidation("snapshot", "Snapshot contains a non-finite number.");
    }
    if (typeof value === "bigint" || typeof value === "function" || typeof value === "symbol") {
      throw persistenceValidation("snapshot", "Snapshot contains an unsupported value.");
    }
    return value;
  }
  if (seen.has(value)) {
    throw persistenceValidation("snapshot", "Cyclic snapshot values are not supported.");
  }
  seen.add(value);
  let normalized: unknown;
  if (Array.isArray(value)) {
    normalized = value.map((item: unknown) => normalizeSnapshotValue(item, depth + 1, seen));
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw persistenceValidation("snapshot", "Snapshots may contain only plain records, arrays, primitives, and MajikMoney values.");
    }
    normalized = Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([key, item]) => [key, normalizeSnapshotValue(item, depth + 1, seen)]),
    );
  }
  seen.delete(value);
  return normalized;
}

function reviveSnapshotValue(value: unknown, depth: number): unknown {
  if (depth > POSTGRESQL_SNAPSHOT_MAX_DEPTH) {
    throw persistenceValidation("snapshot", "Stored snapshot exceeds the maximum supported nesting depth.");
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => reviveSnapshotValue(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.__type === "MajikMoney") {
      if (typeof record.amount !== "string" ||
          !/^-?(?:0|[1-9][0-9]*)$/.test(record.amount) ||
          typeof record.currency !== "string") {
        throw persistenceValidation("snapshot", "Stored MajikMoney values must contain a canonical integer minor-unit string and currency code.");
      }
      try {
        return MajikMoney.parseFromJSON({
          __type: "MajikMoney",
          amount: record.amount,
          currency: record.currency,
        });
      } catch {
        throw persistenceValidation("snapshot", "Stored MajikMoney value contains an unsupported currency or invalid amount.");
      }
    }
    return Object.fromEntries(
      Object.entries(record).map(([key, item]) => [key, reviveSnapshotValue(item, depth + 1)]),
    );
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw persistenceValidation("snapshot", "Stored snapshot contains a non-finite number.");
  }
  return value;
}

function assertSnapshotObject(value: unknown): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw persistenceValidation("snapshot", "A persisted snapshot must be a plain object.");
  }
}

function persistenceValidation(path: string, message: string): AccountingPersistenceValidationError {
  return new AccountingPersistenceValidationError([{
    code: "invalid-value",
    path,
    message,
  }]);
}

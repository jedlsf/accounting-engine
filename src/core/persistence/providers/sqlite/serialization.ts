import { Buffer } from "node:buffer";
import { MajikMoney } from "@thezelijah/majik-money";
import { AccountingPersistenceValidationError } from "../../errors.js";

/** Maximum serialized bytes for one immutable SQLite snapshot. */
export const SQLITE_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;
const SQLITE_SNAPSHOT_MAX_DEPTH = 64;

/**
 * Serializes JSON-compatible snapshot data. MajikMoney.toJSON() emits exact
 * minor-unit strings; no monetary amount is converted to a JavaScript number.
 */
export function encodeSQLiteSnapshot(value: unknown): string {
  assertSnapshotObject(value);
  validateEncodableValue(value, 0, new WeakSet<object>());

  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    throw persistenceValidation("snapshot", "Snapshot data must be serializable JSON without cycles or unsupported values.");
  }
  if (json === undefined) {
    throw persistenceValidation("snapshot", "Snapshot data could not be serialized.");
  }
  const bytes = Buffer.byteLength(json, "utf8");
  if (bytes > SQLITE_SNAPSHOT_MAX_BYTES) {
    throw persistenceValidation(
      "snapshot",
      "Serialized snapshot exceeds the " + SQLITE_SNAPSHOT_MAX_BYTES + "-byte storage limit.",
    );
  }
  return json;
}

/**
 * Parses stored JSON and restores MajikMoney instances using the public
 * parseFromJSON factory. The stored representation is treated as untrusted.
 */
export function decodeSQLiteSnapshot(json: string): unknown {
  if (typeof json !== "string" || Buffer.byteLength(json, "utf8") > SQLITE_SNAPSHOT_MAX_BYTES) {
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

function validateEncodableValue(value: unknown, depth: number, seen: WeakSet<object>): void {
  if (depth > SQLITE_SNAPSHOT_MAX_DEPTH) {
    throw persistenceValidation("snapshot", "Snapshot exceeds the maximum supported nesting depth.");
  }
  if (value instanceof MajikMoney || value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw persistenceValidation("snapshot", "Snapshot contains a non-finite number.");
    }
    if (typeof value === "bigint" || typeof value === "function" || typeof value === "symbol") {
      throw persistenceValidation("snapshot", "Snapshot contains an unsupported value.");
    }
    return;
  }
  if (seen.has(value)) {
    throw persistenceValidation("snapshot", "Cyclic snapshot values are not supported.");
  }
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) validateEncodableValue(item, depth + 1, seen);
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw persistenceValidation("snapshot", "Snapshots may contain only plain records, arrays, primitives, and MajikMoney values.");
    }
    for (const item of Object.values(value as Record<string, unknown>)) {
      validateEncodableValue(item, depth + 1, seen);
    }
  }
  seen.delete(value);
}

function reviveSnapshotValue(value: unknown, depth: number): unknown {
  if (depth > SQLITE_SNAPSHOT_MAX_DEPTH) {
    throw persistenceValidation("snapshot", "Stored snapshot exceeds the maximum supported nesting depth.");
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => reviveSnapshotValue(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.__type === "MajikMoney") {
      if (typeof record.amount !== "string" || !/^-?(?:0|[1-9][0-9]*)$/.test(record.amount) || typeof record.currency !== "string") {
        throw persistenceValidation("snapshot", "Stored MajikMoney values must contain an exact minor-unit string and currency code.");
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

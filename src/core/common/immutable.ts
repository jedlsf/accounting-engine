import { MajikMoney } from "@thezelijah/majik-money";

/**
 * Clones plain JSON-like data and recursively freezes the clone.
 *
 * Accounting definitions are intentionally restricted to primitive values,
 * arrays, and plain records. This helper does not preserve class instances,
 * prototypes, Maps, Sets, Dates, or functions.
 *
 * @param value Plain immutable-data input.
 * @returns A detached, recursively frozen clone.
 */
export function cloneAndFreeze<T>(value: T): T {
  return freezeRecursively(cloneValue(value));
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => cloneValue(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const clone: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      clone[key] = cloneValue(item);
    }
    return clone as T;
  }
  return value;
}

function freezeRecursively<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) {
      freezeRecursively(item);
    }
    Object.freeze(value);
  }
  return value;
}


/**
 * Clone and freeze accounting records while preserving MajikMoney value objects.
 *
 * The plain-data clone intentionally remains unchanged for definitions that
 * prohibit class instances. Lifecycle projections also contain MajikMoney,
 * whose methods must remain available after snapshot creation.
 *
 * @param value Accounting data containing plain records, arrays and MajikMoney values.
 * @returns A detached, recursively frozen record with cloned, frozen money values.
 */
export function cloneAndFreezeWithMoney<T>(value: T): T {
  return freezeAccountingValue(cloneAccountingValue(value));
}

function cloneAccountingValue<T>(value: T): T {
  if (value instanceof MajikMoney) {
    const clone = MajikMoney.fromMinor(value.toMinorString(), value.currency.code);
    return Object.freeze(clone) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => cloneAccountingValue(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    const clone: Record<string, unknown> = prototype === null ? Object.create(null) as Record<string, unknown> : {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      clone[key] = cloneAccountingValue(item);
    }
    return clone as T;
  }
  return value;
}

function freezeAccountingValue<T>(value: T): T {
  if (Array.isArray(value)) {
    for (const item of value) freezeAccountingValue(item);
    return Object.freeze(value);
  }
  if (value !== null && typeof value === "object") {
    if (value instanceof MajikMoney) return value;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    for (const item of Object.values(value as Record<string, unknown>)) {
      freezeAccountingValue(item);
    }
    return Object.freeze(value);
  }
  return value;
}

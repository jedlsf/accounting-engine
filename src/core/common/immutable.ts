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

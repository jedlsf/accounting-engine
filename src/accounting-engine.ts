/**
 * Curated public facade for Accounting Engine.
 *
 * Domain APIs are exported here as their implementation phases are completed.
 * The foundation release exposes package identity without implying that
 * the general ledger or any statutory accounting capability is implemented.
 */
export const ACCOUNTING_ENGINE_PACKAGE_NAME =
  "@thezelijah/accounting-engine" as const;

/** Public accounting core exports. */
export * from "./core/index.js";

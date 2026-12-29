/**
 * Curated public facade for Accounting Engine.
 *
 * Only implemented and documented domain contracts are exported. Future
 * domain scaffolds remain unexported until their roadmap phase is implemented.
 */
export const ACCOUNTING_ENGINE_PACKAGE_NAME =
  "@thezelijah/accounting-engine" as const;

/** Public accounting core exports. */
export * from "./core/index.js";

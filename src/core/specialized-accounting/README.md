# Specialized Accounting Foundations

> **Status:** In progress; not a supported public API. The reviewed branch contains `foundations.ts`, but the module barrel and policy/error dependencies it imports are not yet present. Package typecheck/build and consumer imports are therefore not verified.

## Purpose

This directory is the shared experimental foundation for Wave D specialized accounting. It currently groups a small number of source-backed accounting primitives while full domain boundaries are developed separately. It must not become a catch-all home for every sector-specific rule.

## Prototype capabilities in the current branch

- Rational foreign-currency quote representation, exact BigInt minor-unit conversion with explicit rounding, and remeasurement difference output.
- Caller-valued lease initial balances and ordered schedule lines, plus recognition validation against supplied journal links.
- Reciprocal intercompany receivable/payable balance snapshots and matching outcomes.
- Restricted/unrestricted fund definition and source-linked movement balance aggregation.
- Metadata-only specialized framework and regulatory-overlay catalogues with exact-ID lookups.
- Report-artifact evidence manifest creation; `submitted-by-consumer` is consumer-provided evidence, not regulator acceptance.
- Tax-assessment journal recorder for an externally determined assessment, a government-effect/journal validator, and caller-valued sector measurement aggregation.

These are prototypes and validation helpers only. They do not implement a complete accounting treatment, framework pack, regulator schedule, or public workflow.

## Outstanding integration work

- Implement the policy-reference contract/resolver and specialized validation error imported by `foundations.ts`, or refactor to existing supported policy/error APIs.
- Define all referenced tax-assessment and specialist-measurement types with complete validation and JSDoc.
- Align `tests/unit/specialized-accounting-foundations.test.ts` with actual API names and types.
- Add curated module barrels only after the domain contracts are stable.
- Wave D domain paths are intentionally omitted from `src/core/index.ts` and `package.json` until their module barrels, implementation, tests, and packed-consumer verification exist.
- Add API Reference entries and public examples only after a packed-consumer import passes.

## Ownership and non-goals

QuantiFi owns matching mathematical/financial formulas; MajikMoney owns monetary representation. Accounting Engine stores accounting context, approved policy references, source provenance, and posted journal evidence. Tax calculation, bank/market rates, legal contract interpretation, group/legal-entity master data, valuation/risk models, regulator portal submission, and operational source systems remain external.

Framework and overlay metadata must retain exact authority, edition, publication/issue date, effective date, jurisdiction/entity scope, supersession, source URL, source-review date and limitations. A metadata record does not imply implementation or compliance.

## Related documentation

- [Wave D implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Framework support and source contract](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Philippine accounting source landscape](../../../docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md)
- [Wave D development checklist](../../../CHECKLIST.md)

# Specialized Accounting Foundations

> **Status:** PR #11 merged bounded prototype foundations. This remains in progress and is not a supported public API. The directory has an internal `index.ts` barrel, specialized validation error and integration with the existing approved/effective-dated Financial Accounting policy-reference resolver. The barrel is intentionally not re-exported from the root or package export map. PR #11 did not record final typecheck, tests, build or packed-consumer checks on its final head.

## Purpose

This directory is the shared experimental foundation for Wave D specialized accounting. It currently groups a small number of source-backed accounting primitives while full domain boundaries are developed separately. It must not become a catch-all home for every sector-specific rule.

## Prototype capabilities in the current branch

- Public FX contracts have moved to `../foreign-currency-accounting`; this internal prototype file no longer owns foreign-currency accounting APIs.
- Lease accounting has moved to `../lease-accounting`; the remaining shared prototype file no longer owns lease measurement or recognition APIs.
- Intercompany balance contracts have moved to `../intercompany-accounting`; the shared prototype no longer owns intercompany balance, confirmation, settlement, or matching APIs (proposed PR #33).
- Caller-supplied effective-dated consolidation membership, pretranslated/scope-method-applied balance projection, and posted elimination-link evidence; no legal-control decisions, translation or elimination-journal generation.
- Restricted/unrestricted fund definition and source-linked movement balance aggregation.
- Caller-supplied government budget-control snapshots with exact arithmetic over appropriation, allotment, obligation and disbursement balances; no authoritative budget-source integration or COA/PAG reporting.
- Metadata-only specialized framework and regulatory-overlay catalogues with exact-ID lookups.
- Report-artifact evidence manifest creation; `submitted-by-consumer` is consumer-provided evidence, not regulator acceptance.
- Monetary snapshots explicitly clone/freeze MajikMoney instances without passing them through the plain-record `cloneAndFreeze` utility; nested journal-link amounts retain their class behavior.
- Tax-assessment journal recorder for an externally determined assessment, a government-effect/journal validator, and caller-valued sector measurement aggregation.

These are prototypes and validation helpers only. The tax recorder accepts an externally determined assessment and checks balanced journal evidence; the industry helper only aggregates caller-valued monetary measurements. They do not implement complete accounting treatments, framework packs, regulator schedules, legal consolidation decisions, ownership/NCI calculations, translation, budget execution workflows or public-sector statement/reporting packs.

## Outstanding integration work

- Split the shared prototype into domain-owned modules with narrowly scoped types, validation, factories, tests and READMEs.
- Expand adversarial tests for policy scope/date boundaries, FX quote evidence and rounding, journal-link mismatches, duplicate/replayed source facts and immutable snapshots.
- Complete consolidation legal-control determinations, ownership/NCI, foreign-operation translation and approval/reversal workflows; current projection accepts only pretranslated and scope-method-applied balances plus posted elimination evidence.
- Integrate authoritative government budget-source versions, adjustments/reversions, agency/account mappings and COA/PAG reporting; current budget calculations only use caller-supplied snapshots.
- Add curated root/package exports only after each domain contract is stable, tested and verified through a packed consumer.
- Remaining Wave D domain paths are intentionally omitted from `src/core/index.ts` and `package.json` until their module barrels, implementation, tests, and packed-consumer verification exist. Intercompany Accounting is present as a proposed curated export on PR #33; it is not yet in `main`. Foreign Currency Accounting (PR #31) and Lease Accounting (merged PR #32) are public Wave D domains. Intercompany Accounting is proposed in PR #33. The current specialist extraction still requires typecheck, tests, build and packed-consumer verification on the final PR head.
- Add API Reference entries and public examples only after a packed-consumer import passes.

## Ownership and non-goals

QuantiFi owns matching mathematical/financial formulas; MajikMoney owns monetary representation. Accounting Engine stores accounting context, approved policy references, source provenance, and posted journal evidence. Tax calculation, bank/market rates, legal contract interpretation, group/legal-entity master data, valuation/risk models, regulator portal submission, and operational source systems remain external.

Framework and overlay metadata must retain exact authority, edition, publication/issue date, effective date, jurisdiction/entity scope, supersession, source URL, source-review date and limitations. A metadata record does not imply implementation or compliance.

## Related documentation

- [Wave D implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Framework support and source contract](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Philippine accounting source landscape](../../../docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md)
- [Wave D development checklist](../../../CHECKLIST.md)

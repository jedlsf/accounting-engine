# Specialized Accounting Foundations

> **Status:** PR #11 merged bounded prototype foundations. This remains in progress and is not a supported public API. The directory has an internal `index.ts` barrel, specialized validation error and integration with the existing approved/effective-dated Financial Accounting policy-reference resolver. The barrel is intentionally not re-exported from the root or package export map. PR #11 did not record final typecheck, tests, build or packed-consumer checks on its final head.

## Purpose

This directory is the shared experimental foundation for Wave D specialized accounting. It currently groups a small number of source-backed accounting primitives while full domain boundaries are developed separately. It must not become a catch-all home for every sector-specific rule.

## Prototype capabilities in the current branch

- Public FX contracts have moved to `../foreign-currency-accounting`; this internal prototype file no longer owns foreign-currency accounting APIs.
- Lease accounting has moved to `../lease-accounting`; the remaining shared prototype file no longer owns lease measurement or recognition APIs.
- Intercompany balance contracts have moved to `../intercompany-accounting`; the shared prototype no longer owns intercompany balance, confirmation, settlement, or matching APIs (merged PR #33).
- Consolidation Accounting moved to `../consolidation-accounting` as a merged public module in PR #34; this shared prototype no longer owns consolidation-scope or balance-projection APIs.
- Fund Accounting is being extracted to `../fund-accounting` as a proposed public module in PR #35; this shared prototype no longer owns fund definitions or fund-balance aggregation.
- Fund definition and movement balance aggregation have moved to `../fund-accounting` in proposed PR #35.
- Caller-supplied government budget-control snapshots with exact arithmetic over appropriation, allotment, obligation and disbursement balances; no authoritative budget-source integration or COA/PAG reporting.
- Metadata-only specialized framework and regulatory-overlay catalogues with exact-ID lookups.
- Report-artifact evidence manifest creation; `submitted-by-consumer` is consumer-provided evidence, not regulator acceptance.
- Monetary snapshots explicitly clone/freeze MajikMoney instances without passing them through the plain-record `cloneAndFreeze` utility; nested journal-link amounts retain their class behavior.
- Tax-assessment journal recorder for an externally determined assessment, a government-effect/journal validator, and caller-valued sector measurement aggregation.

These are prototypes and validation helpers only. The tax recorder accepts an externally determined assessment and checks balanced journal evidence; the industry helper only aggregates caller-valued monetary measurements. They do not implement complete accounting treatments, framework packs, regulator schedules, legal consolidation decisions, ownership/NCI calculations, translation, budget execution workflows or public-sector statement/reporting packs.

## Outstanding integration work

- Split the shared prototype into domain-owned modules with narrowly scoped types, validation, factories, tests and READMEs.
- Expand adversarial tests for policy scope/date boundaries, FX quote evidence and rounding, journal-link mismatches, duplicate/replayed source facts and immutable snapshots.
- Consolidation ownership is now in `../consolidation-accounting`; nested groups, legal-control determinations, ownership/NCI, generated translation/elimination workflows and consolidated statements remain separate future work.
- Integrate authoritative government budget-source versions, adjustments/reversions, agency/account mappings and COA/PAG reporting; current budget calculations only use caller-supplied snapshots.
- Add curated root/package exports only after each domain contract is stable, tested and verified through a packed consumer.
- Foreign Currency Accounting (PR #31), Lease Accounting (PR #32), Intercompany Accounting (PR #33), and Consolidation Accounting (PR #34) are merged public Wave D domains. Fund Accounting is extracted into `../fund-accounting` and added to the curated root/package export map in proposed PR #35. Typecheck, tests, build and packed-consumer verification remain pending. Government, tax and industry prototypes remain internal until their complete implementation and verification gates are satisfied.
- Add API Reference entries and public examples only after a packed-consumer import passes.

## Ownership and non-goals

QuantiFi owns matching mathematical/financial formulas; MajikMoney owns monetary representation. Accounting Engine stores accounting context, approved policy references, source provenance, and posted journal evidence. Tax calculation, bank/market rates, legal contract interpretation, group/legal-entity master data, valuation/risk models, regulator portal submission, and operational source systems remain external.

Framework and overlay metadata must retain exact authority, edition, publication/issue date, effective date, jurisdiction/entity scope, supersession, source URL, source-review date and limitations. A metadata record does not imply implementation or compliance.

## Related documentation

- [Wave D implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Framework support and source contract](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Philippine accounting source landscape](../../../docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md)
- [Wave D development checklist](../../../CHECKLIST.md)

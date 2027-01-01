# Wave M — Reporting Delivery and Ecosystem Integration

> **Branch:** `feat/wave-m-reporting-ecosystem-integration`
> **Status:** consolidated implementation draft; final-head `npm run check`, packed-consumer verification, and independent provider evidence are pending.

## Goal

Complete the SDK-level reporting delivery and integration contracts without moving file storage, external-system credentials, access-control policy, retention enforcement, or Budget Engine ownership into the Accounting Engine core.

## Scope consolidated from #53–#56

### #53 — Report rendering, storage and byte-level integrity

- Add a bounded renderer-neutral `ReportDocument` and exact Financial Reporting column conversion.
- Add first-party baseline CSV, PDF and XLSX renderers, each producing the bytes that are actually persisted.
- Use SHA-256 over the rendered `Uint8Array`, not over a manifest string or canonical source-history fingerprint.
- Define storage capabilities and request/receipt contracts for durable object versions, authorization, retention registration and byte readback.
- Authorize writes and reads, store the exact bytes, require a registration receipt for the supplied retention policy, read the object back, recompute SHA-256 and byte length, and return a report manifest only after verification.
- Preserve separation: the provider stores bytes; the Reporting Persistence repository stores immutable report manifests.

### #54 — External source integration contracts and adapters

- Define read-only external source descriptor, query, adapter and capture contracts.
- Require exact source and adapter versions, capture timestamp, source fingerprint, explicit completeness, source locator and bounded normalized source items.
- Preserve adapter/source lineage independently from the Reconciliation source snapshot.
- Validate normalized signed minor-unit amounts, period/as-of dates, currency, control-account IDs and item-level source references.
- Convert a valid capture into the existing Reconciliation source snapshot/items without adding network clients, credentials, implicit mappings, FX conversions, fuzzy matches or journal posting.

### #55 — Reporting, reconciliation and disclosure provider conformance

- Add a reusable conformance runner for append-only report/reconciliation/disclosure snapshot repositories: initial create, exact replay, historical read, sequential version append, latest read and conflicting-write rejection.
- Add storage conformance for declared durability/versioning/access/retention/readback capabilities; allowed and denied actors; retention registration; immutable object version enforcement; and SHA-256 readback verification.
- Treat provider declarations and tests as evidence for one implementation only. They are not a general durability, security, legal retention or production-readiness certification.

### #56 — Accounting Actuals → Budget Engine

- Add a versioned JSON-safe Accounting Actuals consumer envelope.
- Preserve exact minor-unit amounts, currency, entity/book/basis/period/as-of/stage/chart scope, Trial Balance and posting details, dimensions, journal/reversal/posting-batch lineage, source fingerprints and history/projection revisions.
- Convert MajikMoney values to exact strings for transport; do not introduce binary floating-point currency values.
- Keep all account/category mapping, import idempotency, unmapped exceptions, budget plans, commitments, forecasts, transfers, approvals and budget-versus-actual calculations in Budget Engine or an application bridge.

## Architecture invariants

1. No Budget Engine package dependency, type, callback, class hook or runtime adapter registration is added to Accounting Engine.
2. Data flows from Accounting Engine's verified posted actuals to Budget Engine, while the package dependency direction remains Budget Engine importing Accounting Engine.
3. Report manifest digests are computed from renderer output bytes and checked against bytes read from storage.
4. Source completeness is never inferred from a successful extraction or a balanced reconciliation.
5. Access control, retention, encryption, tenancy, durability, backup/recovery and provider transaction guarantees remain provider/application-owned.
6. No tax return preparation, filing or regulator-portal submission is added.
7. No compliance, regulator acceptance, legal retention adequacy or independent audit assurance claim is made.

## Implementation added in this wave

- `src/core/domains/reporting-adapters`: report document, baseline renderers, SHA-256 helpers, artifact delivery/storage contract, external source capture validation and provider conformance.
- `src/core/domains/accounting-actuals/consumer-export.ts`: version-1 JSON-safe actuals envelope.
- Public export barrels and reporting adapter README.
- Focused tests for PDF/XLSX/CSV outputs, formula-like CSV values, SHA-256 known vector and tamper detection, storage readback/authorization, external source lineage, generic snapshot conformance and actuals export.
- Updated architecture, integration, API, roadmap, checklist and changelog documentation.

## Limitations that remain explicit

- Built-in PDF currently uses a basic Helvetica text layout and replaces non-ASCII glyphs with `?`; it does not implement embedded fonts, rich layout, PDF/UA tagging or regulator-specific templates.
- Built-in XLSX is a simple single-sheet OOXML workbook without advanced styling, formulas, charts or rich workbook features.
- CSV formula neutralization is a baseline defense and must not be treated as a replacement for application-specific spreadsheet export review.
- No cloud/object-store, local disk, regulator or external subledger connector is shipped; integrations implement the public provider/adapter ports.
- Provider conformance helpers have focused test coverage but have not been executed against every first-party SQLite, IndexedDB and PostgreSQL provider or production storage backend.
- The Accounting Actuals envelope is an export contract, not a tested Budget Engine import bridge.

## Exit criteria

- [ ] Run `npm run check` on the exact final branch head using a supported Node version.
- [ ] Run the packed package consumer verifier and inspect public exports.
- [ ] Validate the generated PDF and XLSX with independent readers and add fixtures for edge cases.
- [ ] Execute snapshot-provider conformance against each first-party persistence provider.
- [ ] Execute storage conformance against a production-like object store with separate tenant/access/retention test identities.
- [ ] Complete security review of object versioning, access control, retention, legal hold, deletion, encryption and recovery.
- [ ] Complete downstream Budget Engine import/mapping/replay tests in its owning repository.
- [ ] Obtain qualified accounting review for report output and consumer mapping semantics where they affect financial presentation.

A draft PR may be opened before these evidence gates are complete, but it must remain a draft and must not be represented as production-certified or release-ready.

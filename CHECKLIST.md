# Accounting Engine Completion Checklist

> **Last reconciled:** 2 January 2027  
> **Main baseline:** `330391945c0a63ca02abd39dda53b079f9d0e950e2cfc5b80c86653a059f8c34` (latest `main` after PR #46; approved client/API design and implementation plan merged, production source implementation still pending).  
> **Authority:** This is the single actionable backlog. Strategic milestone status lives in [ROADMAP.md](ROADMAP.md); long-term scope lives in [MASTERPLAN.md](MASTERPLAN.md).

## How to read completion

Track four independent states:

1. **Implemented** — code is merged and the scoped API exists.
2. **Verified** — the relevant checks actually ran on the identified commit/runtime and passed.
3. **Professionally reviewed** — a qualified reviewer approved the relevant accounting/legal interpretation and source applicability.
4. **Deployment certified** — the intended provider and operational environment passed its own concurrency, security, recovery and operational tests.

A merged PR or green CodeQL run does not automatically satisfy the other states. A skipped environment-gated suite is not a pass.

## Delivered implementation baseline

- [x] **Waves A–C:** accounting foundations, chart of accounts, journals, double-entry posting/reversal, General Ledger, Trial Balance, period close, financial statements, subledgers, management/cost/project actuals.
- [x] **Wave D bounded domains:** foreign currency, lease, intercompany, consolidation, fund, government, tax-result evidence and caller-valued specialized-industry measurements (PRs #31–#38).
- [x] **Wave E reporting foundations:** Notes and Disclosures assembly and caller-maintained coverage assessment, Audit Support evidence registers, revision-pinned Accounting Actuals, MIS composition, unified Reconciliation and first-party source normalizers.
- [x] **Wave F and PR #30:** jurisdiction hierarchy/overlays, exact-version pack metadata, source registry, fail-closed applicability contracts, conformance fixtures and discovery catalogue.
- [x] **Waves G–H:** BaseAdapter, provider contracts, SQLite/IndexedDB/PostgreSQL implementations, checksummed migrations, logical namespace backup/restore and shared conformance/recovery test harnesses.
- [x] **Wave I (PR #40):** consolidated `src/core/domains/` layout and public `/domains`, `/utils`, `/client` entrypoints.
- [x] **Wave J (PR #41):** manual verification protocol, fail-closed local real-provider guards, Chromium/worker IndexedDB harness and packed-consumer verifier.
- [x] **Wave K (PR #42):** FX recognition/remeasurement/settlement/translation, lease schedules/events/disclosure data, intercompany reconciliation runs and nested consolidation/NCI/elimination proposals and statement projections.
- [x] **Wave L (PR #43):** append-only authority-source review events and metadata profiles for IFRS 2027, IPSAS with Philippine Application Guidance and CDA cooperative reporting.
- [x] **Wave M (PR #44):** baseline PDF/XLSX/CSV renderers, rendered-byte SHA-256 and storage readback verification, external source capture contracts and lineage, reporting snapshot/storage conformance helpers, and versioned JSON-safe Accounting Actuals export.

These checkboxes record implementation delivery only. See the sections below for open verification and review work.

## Wave N — final verification and package release

### Main branch verification

- [ ] On the current `main` commit, run `npm ci` and `npm run check`; record commit SHA, Node.js version, complete output and result. The supplied local run is recorded in the verification matrix but did not capture the commit/runtime identity or show `npm ci`.
- [x] Complete an initial local `npm run check` gate: typecheck, standard Vitest suite, build and packed-package verification all completed successfully; see the matrix for counts and the missing commit/runtime identity. This does not close the pinned `npm ci`/exact-main gate above.
- [ ] Run `npm ci` and `npm run check` on Node.js 22.12.x, 24.x and 26.x; note any required `--experimental-sqlite` flag for Node 22.
- [x] Confirm the standard test run executes the Wave K, L and M tests: 49 test files passed, 1 skipped; 306 tests passed, 11 skipped. The 11 skipped tests remain separate provider-integration gaps; see the verification matrix.
- [ ] Run `npm run test:browser` with a real Chromium/Chrome executable and record its version, browser contexts and worker result.
- [ ] Execute the required native SQLite suite with `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1`.
- [ ] Execute PostgreSQL integration with `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1`, `ACCOUNTING_ENGINE_POSTGRES_URL` and `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`; record the server and pool versions/configuration.
- [x] Verify every `package.json#exports` entry from the packed tarball, including that core and non-PostgreSQL entrypoints do not eagerly load optional `pg`; the local packed verifier passed all 8 declared public entrypoints.
- [ ] Perform a separate clean consumer installation and smoke test before publication.

### Package publication

- [ ] Review the final root facade, domain barrel, client, utils and provider entrypoints for accidental or undocumented exports.
- [ ] Confirm README, API Reference, Installation Guide, changelog, support matrix and package metadata agree.
- [ ] Select a SemVer release version and update package metadata/changelog.
- [ ] Publish the public npm package.
- [ ] Install the published version in a clean consumer and test representative imports and workflows.
- [ ] Publish release notes and a scoped support/limitations statement.

## Provider conformance and deployment evidence

### SQLite

- [ ] Run native file-backed conformance with separate adapter instances/connections.
- [ ] Test multi-process posting/idempotency/projection races and cross-process snapshot consistency.
- [ ] Exercise unexpected process termination, reopen, backup/restore and recovery of committed/uncommitted work.
- [ ] Document supported Node.js versions, SQLite runtime behavior and operational recovery limits.

### PostgreSQL

- [ ] Run against real supported PostgreSQL versions and independent pools, not only scripted pools.
- [ ] Test concurrent journal posting, reversal, period gates, projection rebuild and immutable snapshot append.
- [ ] Execute migration lock/retry and restore tests, including a separate disposable restore database.
- [ ] Document supported server, driver/pool configurations and managed-service recovery limitations.

### IndexedDB

- [ ] Run `npm run test:browser` in real Chromium with separate browser contexts and the dedicated module worker.
- [ ] Test multi-tab races, blocked upgrades, version-change handling, transaction rollback and restart/reopen.
- [ ] Exercise quota/eviction and recovery behavior in supported target browsers.
- [ ] Do not claim cross-browser or eviction durability from Chromium-only or `fake-indexeddb` results.

### Cross-provider and deployment

- [ ] Run Wave E/F reporting and jurisdiction snapshot conformance against SQLite, IndexedDB and PostgreSQL.
- [ ] Test tenant/namespace isolation, concurrent replay/conflict, rollback, backup integrity and restore atomicity.
- [ ] Execute recovery drills and document encryption, retention, deletion, failover/PITR and operator runbooks for each supported deployment.
- [ ] Keep `durable` and `crossProcessConcurrency` capability flags false unless the specific provider/deployment has evidence for those guarantees.

## Accounting behavior and professional review

- [ ] Execute and adversarially review FX lifecycle scenarios: partial/full settlement, stale/conflicting quotes, large values, asset/liability sides, rounding boundaries and translation component completeness.
- [ ] Execute lease cases for zero/negative rates where allowed by policy, irregular/partial periods, payment eligibility, modification, remeasurement, impairment and termination.
- [ ] Exercise intercompany source completeness, multi-period roll-forward, duplicates, ambiguous matches, disputes, partial settlement and replay.
- [ ] Exercise nested consolidation membership changes, ownership transitions, NCI classifications, elimination/reversal lineage, cash-flow reconciliation and statement equations using complete source trial balances.
- [ ] Obtain qualified PAS 21/IAS 21 review for FX and foreign-operation translation.
- [ ] Obtain qualified PFRS 16/IFRS 16 review for supported lease treatments and explicit exclusions.
- [ ] Obtain qualified intercompany and consolidation review for ownership/control decisions, NCI, eliminations, acquisition/disposal, unrealized profit, tax effects, CTA and disclosures.
- [ ] Obtain qualified fund-accounting review of restrictions, releases, transfers and posted evidence.
- [ ] Obtain qualified review of government/public-sector accounting boundaries before claims about IPSAS/PAG/COA behavior.
- [ ] Record qualified review for supported financial statement presentation, cash-flow classifications, subledger semantics and disclosure output.

## Philippine framework and jurisdiction activation

- [ ] Revalidate bundled authority records against official instruments, amendments, supersession, adoption/effective dates, transition provisions, entity class and reporting scope.
- [ ] Record source-owner and qualified reviewer evidence before a source is marked `reviewed-current`.
- [ ] Build exact-version applicability rules with positive, negative, boundary and conflicting-rule fixtures.
- [ ] Implement reviewed disclosure requirements and regulator schedules/mappings for each explicitly supported SEC, BSP, Insurance Commission, CDA and COA context.
- [ ] Keep Full PFRS, PFRS for SMEs, PFRS for SEs, IPSAS with Philippine Application Guidance, COA manuals and CDA cooperative reporting distinct.
- [ ] Obtain qualified Philippine accounting/legal review before enabling or advertising a framework or regulatory pack as authoritative.
- [ ] Keep BIR tax preparation, tax computation, eBIRForms and filing outside Accounting Engine.

## Specialist coverage beyond the current bounded modules

- [ ] Add nonprofit donation/grant restrictions, release workflows and jurisdiction-specific statements when source authority and review are available.
- [ ] Add cooperative member-capital and patronage/surplus workflows against current authority and explicit entity eligibility.
- [ ] Add government COA/PAG mappings, reporting schedules and authoritative budget-source integrations when scoped and reviewed.
- [ ] Add insurance, banking, agriculture/biological assets, extractives, utilities or other sector treatments only as separately bounded, sourced and reviewed modules.
- [ ] Financial instruments (classification/measurement, fair value, expected credit loss, derecognition and hedge accounting) remain deferred until a separate scope decision and authoritative test/review plan.
- [ ] Do not claim industry coverage from aggregation-only helpers or caller-valued measurements.

## Reporting, external integrations and ecosystem

- [ ] Validate baseline PDF/XLSX outputs with independent readers; implement fonts, accessibility/PDF-UA and complex/regulator layouts only for selected product requirements.
- [ ] Execute artifact-storage conformance against a production-like object store with distinct tenant/authorized/denied identities, immutable object versions, retention/legal-hold and recovery tests.
- [ ] Implement at least one concrete storage provider only when there is a chosen deployment target; keep physical bytes and access/retention enforcement outside the accounting core.
- [ ] Add external source adapters for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, bank APIs and regulator systems only when product requirements justify them.
- [ ] Implement Accounting Actuals account/dimension mapping, idempotent import, unmapped exceptions and import-run lineage in Budget Engine or application composition.
- [ ] Verify downstream scope/currency mismatch, reversals, remapping, replay and source-revision changes; do not add Budget Engine dependencies to this package.

## Application-owned security and operations

- [ ] Implement authentication, authorization and trusted actor identity in the consuming application.
- [ ] Enforce tenant isolation and segregation of duties at the application/provider boundary.
- [ ] Implement protected secrets, encryption in transit/at rest, access logging, monitoring, retention/deletion and incident response.
- [ ] Publish backup, recovery, failover and deployment runbooks for each supported environment.

## Governance for future changes

- [ ] Every new public API has complete JSDoc, a domain README, focused normal/boundary/invalid/adversarial/replay tests, curated exports and packed-consumer coverage.
- [ ] Every integration preserves source identity/version, accounting context, period/as-of date, currency, classification, provenance and explicit unsupported/failure states.
- [ ] No integration silently creates journals, chooses policy, converts currencies or changes source-system records.
- [ ] Update this checklist only when implementation or verification evidence changes; update [ROADMAP.md](ROADMAP.md) for milestone status and [MASTERPLAN.md](MASTERPLAN.md) for durable scope/ownership decisions.

## Verification evidence record

Record actual runs in [Verification and Support Matrix](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md). At minimum, capture the exact commit SHA, command, runtime/browser/database version, test group executed or skipped, result, timestamp and limitations. Do not infer passing checks from PR merge or CodeQL status.

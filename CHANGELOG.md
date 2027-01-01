# Changelog

All notable package changes are documented here. Unreleased entries describe the current development state and are not release or compliance claims.

## Unreleased

### Added
- **Wave M — reporting delivery and ecosystem integration:** add a validated renderer-neutral report document, first-party baseline PDF/XLSX/CSV byte renderers, SHA-256 hashing of actual output bytes, storage authorization/retention contracts and readback verification before report-manifest return; add external accounting source capture contracts with revision/completeness/fingerprint lineage; add reporting snapshot and artifact-storage provider conformance helpers; and add a versioned JSON-safe Accounting Actuals consumer envelope. Budget category mapping, import workflows, forecasts and variance calculations remain downstream-owned; no Budget Engine dependency is introduced.

### Added
- **Wave L — Philippine source-governance foundation:** added append-only authority-source review events, exact source-version lineage, new registry snapshot versioning, and a professional-review gate before a source can be marked current.
- **Wave L — Framework metadata:** added the international IFRS 2027 reference, IPSAS with Philippine Application Guidance, and CDA cooperative reporting framework profiles. Updated the authority-source register with 2027 FSRSC, IFRS, IPSASB, COA and SEC references. Profiles remain metadata-only and sources remain revalidation-required.
- **Wave L scope boundary:** BIR references remain authority/recordkeeping provenance only. Tax preparation, eBIRForms integration, tax-return schemas/calculations and filing workflows are explicitly excluded.
- **Wave I SDK architecture consolidation (PR #40):** grouped accounting domains under `src/core/domains/`, introduced curated `./domains`, `./utils`, and `./client` package entrypoints, retained the root and opt-in persistence/provider entrypoints, and documented the breaking import-path migration.
- **Wave J verification foundations (PR #41, merged):** adds manual verification planning, fail-closed local requirements for real SQLite/PostgreSQL integration suites, a verification/support matrix, real Chromium/worker IndexedDB coverage and isolated packed-consumer verification. Final manual runtime/provider/deployment evidence remains an operator-run gate; no hosted build/test CI is added and CodeQL/Dependabot remain unchanged.
- **Wave K advanced accounting lifecycles (PR #42, merged):** adds source-backed FX recognition, open-item remeasurement/settlement, foreign-operation translation and journal lineage; lease effective-interest/depreciation schedules, event-based remeasurement, impairment, termination and disclosure snapshots; intercompany reconciliation runs; nested consolidation ownership/NCI, elimination proposals/reversals and consolidated statement projections. Fresh final-head typecheck, tests, build, packed-consumer verification and qualified accounting review remain separate evidence gates.

### Added

- **Wave K — Foreign Currency Accounting:** initial-recognition and settlement journal proposals; open-item remeasurement/settlement roll-forward with idempotency and explicit P&L/OCI destination; foreign-operation component translation with separate presentation-book policy; CTA worksheet residual and exact posted-journal lineage.
- **Wave K — Lease Accounting:** rolling effective-interest schedules, straight-line/units-of-production ROU depreciation with exact allocation remainder, caller-decided modifications/reassessments/index resets, impairment from caller-supplied recoverable amounts, termination and source-backed maturity disclosure snapshots.
- **Wave K — Intercompany Accounting:** deterministic date-pinned reconciliation runs with explicit unmatched/ambiguous/duplicate/confirmation/variance exceptions; no auto-netting or entity-book mutation.
- **Wave K — Consolidation Accounting:** nested effective-dated ownership and control/method decision evidence, exact rational ownership roll-up, append-only ownership history, NCI attribution, balanced elimination proposals/reversals, exact posted-lineage checks and consolidated statement/cash-flow projections.
- Wave K journal generators return balanced unposted proposals; they do not authorize or post journals. Policy, rates, judgments, mappings and source completeness remain caller-owned. No PFRS/IFRS compliance claim is made; qualified review is pending.

### Changed
- Consolidated implemented accounting-domain package imports under `@thezelijah/accounting-engine/domains`; removed individual domain subpaths while retaining the root facade and persistence/provider entrypoints.
- Physically grouped accounting-domain source folders under `src/core/domains/`, keeping the shared kernel and persistence independent.
- Added `/utils` with versioned MajikMoney serialization that preserves exact currency and minor-unit values.
- Added `/client` with async initialization, explicit persistence ownership, exact-version overlay composition, typed external tax-evidence and extension ports, immutable lifecycle snapshots, and idempotent disposal.


### Added

- **PR #38 merged — Fund Accounting lifecycle:** caller-supplied effective-dated restriction terms and condition evidence, distinct release-approval attestations, restricted-to-unrestricted release transfers, equal-and-opposite posted inter-fund transfers, and exact reconciliation to a caller-verified normalized General Ledger balance. The SDK does not interpret donor/statutory terms, authenticate approvers, generate journals or certify fund accounting treatment.
- **PR #37:** Public Tax Accounting evidence-recording domain for externally determined tax results, with bounded contracts, typed validation, balanced already-posted journal-link evidence, immutable snapshots, focused adversarial tests, root export and `./tax-accounting` package subpath. Tax-law interpretation, tax computation, returns and filing remain outside this package.
- **PR #37:** Public Specialized Industry measurement foundation for caller-valued, source-linked facts, exact BigInt minor-unit aggregation, immutable lineage, focused adversarial tests, root export and `./specialized-industry-accounting` package subpath. No banking, insurance, agriculture, extractives, utilities or other sector-specific accounting treatment is implemented.
- **PR #37:** Remove the tax-assessment recorder and specialized-industry measurement helper from the shared internal prototype; explicitly defer financial-instrument accounting from supported scope until separately sourced and reviewed.
- Public Lease Accounting domain (merged PR #32): QuantiFi XNPV-based commencement measurement, explicit selected payment and discount-rate evidence, ROU cost adjustments, caller-valued subsequent schedule validation, and exact posted journal-link recognition (no fresh verification or qualified review inferred from merge).
- Public Intercompany Accounting domain (merged PR #33): entity/book/basis/account/period-scoped reciprocal balance records, exact posted journal evidence, append-only confirmations, partial settlements, idempotent source ingestion, and exception-preserving matching (no fresh final-head verification or qualified review inferred from merge).
- Public Consolidation Accounting domain (merged PR #34): effective-dated group scope, complete date-pinned entity snapshots, caller-applied consolidation-method evidence, shared FX conversion recomputation, exact posted elimination evidence, and immutable point-in-time balance projection (no final-head verification or qualified review inferred from merge).
- Public Fund Accounting domain (merged PR #35): immutable fund definitions, caller-assigned restriction classifications, approved effective-dated policy and source provenance, exact posted movement links, and deterministic as-of balance projections (no final-head verification or qualified review inferred from merge).
- Public Government Accounting domain (merged PR #36; final-head verification and qualified review remain separate): source-linked appropriation/allotment/obligation/disbursement/adjustment/reversion effects, approved policy/provenance, exact posted journal evidence, caller-supplied budget-control snapshots and MajikMoney availability calculations. Authoritative budget-source integrations, government budget execution, agency/account mappings, COA/PAG treatments, government statements and qualified review remain outside this first slice.
- Public Foreign Currency Accounting domain (merged PR #31): source-backed rate quotes, explicit quote convention/effective dates, approved measurement-policy scope, exact BigInt minor-unit conversion, rounding-remainder evidence, immutable positions, and caller-classified remeasurement.
- Shared Accounting Overlay architecture with exact-version dependency composition and independent Philippines framework/regulator/recordkeeping layers.
- Extensible framework-family metadata with explicit Accounting Basis family declarations for new profiles.
- Effective-dated jurisdiction and version-pinned accounting-pack metadata APIs.
- Revision-pinned Accounting Actuals snapshots reconciled against complete journal and General Ledger histories.
- Immutable Audit Support evidence-register foundations with external evidence references and explicit non-assurance status.
- MIS Reporting composition of complete Accounting Actuals with explicitly sourced operational KPI, budget, commitment, forecast, and scenario series.
- `AbstractAccountingPersistenceAdapter` as an exported class-based extension point for optional provider packages.
- First-party `SQLiteAdapter` under the opt-in `/persistence/sqlite` subpath, with SQLite-backed journal, ledger, period, and Wave E/F snapshot repositories.
- Checksummed SQLite namespace backup and validated atomic restore through the standard adapter lifecycle.
- First-party `IndexedDBAdapter` under the opt-in `/persistence/indexeddb` subpath, with native IndexedDB transactions and Journal, General Ledger, Period, and Wave E/F snapshot repositories.
- Checksummed IndexedDB namespace backup and validated atomic restore through the standard adapter lifecycle.
- First-party `PostgreSQLAdapter` under the opt-in `/persistence/postgresql` subpath, with pool-injected connection-scoped transactions, ordered advisory-locked migrations, and Journal, General Ledger, Period, and Wave E/F snapshot repositories.
- Checksummed PostgreSQL namespace backup and validated atomic restore through the standard adapter lifecycle.
- Reusable cross-provider conformance coverage for independent adapter instances, journal idempotency, exact MajikMoney persistence, revision-bound cursors, snapshot replay/conflicts, period-close policy, and restore-failure rollback.
- Expanded provider conformance for atomic journal reversals and source-history-guarded General Ledger rebuilds, plus SQLite/PostgreSQL interrupted-migration rollback and retry tests.
- CodeQL analysis workflow and Dependabot configuration. A general Node-version typecheck/test/build workflow and automated dependency-audit workflow are not currently present.

### Changed

- Kept provider-specific runtime modules isolated behind opt-in subpaths; SQLite, IndexedDB, and PostgreSQL are shipped in this package. Complete provider-conformance and deployment-specific recovery evidence remain outstanding.
- Expanded persistence concurrency/atomicity coverage for the in-memory reference adapter and documented external-provider conformance requirements.

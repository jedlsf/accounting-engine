# Accounting Engine Progress and Development Checklist

> **Baseline:** `main` includes Wave H PR #27 at `f060ccfb7a700a48b7c4b6333bc88c61e73c80573bf45b9ecc0bbc226eb5e95b` (1 January 2027). PRs #22–#24 add SQLite persistence and namespace backup/restore; PR #25 adds IndexedDB; PR #26 adds PostgreSQL; PR #27 adds shared conformance and restore-failure coverage. This branch adds atomic reversal, stale-projection, and SQL migration interruption/retry tests. Final local execution and full deployment conformance remain outstanding.

## 1. Current progress snapshot

### Delivered implementation

- [x] **Wave A — accounting system of record (Milestones 0–4):** package foundation, Accounting Foundations, Chart of Accounts, journals/double-entry posting, General Ledger, Trial Balance, provider-neutral persistence contracts with an isolated in-memory adapter, and period controls/close.
- [x] **Wave B — financial reporting foundation (Milestones 5–6):** effective-dated policy references, explicit chart-version statement mappings, four mapped statement projections, comparatives, and exact-version metadata-only framework selection.
- [x] **Wave C — subledgers and management accounting (Milestones 7–9):** AR/AP open items/allocations/aging, cash statement import/matching, fixed-asset and inventory records/schedules, revenue/expense schedules, and ledger-derived management/cost/project views.
- [x] **Wave D — specialist prototypes merged (Milestones 10–13):** selected FX/lease helpers, reciprocal intercompany matching, fund/industry measurement foundations, selected tax/government evidence, limited consolidation projection, and framework/regulatory metadata. These remain internal prototypes, not complete or supported public accounting treatments.
- [x] **Wave E — initial reporting foundations:** Notes and Disclosures assembly (PR #13), Audit Support evidence registers, Accounting Actuals read model, and MIS composition of actuals with explicitly sourced external series.
- [x] **Wave F — source-backed SDK foundations (PR #19 merged):** exact-version authority registry, declarative fail-closed applicability evaluation, fixture-based conformance contracts, 17 metadata-only Philippine pack blueprints across distinct regulator/industry overlays, Wave F snapshot persistence, and a documented downstream Accounting Actuals consumer contract. No Philippine pack is selectable as professionally approved legal applicability; source currentness and qualified review remain outstanding.

### Remaining delivery

- [ ] Complete and split Wave D prototypes into bounded domain modules with full contracts, tests, source/effective-date evidence, and qualified review.
- [x] Deliver Wave E SDK foundations: unified source-versioned Reconciliation; built-in normalizers for existing accounting domains; a caller-maintained disclosure coverage assessment; persisted-in-memory reporting snapshots; and immutable report-artifact manifests.
- [ ] Complete Wave E external integrations, authoritative requirement catalogues, durable-provider persistence, file rendering/storage, and professional review before making framework/assurance claims.
- [x] Add source registry, exact source versions, official-host validation, explicit date posture, amendment/supersession links, currentness assertions, reviewer evidence, and limitations.
- [x] Add exact pack/version and jurisdiction/version applicability rule-set contracts with declared facts, bounded predicates, explicit effective windows, and case-specific review.
- [x] Fail closed for stale or out-of-scope authority sources, missing/unverified/undeclared facts, contradictory rule matches, and absent/rejected decision review.
- [x] Add external-runner conformance suite/observation comparison with passed/failed/not-run states and fixture-set-only claim boundaries.
- [x] Add a Philippine authority-source discovery register and separate SEC, BSP, IC insurer/HMO, CDA, COA NGA/LGU/IPSAS-PAG, and BIR books/CAS/e-invoice metadata-only pack blueprints.
- [x] Add process-local jurisdiction/pack repositories using the immutable version/replay semantics from Wave E.
- [x] Document Accounting Actuals consumer acceptance and one-way Budget Engine dependency; actual bridge implementation remains downstream-owned.
- [ ] Revalidate sources and obtain qualified source-owner/professional approval for any rule set before making a definitive legal/accounting applicability claim.
- [ ] Implement and test any actual Accounting Actuals bridge in Budget Engine or consuming-application composition; do not add it to this repository.
- [ ] Complete Wave G durable persistence for Wave E and Wave F repositories, in-package first-party adapters, automated CI/security, migrations, recovery, and release evidence.

## 2. Cross-cutting invariants

- [x] Keep accounting domain implementation under `src/core`; keep root facades small and curated.
- [x] Use QuantiFi public APIs for matching calculations/date operations and MajikMoney for all currency-bearing runtime values.
- [x] Preserve exact minor-unit arithmetic, explicit currency identity, immutable posted history, idempotency, source lineage, and bounded inputs.
- [x] Keep tax, enterprise costing, payroll, budgets, forecasts, banking/payment operations, and product/service/subscription source ownership with their respective systems.
- [x] Keep framework/jurisdiction/entity scope and effective dates explicit; do not infer applicability from locale, currency, address, or entity label.
- [x] Keep the Budget Engine dependency one-way: `Budget Engine -> Accounting Engine`.
- [ ] Every new public API has complete JSDoc, domain README, focused/adversarial tests, curated barrel, package export, and packed-consumer coverage.
- [ ] Every integration preserves source identity/version, accounting context, date/period, currency, classification, provenance, and failure/unsupported-state behavior.
- [ ] No integration silently creates journals, chooses policy, converts currency, or changes source-system records.

## 3. Wave A — accounting system of record

**Implementation:** merged in PRs #1–#5.

- [x] Accounting context, legal entity/book/basis/calendar/period/dimension and chart contracts.
- [x] Immutable journal lifecycle, exact double-entry validation, reversal lineage, and atomic posting-batch contract.
- [x] Append-only General Ledger projection, idempotent projection/rebuild, account activity, and stage-aware Trial Balance.
- [x] Period controls/cutoffs, adjustment authorization, close checklist/evidence/approvals, recurring occurrence descriptors, and reasoned reopen.
- [x] Isolated per-store in-memory adapter and provider-neutral journal/ledger/period repository contracts.
- [ ] Demonstrate durable-provider atomic posting/reversal, concurrent idempotency, transaction isolation, recovery, and migrations against an actual database adapter.
- [ ] Demonstrate closed-period/future-period posting policy against every supported durable provider. In-memory behavior alone is not durable-provider proof.

## 4. Wave B — financial reporting foundation

**Implementation:** merged in PRs #7–#9. Framework catalogues remain metadata-only.

- [x] Effective-dated policy-reference lifecycle and exact-scope resolution.
- [x] Explicit chart-version mappings and four statement projections: Statement of Financial Position, Income Statement, Cash Flow Statement, and Statement of Changes in Equity.
- [x] Comparative periods with per-period framework/basis version snapshots and source lineage.
- [x] Caller-supplied source-referenced cash-flow movements and exact reconciliation.
- [x] Exact-version metadata profiles for Philippine PFRS families and global IFRS reference.
- [ ] Validate source records, effective dates, adoption status, and entity eligibility before framework-specific coverage claims.
- [ ] Obtain qualified review of presentation conventions, sample statements, profile scope, and limitations.
- [ ] Extend cash-flow behavior only through reviewed methods and explicit source classifications; do not infer categories from Trial Balance totals.

## 5. Wave C — subledgers and management accounting

**Implementation:** merged in PR #10. These are accounting-side records/projections, not complete operational systems.

- [x] Shared subledger provenance, journal links, signed control balances, and exact subledger-to-GL comparison.
- [x] AR/AP open items, idempotent allocations, aging, and control balances.
- [x] Immutable bank statement import and explicit candidate matching.
- [x] Fixed-asset/depreciation, inventory/issue, revenue-recognition, and expense/accrual schedules with explicit caller policy and journal links.
- [x] Ledger-derived management, cost, and project actuals with source-lineage metadata.
- [ ] Add provider-backed integration fixtures for bank/GL and each supported subledger control balance, including opening balances/exceptions.
- [ ] Add control-balance builders and balanced/out-of-balance tests for fixed assets, inventory, deferred revenue, and prepaid/accrual positions.
- [ ] Add adversarial cases for duplicate source lines, missing classifications, unmatched dimensions, currency mismatch, replay, and partial histories.
- [ ] Record qualified review of AR/AP aging, depreciation inputs, inventory valuation, recognition boundaries, cost classifications, and project semantics.

## 6. Wave D — specialized accounting and group reporting

**Implementation:** PR #11 merged a shared internal prototype file, internal barrel, and focused tests. The module is deliberately not exported through the root facade or package subpaths.

### Milestone 10 — advanced accounting

- [x] Rational FX quote, exact minor-unit conversion with caller-selected rounding, remainder evidence, and caller-classified remeasurement prototype.
- [x] Caller-valued lease initial amounts, bounded schedules, and journal-link recognition-validation prototype.
- [x] External tax-assessment result/journal evidence recorder prototype.
- [ ] Split FX into a domain-owned module with quote source/convention/type, observed/effective dates, policy version, functional/presentation currency, settlement, and translation scope.
- [ ] Test stale/inverse/conflicting quotes, date boundaries, currency mismatch, large values, rounding extremes, and replay; obtain qualified PAS 21/PFRS review.
- [ ] Complete lease inputs for discount-rate evidence, payment timing, options/incentives, direct costs, residual/guarantee assumptions, version, and approvals.
- [ ] Implement lease amortization/right-of-use depreciation, modification, reassessment, termination, and remeasurement; obtain qualified PFRS 16/IFRS 16 review.
- [ ] Define financial-instrument classification/measurement, ECL, fair value, derecognition, hedge accounting, and unsupported scope.
- [ ] Keep tax law, classification/rate selection, tax calculation, returns, and filing in Tax Engine or an authorized process. Accounting consumes versioned results and validates scope and journal evidence.

### Milestone 11 — intercompany and consolidation

- [x] Reciprocal intercompany balance snapshots and mismatch-preserving matching prototype.
- [x] Effective-dated consolidation scope and limited projection of caller-pretranslated/method-applied components with posted elimination evidence.
- [ ] Add book/basis/account/period scope, confirmations, partial settlement, exceptions, and idempotent source import/replay.
- [ ] Test counterparty/transaction errors, reciprocal direction, variance sign, duplicates, currency, period, and cut-off.
- [ ] Keep legal control, consolidation method, ownership, and NCI decisions externally resolved and evidenced.
- [ ] Implement reviewed translation, elimination generation/reversal, consolidated statements, nested groups, ownership changes, exclusions, and deterministic rebuild without mutating subsidiary books.

### Milestone 12 — Philippine frameworks and regulatory overlays

- [x] Metadata-only framework and regulatory/recordkeeping source catalogues plus source-linked government accounting-effect validation.
- [ ] Revalidate source records against current primary authority publications, amendments, entity class, scope, and effective dates.
- [ ] Keep Full PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting, IPSAS with Philippine Application Guidance, and COA manuals distinct.
- [ ] Keep SEC, BSP prudential FRP/MoA, Insurance Commission, CDA, and BIR tax/recordkeeping/e-invoicing obligations as separate overlay scopes.
- [ ] Implement exact-version, effective-dated applicability and immutable historical source snapshots.
- [ ] Implement regulator schedules only against official schema/version, approved entity scope, and reviewed mappings.
- [ ] Test amendments, supersession, dates, applicability, unsupported schedules, and reproducibility.
- [ ] Keep BIR e-invoicing/PTI/recordkeeping and tax computation outside the generic framework resolver.
- [ ] Implement IPSAS/PAG/COA behavior only after source review, bounded scope, representative tests, and qualified review.

### Milestone 13 — specialist and global packs

- [x] Fund-definition/balance aggregation and caller-valued sector-measurement prototypes.
- [ ] Complete fund restrictions, release dates/conditions, transfers, control-account reconciliation, and replay tests.
- [ ] Implement nonprofit donation/grant restrictions, program/function dimensions, release workflows, and jurisdiction-specific statements.
- [ ] Implement cooperative member capital and patronage/surplus distribution from amended/effective authority records and explicit entity exclusions.
- [ ] Define separately reviewed insurance, banking, agriculture/biological assets, extractives, and utilities behavior.
- [ ] Add US GAAP and other local adoptions as distinct source-backed framework families.

### Wave D exit gate

- [ ] Each specialist domain has source owner, bounded scope, non-goals, authority/source register, and effective-dated policy model.
- [ ] Prototypes are split into domain-owned modules with validation, immutable factories, errors, JSDoc, tests, and READMEs.
- [ ] Only completed domains are exported through curated root/subpath entries.
- [ ] Focused/adversarial tests, full package checks, packed-consumer imports, and professional review are recorded before coverage claims.

## 7. Wave E — reporting, audit, reconciliation and MIS

**Implemented foundations:** Notes and Disclosures (PR #13), caller-maintained disclosure coverage assessment, Audit Support, Accounting Actuals, MIS Reporting, unified Reconciliation, first-party normalizers for existing accounting-side domains, report-artifact manifests, and Wave E reporting snapshot repositories.

- [x] Assemble caller-supplied schedules, external facts, professional judgments, and unsupported disclosure sections against a selected Financial Reporting column.
- [x] Preserve statement-line, policy, source, reviewer, mapping-set, framework/basis, and Trial Balance references.
- [x] Create immutable evidence registers for audit requests, schedules, working papers, findings, proposed adjustments, responses, and external opinion references.
- [x] Keep disclosure coverage and audit assurance explicitly `not-assessed`; external evidence is not authenticated by the SDK.
- [x] Compose complete, revision-pinned Accounting Actuals with caller-supplied external KPI/planning/budget/commitment/forecast/scenario series.
- [x] Implement the unified Reconciliation foundation against a complete `AccountingActualsSnapshot` from `readAccountingActuals`, including exact scope/revisions, account variances, explicit matching keys, and exception preservation.
- [x] Add first-party normalizers for Bank/Cash statements, AR/AP open items, subledger control balances, fixed-asset cost/depreciation, inventory valuation, and Trial Balance positions.
- [x] Add exact Trial Balance/mapping-set comparison for account-backed financial-statement lines; externally sourced lines remain unassessed.
- [x] Add disclosure coverage assessment against a caller-maintained, exact-version, effective-dated requirement set with source/reviewer metadata and required-note/section diagnostics.
- [x] Add immutable report-artifact manifests retaining file digest/size, renderer/version, external storage reference, and exact source snapshots.
- [x] Add in-memory versioned repositories on `AccountingStore.reporting` for reconciliation, disclosure, audit evidence, MIS and report-artifact snapshots. Identical replay is idempotent; conflicting replay is rejected.
- [ ] Build authoritative framework/industry disclosure requirement catalogues, applicability rules, and reviewed mappings. The SDK's coverage result only assesses the exact caller-supplied set; it does not authenticate authority or certify legal completeness.
- [ ] Add source-specific integrations for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, external bank systems and regulator platforms.
- [ ] Implement durable providers for all Wave E reporting repositories and prove transactions, concurrency, replay, isolation, migration, backup and recovery against a real database. A custom provider omitting `reporting` receives an in-memory fallback.
- [ ] Add renderer/file-store integrations, digest verification against actual bytes, access/retention controls, and export workflow. The current artifact module stores a manifest only; it does not render or upload files.
- [ ] Add sample outputs, adversarial lineage/mapping tests, and qualified professional review for each supported reporting scope.

## 8. Wave F — jurisdiction, packs and downstream actuals

- [x] Versioned jurisdiction hierarchy and exact parent-version path resolution.
- [x] Multi-valued, effective-dated subject/jurisdiction relationships.
- [x] Exact-version pack manifests and selection with jurisdiction, entity class, period, and API-version compatibility.
- [x] Revision-pinned Accounting Actuals reader that verifies journal history against the GL projection and rejects incomplete/mismatched history.
- [x] Add fail-closed applicability evaluation against explicit authority versions, jurisdiction, entity class, effective dates, verified facts, and separately recorded professional review.
- [x] Add conformance suite and observation contracts that distinguish passed, failed, and not-run fixtures without claiming regulator accreditation.
- [x] Add a Philippine metadata-only discovery catalogue with separate framework, SEC, BSP, IC, CDA, COA, and BIR overlays; bundled source records remain `revalidation-required`.
- [ ] Add qualified source-owner review and executable professionally-approved rule sets for each pack that claims applicability or accounting behavior.
- [ ] Demonstrate Accounting Actuals through a downstream Budget Engine adapter or consuming-application composition. Do not add Budget dependencies/callbacks here.
- [x] Add in-memory persistence repositories for jurisdiction registry snapshots, pack manifests, authority-source registries, applicability rules/assessments, and conformance suites/assessments.
- [ ] Implement durable provider persistence for Wave F with real database transaction, concurrency, replay, isolation, migration, backup, and recovery evidence.

## 9. Wave G — extensible persistence adapter framework

- [x] Add configurable `BaseAdapter<TConfiguration>` as the reusable provider extension point with safe descriptors, protected configuration, declared capabilities, lifecycle, health, migration, backup, and restore hooks.
- [x] Retain `AbstractAccountingPersistenceAdapter` as a deprecated source-compatibility subclass.
- [x] Add the transactional snapshot-storage contract and reusable Wave E/F immutable snapshot repositories.
- [x] Add `InMemoryAdapter` as the isolated reference implementation and default store adapter.
- [x] Keep provider-neutral accounting repository interfaces and consumer-owned custom adapter support.
- [x] Add the packed-package consumer verification script and CodeQL analysis.
- [ ] Durable IndexedDB, SQLite, and PostgreSQL implementations and provider-specific conformance are carried into Wave H; they are not delivered by Wave G.

Wave G is complete as an adapter-framework milestone. It does not establish durable storage, cross-process guarantees, or production readiness for any database provider.

### Wave H implementation progress — SQLite, IndexedDB, and PostgreSQL providers

- [x] Add an opt-in SQLite connection/transaction contract with an explicit provider-native IMMEDIATE transaction requirement.
- [x] Add namespace-scoped Wave E/F snapshot storage and checksummed v1/v2 migrations.
- [x] Add exact MajikMoney JSON serialization and rehydration using canonical minor-unit strings.
- [x] Add a SQLite snapshot driver over the existing `PersistenceSnapshotStorageDriver` contract.
- [x] Implement SQLite Journal, General Ledger, and Period repositories using accounting-specific transaction and optimistic-version semantics.
- [x] Compose the repositories and Wave E/F snapshot driver in `SQLiteAdapter extends BaseAdapter`.
- [x] Add an optional Node.js built-in `node:sqlite` runtime binding without a third-party native dependency.
- [x] Author real-database integration tests for connection reopen/persistence, namespace isolation, period-close enforcement, and native transaction rollback.
- [x] Add namespace-scoped logical backup using one consistent SQLite read transaction.
- [x] Include every SQLite-owned namespace table, deterministic ordering, exact migration identifiers/checksums, and a canonical SHA-256 payload digest.
- [x] Validate backup envelope, exact namespace, strict row shapes, embedded snapshot JSON, schema version, row/byte ceilings, and migration checksums before restore.
- [x] Restore by replacing only the selected namespace inside one native `IMMEDIATE` transaction; preserve unrelated namespaces and the database-wide migration ledger.
- [x] Wire backup/restore through `BaseAdapter.createBackup()` and `restoreBackup()` and advertise the capability only when both lifecycle methods exist.
- [x] User confirmed `npm run check` and the test suite passed after merging SQLite adapter PR #23.
- [ ] Run the new backup/restore integration tests and full `npm run check` on the final PR head.
- [ ] Complete independent-connection, multi-process, contention, and full adapter conformance testing before claiming provider production readiness.
- [x] Add the opt-in IndexedDB schema, checksummed v1 migration record, namespace indexes, open/upgrade lifecycle, and version-change handling.
- [x] Implement the IndexedDB Journal, General Ledger, and Accounting Period repositories using native multi-store transactions and optimistic-version semantics.
- [x] Compose the shared Wave E/F snapshot driver and accounting repositories in `IndexedDBAdapter extends BaseAdapter`.
- [x] Add exact MajikMoney minor-unit serialization and rehydration without a Node-only runtime dependency.
- [x] Implement bounded deterministic Journal/General Ledger queries and revision/filter-bound cursors.
- [x] Add checksummed IndexedDB namespace backup and validated atomic restore through the standard adapter lifecycle.
- [x] Author fake-indexeddb integration tests for schema validation, separate adapter instances, exact money, period-close enforcement, stale cursors, transaction abort, and namespace backup/restore.
- [x] User merged IndexedDB PR #25 after resolving the local typecheck, dependency-install, backup-checksum, and namespace-validation test failures.
- [ ] Verify blocked upgrades, version-change handling, quota errors, restart behavior, and concurrent tabs on supported real browser/worker engines.
- [ ] Complete independent-tab provider conformance before advertising cross-process concurrency or production readiness.
- [x] Add the opt-in PostgreSQL pool/client/transaction contract; pin each transaction callback to one checked-out connection.
- [x] Use SERIALIZABLE accounting writes and repeatable-read read-only snapshots with bounded retries for PostgreSQL serialization failures, deadlocks, and uniqueness races.
- [x] Add PostgreSQL positional-parameter compilation that preserves quoted strings, identifiers, comments, and dollar-quoted bodies.
- [x] Add v1/v2 PostgreSQL schemas and ordered checksummed migrations protected by a transaction-scoped advisory lock.
- [x] Implement PostgreSQL Journal, General Ledger, and Period repositories and compose the shared Wave E/F snapshot driver in `PostgreSQLAdapter extends BaseAdapter`.
- [x] Preserve exact MajikMoney minor-unit serialization and bounded deterministic revision-bound queries.
- [x] Add checksummed namespace-scoped logical backup and serializable atomic namespace restore with payload/schema/migration validation.
- [x] Expose `/persistence/postgresql` as an opt-in subpath and keep the `pg` peer dependency optional.
- [x] Add always-on driver tests and opt-in real-PostgreSQL integration tests for migrations, exact-money persistence, independent-pool posting, period close, and namespace backup/restore.
- [x] Add a reusable provider conformance suite and register it against IndexedDB, SQLite (when `node:sqlite` is available), and PostgreSQL (when an explicit test connection is configured).
- [x] Verify independent-instance idempotency races, exact MajikMoney values, changed-request conflicts, stale cursors, ledger rebuild, immutable Wave E snapshot replay/conflict/versioning, period-close enforcement, and lifecycle/capability declarations.
- [x] Add an IndexedDB mid-restore write-failure injection test and a PostgreSQL trigger-based mid-restore failure test; SQLite retains its existing trigger-based restore rollback test.
- [x] Extend the shared provider contract with independent-connection atomic reversal/replay assertions, original-journal reversed-state verification, reversal ledger-row checks, and stale source-history rebuild rejection.
- [x] Add file-backed SQLite migration interruption coverage: a failing v2 DDL statement rolls back, the database is reopened, and the corrected same-version migration applies idempotently.
- [x] Add opt-in PostgreSQL migration interruption coverage: an invalid later DDL statement rolls back the migration transaction, then the corrected plan applies using a fresh pool against an isolated schema.
- [ ] Run `npm ci` and `npm run check` on the final branch head and resolve all failures.
- [ ] Run the real PostgreSQL integration suite against each supported PostgreSQL server/pool configuration.
- [ ] Run the expanded shared conformance suite locally against all available providers and run the PostgreSQL suite against a real PostgreSQL server.
- [ ] Complete independent-process/tab contention, unexpected crash/restart, failover, and deployment backup/restore conformance before declaring production readiness.

The shared IndexedDB suite currently uses `fake-indexeddb`; it is deterministic provider integration coverage, not real-browser or real-worker evidence. The SQLite suite uses separate connections to a file-backed database. The PostgreSQL suite is opt-in and requires `ACCOUNTING_ENGINE_POSTGRES_URL`; its restore-failure and new migration-recovery tests need their respective configured database and schema DDL privileges. Test authoring is not test execution.

SQLite, IndexedDB, and PostgreSQL backup/restore are logical namespace exports, not raw database-file, browser-profile, or physical PostgreSQL/WAL backups. They require a compatible installed schema and provide SHA-256 integrity checks, not encryption or source authentication. Operators remain responsible for secure storage, access control, encryption, remote retention, WAL/PITR strategy, and recovery drills. IndexedDB data can be evicted or cleared; all three providers still require further independent-connection/tab or pool contention, crash/recovery, and complete durable-provider conformance evidence.


## 10. Current verification record

- [x] GitHub Actions `npm ci` and `npm run check` passed on Node 22.12.0, 24.x, and 26.x for PR #20 head `c4f27a7` ([CI run](https://github.com/jedlsf/accounting-engine/actions/runs/52949608753)).
- [x] GitHub Actions CodeQL analysis passed for PR #20 head `c4f27a7` ([CodeQL run](https://github.com/jedlsf/accounting-engine/actions/runs/52949608770)).
- [x] User confirmed all tests and `npm run check` passed on merged PR #23 (SQLite adapter).
- [x] User merged IndexedDB PR #25 after final local verification.
- [x] Current main checklist marks `npm run check` and packed-tarball consumer verification complete.
- [x] Latest main commit has a successful Socket Security project report.
- [x] Add GitHub Actions so checks are repeatable; workflow presence does not itself configure repository branch protection or required checks.
- [ ] Retain durable-provider/concurrency evidence separately from in-memory tests.
- [ ] Retain source/professional-review evidence separately from software test results.

## 11. Recommended next implementation PR

**Wave H — strengthen atomic accounting transactions and migration recovery.**

PR #27 merged the reusable cross-provider test contract and provider-specific restore-failure tests. This branch extends the shared IndexedDB/SQLite/PostgreSQL contract with atomic reversal posting and original-journal status changes, reversal-aware General Ledger projection checks, and rejection of a rebuild prepared against journal history that changed before replacement. It also adds real file-backed SQLite and opt-in PostgreSQL tests for failed migration rollback, closing/reopening the database or pool, retrying the corrected migration, and confirming idempotent re-application.

These tests are authored, not executed on the final branch head. Run `npm ci` and `npm run check`, run SQLite tests on a Node version with `node:sqlite`, and configure PostgreSQL integration before treating those cases as executed. The PostgreSQL migration-recovery test creates and drops an isolated schema, so the test role must have schema DDL privileges. The remaining provider gates include real browser/worker IndexedDB behavior, independent-process/tab contention, unexpected crash/restart, failover, and deployment-specific recovery.

The provider suite must verify actual transaction behavior, not only interface compatibility or declared capability flags. A mock, in-memory test double, or skipped environment-gated group is not passing provider conformance evidence.

Provider dependencies must remain optional and isolated behind provider-specific subpaths. The package root and `/persistence` entrypoint must not eagerly load browser or database SDKs. Supabase may use the PostgreSQL adapter only where the selected Supabase connection interface demonstrably satisfies its contract; AWS, GCP, Firebase, MongoDB, and other services remain consumer-owned `BaseAdapter` implementations unless a separate first-party adapter is later justified.

Automated CI expansion remains outside this implementation scope; the required checks are run manually on each final PR head. No durable provider may be advertised as production-ready until its actual transaction, concurrency, migration, backup/restore, recovery, and operational conformance evidence is complete.

**Why this is next:** the current SDK can be extended safely but still defaults to process-local memory. Durable storage is the next blocking infrastructure capability for reliable persistence across process restarts, concurrent workers, and real deployments.

## 12. Pull request completion gate

- [ ] Scope is a coherent, independently testable vertical slice.
- [ ] Tests cover normal, boundary, invalid, adversarial, replay, and incomplete-history cases.
- [ ] Source register contents, currentness assertions, effective-date semantics, entity eligibility, and legal applicability have qualified source-owner/professional review before any pack is advertised as authoritative.
- [ ] Typecheck, full tests, build, architecture checks, and packed-consumer checks pass on the final PR head.
- [ ] Public API, exports, README, API Reference, domain map, roadmap, checklist, and architecture decisions agree.
- [ ] No unsupported framework, regulatory, audit, or production-readiness claim is introduced.
- [ ] Required professional review is recorded for standards-specific or regulator-specific treatment.

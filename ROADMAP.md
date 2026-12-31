# Accounting Engine Roadmap

> **Current baseline:** `main` includes Wave H PR #27 at `f060ccfb7a700a48b7c4b6333bc88c61e73c80573bf45b9ecc0bbc226eb5e95b` (1 January 2027).
> **Status:** Waves A–G are merged as scoped. Wave H includes first-party SQLite, IndexedDB, and PostgreSQL AccountingPersistenceAdapters with checksummed namespace backup/restore. PR #27 adds reusable cross-provider conformance and restore-failure tests. This branch extends that suite with atomic reversal, stale-projection rejection, and SQL migration interruption/retry coverage. Real-runtime and deployment recovery evidence remain open.
> **Detailed source of truth:** [CHECKLIST.md](CHECKLIST.md) and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

This is a milestone roadmap, not a dated delivery commitment. Merge status, software verification, durable-provider conformance, and qualified professional review are separate states.

## Milestone overview

| Milestone | Focus | Main outcome | Current status |
| --- | --- | --- | --- |
| 0. Repository foundation | Package identity, strict TypeScript, Vitest, facades, architecture and framework documentation | Independently buildable SDK foundation | Merged |
| 1. Accounting foundations | Entity/book context, accounting basis, periods, fiscal calendars, chart of accounts | Configurable accounting context and account structure | Merged |
| 2. Journals and posting | Journal lifecycle, validation, approvals, double-entry controls, idempotent posting | Controlled and auditable posting workflow | Merged |
| 3. General Ledger and Trial Balance | Append-only ledger, account activity, opening balances, Trial Balance, provider-neutral persistence | Reconciled accounting facts and balance reporting | Merged; durable-provider conformance remains open |
| 4. Period close | Operational period controls, cutoffs, adjustments, close evidence/approvals, reopen | Traceable period-close workflow | Merged; durable-provider conformance remains open |
| 5. Financial accounting and reporting | Effective-dated policy references, explicit statement mappings, four statements, comparatives | Reproducible mapped statements | Merged; professional review and broader framework rules remain open |
| 6. Initial framework profiles | Philippine PFRS families and global IFRS metadata, exact period selection | Versioned framework/basis snapshots | Merged; metadata-only |
| 7. Receivables, payables and cash | Open items, allocations, aging, bank statement import/matching, subledger/GL controls | Accounting-side AR/AP and cash controls | Merged; wider integration and domain review remain open |
| 8. Asset, inventory, revenue and expense | Asset/depreciation, inventory/issue, revenue/expense schedules and journal links | Journal-linked accounting schedules | Merged; policy decisions remain caller-supplied |
| 9. Management and project accounting | Ledger-derived management, cost and project actuals | Provenance-preserving internal actuals views | Merged; budgets/forecasts remain outside this package |
| 10. Advanced accounting | FX, leases, financial instruments and tax accounting | Complete, reviewed specialist accounting modules | Partial internal prototypes; instruments and full FX/lease/tax workflows remain open |
| 11. Intercompany and consolidation | Reciprocal balances, group scope, confirmations, eliminations, translation, NCI | Reproducible group reporting | Partial prototypes; full consolidation workflow remains open |
| 12. Philippine frameworks and overlays | CDA, IPSAS/PAG/COA, SEC, BSP, Insurance Commission, BIR records boundaries | Source-backed local profile and overlay behavior | Partial metadata/evidence foundations; reviewed schedules and treatments remain open |
| 13. Specialist and global packs | Fund, nonprofit, cooperative, public sector, sector-specific and other local frameworks | Versioned specialist coverage | Partial fund/sector prototypes; specialist treatments remain open |
| 14. Reporting, audit and reconciliation | Notes/coverage assessment, audit evidence, unified reconciliation, MIS and artifact manifests | Reproducible reporting/control snapshots with explicit evidence and assurance boundaries | Wave E SDK foundation implemented: source-versioned reconciliation, caller-set disclosure assessment, Audit Support, MIS, and report-artifact manifests; external integration, authority catalogues, rendering, durable providers and professional assurance remain open |
| 15. Jurisdiction, packs and accounting actuals | Hierarchical jurisdiction registry, exact-version pack selection, source-backed applicability, conformance evidence, actuals consumer contract | Reproducible exact-version source and rule lineage, fail-closed decisions, fixture assessment and downstream actuals scope contract | SDK foundations added in Wave F PR: source registry, applicability evaluator, fixture conformance, PH metadata-only catalogue and in-memory persistence; qualified source activation, durable providers, and downstream bridge implementation remain open |
| 16. Production and ecosystem readiness | Extensible BaseAdapter, provider implementations, security, migrations, observability, package verification | Verified durable persistence and supported integration surface | Wave G framework merged; Wave H SQLite, IndexedDB, and PostgreSQL adapters are implemented behind opt-in subpaths; full provider conformance and recovery evidence remain open |

## Delivery waves

### Wave A — accounting system of record

Milestones 0–4 establish Accounting Foundations, Chart of Accounts, journals, posting, General Ledger, Trial Balance, provider-neutral persistence ports, and period controls/close workflows.

**Status:** Implementation merged in PRs #1–#5. The default in-memory adapter is isolated per store. A production provider must still prove durable atomicity, concurrent idempotency, transaction isolation, and recovery.

### Wave B — financial reporting foundation

Milestones 5–6 add effective-dated policy references, explicit statement mappings, four financial-statement projections, comparatives, and exact-version framework-selection snapshots.

**Status:** Merged in PRs #7–#9. Framework profiles remain metadata-only. The SDK does not infer entity eligibility, interpret standards, generate transition journals, or certify compliance.

### Wave C — subledgers and managerial accounting

Milestones 7–9 add source-linked AR/AP, cash/bank matching, fixed assets, inventory, revenue/expense schedules, and ledger-derived management/cost/project views.

**Status:** Merged in PR #10. These are accounting-side records and calculations, not invoice, procurement, payment, physical inventory, asset operations, budgets, enterprise cost pools, or forecasting systems. Source and policy inputs remain explicit. Provider-backed reconciliation and qualified domain review remain open.

### Wave D — specialized accounting and group reporting

Wave D is not a completed accounting-compliance milestone. PR #11 introduced bounded shared prototypes in `src/core/specialized-accounting/foundations.ts`, with an internal barrel and focused tests. The module is deliberately not exported through `src/core/index.ts` or a package subpath.

- **Milestone 10:** selected FX, caller-valued lease, and external tax-assessment evidence prototypes exist. Financial-instrument accounting and complete FX/lease workflows remain open.
- **Milestone 11:** reciprocal intercompany matching and a limited caller-prepared consolidation projection exist. Full confirmation, settlement, ownership/NCI, translation, elimination, and consolidated reporting workflows remain open.
- **Milestone 12:** framework/regulatory source metadata and a government accounting-effect validator exist. Metadata does not implement PFRS, IPSAS/PAG/COA, CDA, SEC, BSP, Insurance Commission, or BIR accounting/reporting behavior.
- **Milestone 13:** fund and caller-valued sector-measurement prototypes exist. Nonprofit, cooperative, government, and industry-specific treatments remain open.

The prototype file and internal barrel are present. They are intentionally not public APIs; do not describe them as missing files or advertised package subpaths. Completion requires domain-owned modules, bounded contracts, authoritative source/effective-date controls, adversarial tests, public documentation, deliberate exports, packed-consumer verification, and professional review where required.

### Wave E — reporting, audit, reconciliation and MIS

The current package includes Notes and Disclosures assembly (PR #13), Audit Support evidence registers, a revision-pinned Accounting Actuals reader, and MIS Reporting composition of complete actuals with explicitly sourced external series.

Remaining work:
- Framework/industry pack disclosure applicability, mandatory-note catalogues, completeness evaluation, and reviewed presentation.
- Unified cross-domain Reconciliation for bank, subledgers, assets, inventory, payroll/tax integrations, intercompany, suspense/clearing, opening balances, and statements.
- Persistence for disclosure/audit/reconciliation/report artifacts once lifecycle/version semantics are stable.
- First-party adapters for supported source domains, shipped inside this repository/package as opt-in modules rather than separate official adapter packages.

Budget reports and budget calculations remain Budget Engine-owned. Accounting Engine provides posted actuals and accounting context only.

### Wave F — jurisdiction, framework packs and downstream actuals

The consolidated Wave F SDK foundation adds an exact authority-source registry; date posture, currentness and review evidence; a fail-closed declarative applicability evaluator requiring exact pack/jurisdiction versions, declared verified facts, reviewed source versions, non-conflicting rules and case-specific review; conformance fixture/observation contracts; a 17-entry Philippine metadata-only discovery catalogue with distinct SEC, BSP, IC, CDA, COA and BIR overlays; process-local Wave F snapshot repositories; and a documented downstream Accounting Actuals consumer contract.

Remaining gates:
- Revalidate every source against the signed current authority instrument, amendments and applicable effective-date rules; qualified reviewers must approve actual executable rule sets. The bundled Philippine source records remain `revalidation-required`, and no Philippine executable rule set is shipped.
- Add pack-specific adversarial conformance fixtures as actual professionally reviewed rules are implemented; the generic suite evaluator only compares observations supplied by an external runner.
- Implement any Budget Engine/actuals bridge in Budget Engine or application composition, not in Accounting Engine.
- Prove Wave F persistence against real durable providers in Wave G.

### Wave G — production and ecosystem readiness

Wave G introduces an extensible, configurable persistence adapter framework and establishes repeatable CI, package/export verification, security scanning, migrations/recovery hooks, observability guidance, and end-to-end provider conformance requirements.

**Adapter packaging rule:** first-party adapters are part of this repository and the `@thezelijah/accounting-engine` package. Place them with their owning domain or under a focused in-package integration/provider module and expose opt-in subpaths. Do not create separate official first-party adapter repositories or npm packages by default. Optional external SDKs must not be mandatory dependencies of the core/root import. Consumer-owned custom adapters remain supported.

Wave E `reporting` and Wave F `jurisdictionPacks` snapshot repositories default to isolated process-local in-memory adapters. A custom provider omitting either optional property receives a store-local fallback; those records are not durable unless the provider implements the corresponding repository contract.

Wave G PR #20 adds the extensible adapter framework, CodeQL analysis, and packed-consumer export verification. Wave H now includes first-party SQLite, IndexedDB, and PostgreSQL persistence providers behind opt-in subpaths, each with Journal, General Ledger, Period, Wave E/F snapshot repositories, and checksummed namespace backup/restore. SQLite uses Node's built-in binding, IndexedDB uses native browser/worker transactions, and PostgreSQL uses an application-injected pool with serializable write transactions and advisory-locked migrations. Full cross-instance, multi-process/tab, pool contention, backup/recovery, and provider-conformance evidence remains required.

## Current Wave H implementation PR

**Wave H — atomic reversal and migration recovery hardening.**

PR #27 established the shared cross-provider conformance foundation and injected restore-failure coverage. This branch extends the shared contract across the independent IndexedDB, SQLite, and PostgreSQL provider instances to verify atomic reversal posting (including the original journal's reversed state), reject a General Ledger rebuild whose source journal history changed after preparation, and validate the projected reversal rows. It also adds interrupted-migration rollback/retry tests for file-backed SQLite and real PostgreSQL using an isolated temporary schema. These tests are authored, not yet executed on this branch. The remaining gates are final local checks, real PostgreSQL execution, real-browser/worker IndexedDB behavior, and independent-process/tab, crash/restart, failover, and deployment recovery evidence.

No adapter should be represented as production-ready based on interface compatibility or capability flags alone. Tests must run against the actual provider implementation. Automated CI expansion remains subject to the separately agreed delivery scope; this roadmap does not authorize adding workflow files to an implementation PR.

## Framework priorities

Prioritize source-backed Philippine support while preserving global extensibility. Keep local adoption, accounting standards, regulator overlays, recordkeeping requirements, and industry packs as distinct versioned concepts. Validate every source's authority, applicability, effective dates, amendments, and entity scope before implementing behavior.

## Cross-engine dependencies

Accounting Engine depends directly on QuantiFi and MajikMoney. Tax calculation, enterprise costing, payroll, budgets, forecasts, product/service/subscription source records, and bank/payment-provider operations remain externally owned. Optional first-party adapters may translate supported external inputs, but their implementations belong in this repository/package and must use documented public contracts.

Budget Engine depends on Accounting Engine and consumes posted actuals through Accounting Engine's public APIs. Accounting Engine must not import, call, or host Budget Engine types, callbacks, or adapters. Any bridge belongs in Budget Engine or consuming-application composition.

## How to use this roadmap

Use this document for milestone sequencing. Use [CHECKLIST.md](CHECKLIST.md) for actionable remaining work and [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md) for detailed technical phase scope and acceptance criteria.


### Wave H — durable persistence providers and conformance

**Status:** Wave H contains first-party SQLite, IndexedDB, and PostgreSQL providers merged through PRs #22–#26. PR #27 merged the shared cross-provider conformance suite and restore-failure injection. This branch adds atomic reversal, stale source-history rebuild rejection, and interrupted SQL migration rollback/retry tests. None is certified by the complete durable-provider conformance suite.

Wave H delivers three opt-in provider implementations within this repository/package. PR #27 added a reusable test contract against actual independent provider instances rather than mocks. This branch extends it with the following provider-boundary assertions:

- **IndexedDB** for browser and worker runtimes, using native object-store transactions and cross-tab concurrency semantics.
- **SQLite** for embedded and local deployments, using the native async transaction contract, checksummed migrations, accounting repositories, exact MajikMoney serialization, and namespace-scoped logical backup/restore.
- **PostgreSQL** for server and managed relational deployments, using an application-injected pool, connection-scoped SERIALIZABLE write transactions, database-enforced uniqueness, bounded retry behavior, transaction-scoped advisory migration locking, and namespace backup/restore.

The shared conformance suite runs against two independent adapter instances sharing one namespace and backing store. It is registered for IndexedDB via `fake-indexeddb`, for SQLite when `node:sqlite` is available, and for PostgreSQL only when `ACCOUNTING_ENGINE_POSTGRES_URL` is configured. The current branch additionally verifies atomic reversal and original-journal status updates, rejection of a rebuild prepared against stale journal history, and exact ledger reversal rows. `fake-indexeddb` is not real-browser evidence, and an opt-in PostgreSQL test is not considered run when skipped.

The PostgreSQL provider keeps `pg` optional and does not load a client from the package root or generic `/persistence` entrypoint. Its real-database integration suite is opt-in through explicit connection-string environment variables; driver tests run without a PostgreSQL service. The branch adds an interrupted-migration test that creates an isolated schema, injects invalid DDL after an earlier migration statement, checks transaction rollback, and retries with a fresh pool. It requires permission to create and drop a schema in the configured test database. The provider defaults `durable` and `crossProcessConcurrency` to false. Independent-pool contention, actual process crashes, failover, and deployment-specific recovery still require real-environment verification.

Each adapter extends `BaseAdapter`, implements the accounting-aware Journal, General Ledger, and Period repositories, and reuses the shared Wave E/F snapshot repositories where the provider transaction driver can meet their atomicity contract. Each adapter is exported only through an explicit opt-in subpath; provider clients are optional and must never load from the package root.

The SQLite and PostgreSQL migration tests now exercise an ordinary interrupted migration failure, rollback, connection/pool reopen, safe retry, and idempotent re-application. This is not a power-loss or process-crash test. A provider is complete only after tests run against the actual database/runtime and cover concurrent instances, atomic posting/reversal, idempotent replay and conflict, optimistic writes, stable bounded queries, period controls, source-history-guarded ledger projection rebuild, snapshot versioning, migrations, consistent backup, checksum-verified restore, and crash/recovery behavior. Declared capabilities, mocks, and in-memory tests do not count as durable-provider evidence.

Consumer-owned Supabase, AWS, GCP, Firebase, MongoDB, and other integrations continue to extend `BaseAdapter` through their native provider transactions. They are not implied by the first-party adapters.

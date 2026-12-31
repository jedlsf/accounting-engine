# Accounting Engine Roadmap

> **Current baseline:** `main` includes Wave H PRs #22–#28, documentation close-out PR #29, framework/jurisdiction overlays PR #30, Foreign Currency Accounting PR #31, Lease Accounting PR #32, Intercompany Accounting PR #33, Consolidation Accounting PR #34, and Fund Accounting PR #35 (merge commit `f4d04a4f2f86d8ddd6783ea069b242041e68fe329e2169b33461423296b94194`, merged 1 January 2027).
> **Status:** Waves A–C and the PR #30 Wave B/F overlay foundation are merged. Wave D has public bounded FX, Lease, Intercompany, Consolidation and Fund foundations (PRs #31–#35). The current branch proposes PR #36 for Government Accounting: source-linked posted effects, approved policy evidence, caller-supplied budget-control snapshots, and exact MajikMoney availability calculations. PR #36 typecheck/test/build/packed-consumer verification remains pending. PR #35 final-head verification and qualified review are still separate evidence gates. Wave H real-browser, opt-in PostgreSQL, deployment-recovery, and professional-review evidence remain open.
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
| 10. Advanced accounting | FX, leases, financial instruments and tax accounting | Complete, reviewed specialist accounting modules | Partial; FX and Lease Accounting have bounded public foundations (merged PRs #31–#32). Full FX/lease workflows, instruments, tax workflows, and professional review remain open |
| 11. Intercompany and consolidation | Reciprocal balances, group scope, confirmations, eliminations, translation, NCI | Reproducible group reporting | Intercompany Accounting (PR #33) and bounded Consolidation Accounting (PR #34) are merged public foundations; comprehensive group reporting remains open |
| 12. Philippine frameworks and overlays | CDA, IPSAS/PAG/COA, SEC, BSP, Insurance Commission, BIR records boundaries | Source-backed local profile and overlay behavior | Partial metadata/evidence foundations; reviewed schedules and treatments remain open |
| 13. Specialist and global packs | Fund, nonprofit, cooperative, public sector, sector-specific and other local frameworks | Versioned specialist coverage | Fund Accounting is a merged bounded public foundation in PR #35; Government Accounting is proposed in PR #36. Restriction/release/transfer workflows, fund-to-GL reconciliation, authoritative budget integrations, COA/PAG treatments, nonprofit/cooperative and sector treatments remain open |
| 14. Reporting, audit and reconciliation | Notes/coverage assessment, audit evidence, unified reconciliation, MIS and artifact manifests | Reproducible reporting/control snapshots with explicit evidence and assurance boundaries | Wave E SDK foundation implemented; SQLite, IndexedDB, and PostgreSQL persist Wave E snapshots through their opt-in adapters. External integrations, authoritative requirement catalogues, rendering/file storage, full snapshot conformance, and professional review remain open |
| 15. Jurisdiction, packs and accounting actuals | Hierarchical jurisdiction registry, exact-version pack selection, source-backed applicability, conformance evidence, actuals consumer contract | Reproducible exact-version source and rule lineage, fail-closed decisions, fixture assessment and downstream actuals scope contract | Wave F SDK foundations implemented; provider adapters persist Wave F snapshots, while generic/custom fallbacks remain in-memory. Bundled Philippine sources still require revalidation and professional approval; executable pack rules and the downstream Budget Engine bridge remain open |
| 16. Production and ecosystem readiness | Extensible BaseAdapter, provider implementations, security, migrations, observability, package verification | Verified durable persistence and supported integration surface | BaseAdapter and opt-in SQLite, IndexedDB, and PostgreSQL providers implemented; PRs #27–#28 add cross-provider conformance/recovery coverage. Maintainer-confirmed: `npm run check` passed after PR #28; real-runtime/deployment certification, CI build/test automation, and security operations remain open |

## Delivery waves

### Wave A — accounting system of record

Milestones 0–4 establish Accounting Foundations, Chart of Accounts, journals, posting, General Ledger, Trial Balance, provider-neutral persistence ports, and period controls/close workflows.

**Status:** Implementation merged in PRs #1–#5. The default in-memory adapter is isolated per store. A production provider must still prove durable atomicity, concurrent idempotency, transaction isolation, and recovery.

### Wave B — financial reporting foundation

Milestones 5–6 add effective-dated policy references, explicit statement mappings, four financial-statement projections, comparatives, and exact-version framework-selection snapshots.

**Status:** Merged in PRs #7–#9 and extended by PR #30 with extensible framework-family identifiers, explicit Accounting Basis family binding, and exact-version framework overlays. Profiles remain metadata-only; the SDK does not infer eligibility, interpret standards, generate transition journals, or certify compliance.

### Wave C — subledgers and managerial accounting

Milestones 7–9 add source-linked AR/AP, cash/bank matching, fixed assets, inventory, revenue/expense schedules, and ledger-derived management/cost/project views.

**Status:** Merged in PR #10. These are accounting-side records and calculations, not invoice, procurement, payment, physical inventory, asset operations, budgets, enterprise cost pools, or forecasting systems. Source and policy inputs remain explicit. Provider-backed reconciliation and qualified domain review remain open.

### Wave D — specialized accounting and group reporting

Wave D is not a completed accounting-compliance milestone. PR #11 introduced bounded shared prototypes in `src/core/specialized-accounting/foundations.ts`. PRs #31–#35 merged public bounded Foreign Currency, Lease, Intercompany, Consolidation and Fund Accounting domains. The current PR #36 branch proposes the sixth public domain, Government Accounting, extracting caller-supplied budget-control snapshots and source-linked posted effects into a bounded immutable API with approved policy/provenance and exact MajikMoney availability calculations. PR #36 verification remains pending.

- **Milestone 10:** FX provides source-backed quote/position contracts, exact BigInt minor-unit conversion, approved measurement-policy checks, and caller-classified remeasurement. Initial recognition, settlement, foreign-operation translation, source-selection controls, and qualified PAS 21/IAS 21 review remain open. Merged PR #32 adds caller-selected, evidence-backed lease payments and discount-rate inputs, QuantiFi XNPV initial liability measurement, ROU cost adjustments, and schedule/journal-link validation. Periodic schedule generation, initial posting, modifications, reassessments, termination, disclosure requirements, and qualified PFRS 16/IFRS 16 review remain open. Tax assessment and the other specialist prototypes remain internal; financial instruments are not implemented.
- **Milestone 11:** Intercompany Accounting is a merged public domain in PR #33 with entity/book/basis/account/period/functional-currency scope, posted journal evidence, source-idempotent ingestion, append-only confirmations, partial settlements and exact exception-preserving matching. Consolidation Accounting is a separate merged public domain in PR #34 with effective-dated perimeter snapshots, complete entity snapshots, caller-applied method evidence, shared FX conversion recomputation, posted elimination lineage and point-in-time balance projection. Legal control, method selection, ownership/NCI, comprehensive translation/CTA, elimination generation/reversal and consolidated statements remain open.
- **Milestone 12:** Government Accounting is proposed as a public bounded domain in PR #36. It validates caller-supplied appropriation/allotment/obligation/disbursement snapshots, computes exact availability, and records source-linked posted effects under an approved effective-dated policy. Authoritative budget-source integrations, budget execution, agency/account mappings, COA/PAG behavior, government statements and qualified review remain open. Framework/regulatory metadata still does not implement PFRS, IPSAS/PAG/COA, CDA, SEC, BSP, Insurance Commission or BIR behavior.
- **Milestone 13:** Fund Accounting is a merged public bounded domain in PR #35. Its immutable definitions, caller-classified restrictions, approved policy/provenance, exact posted movement links and date-pinned projections are implemented; restriction interpretation/releases, paired transfers, fund-to-GL reconciliation, nonprofit statements and qualified review remain open. Caller-valued sector-measurement aggregation remains internal and does not implement industry treatments.

The remaining internal prototypes and internal barrel are intentionally not public APIs; do not describe them as missing files or advertised package subpaths. FX, Lease, Intercompany, Consolidation and Fund Accounting are merged public bounded modules (PRs #31–#35). Government Accounting is proposed in PR #36 with curated root/package exports on the feature branch; it is not part of `main` until PR #36 merges. Tax and sector-specific prototypes remain internal. Each specialist domain still requires bounded contracts, authoritative source/effective-date controls, adversarial tests, public documentation, deliberate exports, packed-consumer verification, and professional review where required.

### Wave E — reporting, audit, reconciliation and MIS

The current package includes Notes and Disclosures assembly (PR #13), Audit Support evidence registers, a revision-pinned Accounting Actuals reader, and MIS Reporting composition of complete actuals with explicitly sourced external series.

Remaining work:
- Official framework/industry disclosure requirement catalogues, applicability rules, mandatory-note mappings, completeness evaluation against professionally reviewed sets, and reviewed presentation.
- External source integrations for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, bank APIs, and regulator platforms.
- Renderer/file-store workflows, digest verification against actual bytes, access/retention controls, and regulator export/submission workflows.
- Full Wave E repository conformance across each provider, including replay/conflict, concurrent writes, rollback, restart retention, namespace isolation, backup and restore.
- Qualified professional review for supported reporting scope and any assurance-related evidence.

Budget reports and budget calculations remain Budget Engine-owned. Accounting Engine provides posted actuals and accounting context only.

### Wave F — jurisdiction, framework packs and downstream actuals

Merged PR #30 delivers the shared Accounting Overlay architecture (see [ACCOUNTING_OVERLAY_ARCHITECTURE](docs/architecture/ACCOUNTING_OVERLAY_ARCHITECTURE.md)): a neutral abstract root, country/subnational/dependent-territory extension points, exact-version composition, and independent framework, authority, regulator, recordkeeping, industry and reporting layers. The initial Philippines graph separates PFRS, SEC, BSP, Insurance Commission, CDA, COA and BIR contributions.

The consolidated Wave F SDK foundation adds an exact authority-source registry; date posture, currentness and review evidence; a fail-closed declarative applicability evaluator requiring exact pack/jurisdiction versions, declared verified facts, reviewed source versions, non-conflicting rules and case-specific review; conformance fixture/observation contracts; a 17-entry Philippine metadata-only discovery catalogue with distinct SEC, BSP, IC, CDA, COA and BIR overlays; versioned Wave F snapshot repositories with an in-memory default and first-party provider-backed storage; and a documented downstream Accounting Actuals consumer contract.

Remaining gates:
- Revalidate every source against the signed current authority instrument, amendments and applicable effective-date rules; qualified reviewers must approve actual executable rule sets. The bundled Philippine source records remain `revalidation-required`, and no Philippine executable rule set is shipped.
- Add pack-specific adversarial conformance fixtures as actual professionally reviewed rules are implemented; the generic suite evaluator only compares observations supplied by an external runner.
- Implement any Budget Engine/actuals bridge in Budget Engine or application composition, not in Accounting Engine.
- First-party SQLite, IndexedDB, and PostgreSQL providers now include Wave F snapshot storage. Complete provider-specific Wave F conformance and real-runtime recovery evidence in Wave H before making durability claims.

### Wave G — production and ecosystem readiness

Wave G introduces an extensible, configurable persistence adapter framework, package/export verification, CodeQL analysis, and provider migration/recovery hooks and conformance requirements. The repository currently has a CodeQL workflow and Dependabot configuration, but no general hosted typecheck/test/build workflow.

**Adapter packaging rule:** first-party adapters are part of this repository and the `@thezelijah/accounting-engine` package. Place them with their owning domain or under a focused in-package integration/provider module and expose opt-in subpaths. Do not create separate official first-party adapter repositories or npm packages by default. Optional external SDKs must not be mandatory dependencies of the core/root import. Consumer-owned custom adapters remain supported.

Wave E `reporting` and Wave F `jurisdictionPacks` snapshot repositories default to isolated process-local in-memory adapters. A custom provider omitting either optional property receives a store-local fallback; those records are not durable unless the provider implements the corresponding repository contract.

Wave G PR #20 adds the extensible adapter framework, CodeQL analysis, and packed-consumer export verification. Wave H PRs #22–#26 add first-party SQLite, IndexedDB, and PostgreSQL providers behind opt-in subpaths, each with Journal, General Ledger, Period, Wave E/F snapshot repositories, checksummed migrations, and logical namespace backup/restore. PR #27 adds the shared provider conformance and restore-failure suite; PR #28 adds atomic reversal, stale-projection rejection, and interrupted SQL migration rollback/retry tests. Maintainer-confirmed: the standard test suite and `npm run check` passed after PR #28. Real-browser/worker IndexedDB, opt-in PostgreSQL server/pool, independent-process contention, unexpected crash/restart, failover, and deployment recovery evidence remain open.

## Framework priorities

Prioritize source-backed Philippine support while preserving global extensibility. Keep local adoption, accounting standards, regulator overlays, recordkeeping requirements, and industry packs as distinct versioned concepts. Validate every source's authority, applicability, effective dates, amendments, and entity scope before implementing behavior.

## Cross-engine dependencies

Accounting Engine depends directly on QuantiFi and MajikMoney. Tax calculation, enterprise costing, payroll, budgets, forecasts, product/service/subscription source records, and bank/payment-provider operations remain externally owned. Optional first-party adapters may translate supported external inputs, but their implementations belong in this repository/package and must use documented public contracts.

Budget Engine depends on Accounting Engine and consumes posted actuals through Accounting Engine's public APIs. Accounting Engine must not import, call, or host Budget Engine types, callbacks, or adapters. Any bridge belongs in Budget Engine or consuming-application composition.

## How to use this roadmap

Use this document for milestone sequencing. Use [CHECKLIST.md](CHECKLIST.md) for actionable remaining work and [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md) for detailed technical phase scope and acceptance criteria.


## Wave H — durable persistence providers and conformance

**Status:** First-party SQLite, IndexedDB, and PostgreSQL providers are merged through PRs #22–#26. PR #27 adds reusable cross-provider conformance and restore-failure tests. PR #28 adds atomic reversal, stale source-history rebuild rejection, and SQLite/PostgreSQL migration interruption/retry tests. Maintainer-confirmed: the standard suite and `npm run check` passed after PR #28; complete provider certification remains open.

Wave H delivers three opt-in provider implementations within this repository/package. The reusable contract exercises actual independent provider instances, not mocks. The merged work covers the following provider boundaries:

- **IndexedDB** for browser and worker runtimes, using native object-store transactions. Real-browser/worker and cross-tab conformance is still unverified.
- **SQLite** for embedded and local deployments, using the native async transaction contract, checksummed migrations, accounting repositories, exact MajikMoney serialization, and namespace-scoped logical backup/restore.
- **PostgreSQL** for server and managed relational deployments, using an application-injected pool, connection-scoped SERIALIZABLE write transactions, database-enforced uniqueness, bounded retry behavior, transaction-scoped advisory migration locking, and namespace backup/restore.

The shared conformance suite runs against two independent adapter instances sharing one namespace and backing store. It is registered for IndexedDB via `fake-indexeddb`, for SQLite when `node:sqlite` is available, and for PostgreSQL only when `ACCOUNTING_ENGINE_POSTGRES_URL` is configured. The merged PR #28 adds atomic reversal and original-journal status assertions, rejection of a rebuild prepared against stale journal history, exact reversal ledger rows, and SQL migration rollback/retry tests. `fake-indexeddb` is not real-browser evidence, and an opt-in PostgreSQL test is not considered run when skipped.

The PostgreSQL provider keeps `pg` optional and does not load a client from the package root or generic `/persistence` entrypoint. Its real-database integration suite is opt-in through explicit connection-string environment variables; driver tests run without a PostgreSQL service. PR #28 adds an interrupted-migration test that creates an isolated schema, injects invalid DDL after an earlier migration statement, checks transaction rollback, and retries with a fresh pool. It requires permission to create and drop a schema in the configured test database. The provider defaults `durable` and `crossProcessConcurrency` to false. Independent-pool contention, actual process crashes, failover, and deployment-specific recovery still require real-environment verification.

Each adapter extends `BaseAdapter`, implements the accounting-aware Journal, General Ledger, and Period repositories, and reuses the shared Wave E/F snapshot repositories where the provider transaction driver can meet their atomicity contract. Each adapter is exported only through an explicit opt-in subpath; provider clients are optional and must never load from the package root.

The merged SQLite and PostgreSQL tests exercise a controlled migration failure, transaction rollback, connection/pool reopen, safe retry, and idempotent re-application. This is not a power-loss or process-crash test. A provider is complete only after tests run against the actual database/runtime and cover concurrent instances, atomic posting/reversal, idempotent replay and conflict, optimistic writes, stable bounded queries, period controls, source-history-guarded ledger projection rebuild, snapshot versioning, migrations, consistent backup, checksum-verified restore, and crash/recovery behavior. Declared capabilities, mocks, and in-memory tests do not count as durable-provider evidence.

Consumer-owned Supabase, AWS, GCP, Firebase, MongoDB, and other integrations continue to extend `BaseAdapter` through their native provider transactions. They are not implied by the first-party adapters.

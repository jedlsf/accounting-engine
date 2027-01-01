# Accounting Engine Roadmap

> **Current baseline:** `main` includes Wave H PRs #22–#28, documentation close-out PR #29, framework/jurisdiction overlays PR #30, bounded Wave D domains PRs #31–#38, Wave I PR #40, Wave J PR #41 and Wave K PR #42.
> **Status:** Waves A–C, the Wave B/F overlay foundation, Waves I–K, Wave J and Wave L are merged. Wave D remains partial overall. Wave M is in progress on `feat/wave-m-reporting-ecosystem-integration`: it adds baseline PDF/XLSX/CSV rendering, actual-byte report integrity delivery, external source lineage contracts, reporting-provider conformance helpers and a versioned Accounting Actuals consumer envelope. Production-provider evidence, advanced document layout, external connector implementations and downstream Budget Engine mapping/import remain open. Wave H real-browser/worker, opt-in PostgreSQL, cross-process SQLite and deployment-recovery evidence remain manual verification and deployment gates.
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
| 10. Advanced accounting | FX, leases, financial instruments and tax accounting | Complete, reviewed specialist accounting modules | Wave K drafts FX recognition/remeasurement/settlement/foreign-operation translation and lease effective-interest, depreciation, event and disclosure workflows. Verification and qualified PFRS/IFRS review remain pending; financial instruments are deferred and tax calculation remains in Tax Engine |
| 11. Intercompany and consolidation | Reciprocal balances, nested group scope, confirmations, eliminations, translation, NCI and statements | Reproducible group reporting | Wave K drafts intercompany reconciliation runs, nested ownership/ownership history, NCI, elimination proposals/reversals and consolidated statements. Source-completeness, software verification and qualified review remain pending |
| 12. Philippine frameworks and overlays | PFRS, PFRS for SMEs/SEs, IFRS, IPSAS/PAG, CDA, COA, SEC, BSP, Insurance Commission and BIR recordkeeping boundaries | Versioned framework/applicability rules and source-backed regulatory schedule requirements | Wave L adds source-review governance and metadata profiles for IFRS 2027, IPSAS/PAG and CDA cooperative reporting. No Philippine rule set is yet professionally activated; schedules and treatments remain open |
| 13. Specialist and global packs | Fund, nonprofit, cooperative, public sector, sector-specific and other local frameworks | Versioned specialist coverage | PRs #35–#38 merge bounded Fund, Government, Tax-evidence and Specialized Industry measurement foundations. Government accounting remains bounded; nonprofit and cooperative runtime workflows, authoritative COA/PAG treatments, budget integrations and qualified review remain open |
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

Wave D is not a completed accounting-compliance milestone. PR #11 introduced shared prototypes; PRs #31–#38 merged bounded public Foreign Currency, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement domains. PR #38 extended Fund Accounting with source-evidenced restriction releases, paired transfers and fund-to-General-Ledger reconciliation. Wave K now drafts lifecycle implementations for the FX, Lease, Intercompany and Consolidation domains in one coordinated branch. The Wave K implementation, its final-head verification, and qualified accounting review are separate states; these changes do not certify complete PFRS/IFRS treatments.

- **Milestone 10:** Wave K drafts FX initial recognition, open-item remeasurement/settlement, foreign-operation translation, CTA worksheet residuals and exact journal lineage; it drafts lease effective-interest/ROU depreciation schedules, modifications/reassessments, impairment, termination and maturity data. These APIs preserve caller-selected policies, rates, classifications, accounts, assumptions and provenance. Tax Accounting remains an external-assessment evidence domain and Tax Engine retains tax law/calculations. Financial instruments are explicitly deferred. Software verification and qualified PAS 21/IAS 21 and PFRS 16/IFRS 16 review are still pending.
- **Milestone 11:** Wave K extends Intercompany Accounting with date-pinned reconciliation runs that preserve unmatched/ambiguous/confirmation/variance exceptions. Consolidation drafts nested effective-dated ownership, exact direct/indirect fractions, append-only ownership decisions, NCI allocations, balanced elimination proposals and reversals, posted journal lineage and five-statement group projections with explicit balance-sheet and cash-flow reconciliation states. Control and method conclusions, complete translated source balances, mapping, elimination calculations and disclosure assumptions remain caller-owned. Qualified review of applicable PFRS/IFRS requirements remains pending.
- **Milestone 12:** Government Accounting is a merged bounded public domain in PR #36. It validates caller-supplied appropriation/allotment/obligation/disbursement snapshots, computes exact availability, and records source-linked posted effects under approved effective-dated policy. Authoritative budget-source integrations, budget execution, agency/account mappings, COA/PAG behavior, government statements and qualified review remain open. Framework/regulatory metadata still does not implement PFRS, IPSAS/PAG/COA, CDA, SEC, BSP, Insurance Commission or BIR behavior.
- **Milestone 13:** Fund Accounting is a merged public bounded domain in PR #35. Its immutable definitions, caller-classified restrictions, approved policy/provenance, exact posted movement links and date-pinned projections are implemented; restriction interpretation/releases, paired transfers, fund-to-GL reconciliation, nonprofit statements and qualified review remain open. PR #37 exposes caller-valued sector-measurement aggregation through a dedicated public module but does not implement industry treatments.

The shared `specialized-accounting` directory now retains only metadata-only framework/regulatory catalogues and report-artifact manifest evidence helpers. PRs #31–#36 provide bounded public FX, Lease, Intercompany, Consolidation, Fund and Government modules. PR #37 adds Tax Accounting external-result evidence recording and Specialized Industry caller-valued measurements. Tax law/calculation and sector-specific treatment remain external or deferred. Each specialist domain still requires source-owner/effective-date controls, adversarial tests, packed-consumer verification and qualified review before standards-compliance claims.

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

The shared conformance suite runs against two independent adapter instances sharing one namespace and backing store. It is registered for IndexedDB via `fake-indexeddb`, for SQLite when `node:sqlite` is available, and for PostgreSQL only when `ACCOUNTING_ENGINE_POSTGRES_URL` and the optional `pg` client are configured. Local manual verification can set `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1` and `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1` to fail closed when a required integration environment is unavailable. The merged PR #28 adds atomic reversal and original-journal status assertions, rejection of a rebuild prepared against stale journal history, exact reversal ledger rows, and SQL migration rollback/retry tests. `fake-indexeddb` is not real-browser evidence, and an opt-in PostgreSQL test is not considered run when skipped.

The PostgreSQL provider keeps `pg` optional and does not load a client from the package root or generic `/persistence` entrypoint. Its real-database integration suite is opt-in through explicit connection-string environment variables; driver tests run without a PostgreSQL service. PR #28 adds an interrupted-migration test that creates an isolated schema, injects invalid DDL after an earlier migration statement, checks transaction rollback, and retries with a fresh pool. It requires permission to create and drop a schema in the configured test database. The provider defaults `durable` and `crossProcessConcurrency` to false. Independent-pool contention, actual process crashes, failover, and deployment-specific recovery still require real-environment verification.

Each adapter extends `BaseAdapter`, implements the accounting-aware Journal, General Ledger, and Period repositories, and reuses the shared Wave E/F snapshot repositories where the provider transaction driver can meet their atomicity contract. Each adapter is exported only through an explicit opt-in subpath; provider clients are optional and must never load from the package root.

The merged SQLite and PostgreSQL tests exercise a controlled migration failure, transaction rollback, connection/pool reopen, safe retry, and idempotent re-application. This is not a power-loss or process-crash test. A provider is complete only after tests run against the actual database/runtime and cover concurrent instances, atomic posting/reversal, idempotent replay and conflict, optimistic writes, stable bounded queries, period controls, source-history-guarded ledger projection rebuild, snapshot versioning, migrations, consistent backup, checksum-verified restore, and crash/recovery behavior. Declared capabilities, mocks, and in-memory tests do not count as durable-provider evidence.

Consumer-owned Supabase, AWS, GCP, Firebase, MongoDB, and other integrations continue to extend `BaseAdapter` through their native provider transactions. They are not implied by the first-party adapters.


## Wave I — SDK architecture simplification and developer experience

**Status:** Implemented and merged in PR #40 (2027-01-01). The source tree groups implemented domains under `src/core/domains/`, with `common`, `persistence`, `utils`, and `engine` kept as separate layers. The package exports the curated `./domains`, `./utils`, and `./client` entrypoints while preserving the root facade and opt-in persistence/provider entrypoints.

Wave I consolidated the SDK structure without removing accounting context or capability:
- Grouped implemented accounting domains under `src/core/domains/` and exposed them through one curated `./domains` barrel.
- Kept `common` and `persistence` separate from the domain layer.
- Added the focused `src/core/utils/` developer-experience layer for typed builders, safe parsers, inspectors and explicit pure migrations/upgrades that delegate to authoritative domain APIs.
- Added the contract-backed, framework-neutral `AccountingEngineClient` under `src/core/engine/`, composing the existing Accounting Store, provider lifecycle, exact-version overlays and typed external integration ports.
- Preserved root-level named exports and existing persistence/provider subpaths while removing individual domain package subpaths as an intentional breaking import change. No compatibility aliases were introduced.

The public `./domains`, `./utils`, and `./client` paths are implemented in the merged package manifest and source barrels. The breaking import-surface migration is documented in [SDK architecture migration](docs/migrations/SDK_ARCHITECTURE_WAVE_I.md).

**Plan documents:**
- [Architecture design](docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md)
- [Domain/export consolidation plan](docs/superpowers/plans/2027-01-01-accounting-domain-export-consolidation.md)
- [Utilities implementation plan](docs/superpowers/plans/2027-01-01-accounting-sdk-utilities.md)
- [AccountingEngineClient implementation plan](docs/superpowers/plans/2027-01-01-accounting-engine-client.md)

**Architecture delivery criteria (implemented in PR #40):** domain folders were moved with behavior and history preserved; domain, utils, and client barrels resolve to actual implementations; individual domain package exports were removed without affecting root imports or persistence/provider entrypoints; dependency direction and pure-function boundaries are tested; client initialization/state/disposal and resource ownership are covered; and public documentation reflects the shipped API. Final-head package verification and manual runtime execution evidence are tracked separately in Wave J.


## Wave J — verification and release foundations

**Status:** In progress in consolidated draft PR #41. The maintainer requested manual verification; Wave J does not add or modify hosted build/test CI. The existing CodeQL workflow and Dependabot configuration remain unchanged.

Wave J reconciles Wave I's merged implementation with repository documentation, adds a manual verification/support matrix, strengthens fail-closed local requirements for native SQLite and real PostgreSQL integration suites, verifies the packed public package and optional-provider boundaries, and adds real-browser/dedicated-worker IndexedDB coverage.

The maintainer runs and records the following manually:

- Clean-install, typecheck, unit/integration test, build and packed-package checks on Node.js 22.12.0, 24.x and 26.x. Node 22.12.0 requires `--experimental-sqlite` for native SQLite coverage.
- Native SQLite file-backed independent-connection, posting/reversal, migration, exact-money, backup/restore and recovery tests.
- Real PostgreSQL server and independent-pool integration, with `ACCOUNTING_ENGINE_POSTGRES_URL` and a separate disposable `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`.
- Real Chromium IndexedDB tests with separate browser contexts and a dedicated module worker; `fake-indexeddb` remains fast unit coverage, not browser evidence.
- Packed-tarball imports for every declared package entrypoint, including optional `pg` isolation.

Use `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1` and `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1` for required local runs. They turn unavailable real-runtime requirements into test failures instead of silent skips. These flags do not provision services or run tests automatically.

**Wave J exit criteria:** all declared package entrypoints pass packed-consumer import; required Node/runtime test commands are manually run and recorded; real SQLite and PostgreSQL suites execute rather than skip; native Chromium/worker IndexedDB coverage passes; the verification matrix describes only observed versions and behaviors; and documentation distinguishes implementation, test evidence, professional review and deployment certification. Wave J does not certify provider production readiness, unexpected crash/power-loss recovery, failover/PITR, browser eviction resistance, or hosted-service compatibility.


## Wave L — Philippine framework source governance and activation

**Status:** In progress on `feat/wave-l-philippine-framework-activation`. The branch adds an append-only authority-source review contract, a refreshed 1 January 2027 source registry snapshot, and metadata profiles for the international IFRS 2027 reference, IPSAS with Philippine Application Guidance, and the CDA cooperative reporting framework. The framework resolver and Wave F applicability evaluator remain fail-closed foundations; no bundled Philippine eligibility or accounting-treatment rule set is professionally activated.

The source refresh distinguishes local PFRS adoption dates from international IFRS dates. The FSRSC source register identifies specified Philippine pronouncements effective from 1 January 2027. IFRS 18/19 international effective dates do not establish Philippine adoption. The IPSASB 2026 Handbook is an international source; Philippine PAG is separately issued by COA and must be sourced and versioned instrument by instrument.

- **#49 — Authority-source governance:** implemented as an append-only review event that creates a new exact source version and registry snapshot. `reviewed-current` requires recorded professional-review and qualification evidence. The bundled source entries remain `revalidation-required`.
- **#50 — Applicability and framework rules:** existing Wave F predicates, verified facts and case-specific review remain the execution foundation. The new profiles are metadata-only. No legal eligibility thresholds or recognition/measurement rules are activated without exact sources, reviewed fixtures and qualified sign-off.
- **#51 — Regulatory schedules and disclosures:** use the exact-version disclosure coverage assessor and source-backed schedule contracts, but do not claim a regulator schedule set is complete until the signed manuals, fields, effective windows and professional reviews are implemented.
- **#52 — Specialist extensions:** Government Accounting remains bounded to caller-supplied budget controls and posted effects. Nonprofit and Cooperative Accounting remain planned until their sector-specific contracts, source requirements and journal-lineage tests are reviewed.

Tax preparation is excluded from Wave L. BIR references are limited to authority/recordkeeping provenance; no eBIRForms dependency, return schemas, tax calculations, return preparation or filing workflows are added to Accounting Engine.

See the [Wave L plan](docs/superpowers/plans/2027-01-01-wave-l-philippine-framework-activation.md).

## Wave K — advanced accounting lifecycle completion

**Status:** Implementation drafted in consolidated branch `feat/wave-k-advanced-accounting-lifecycle`. One coordinated PR is planned to cover FX, Lease, Intercompany and Consolidation. Final-head typecheck, full tests, build, packed-consumer verification and qualified accounting review have not yet been recorded.

### FX lifecycle

- Initial recognition from a caller-selected transaction-date spot quote and approved recognition policy.
- Open-item roll-forward with remeasurement before later partial/full settlement, explicit carrying-value allocation/rounding, realized difference classification and source event/idempotency evidence.
- Foreign-operation translation from caller-attested source components with explicit closing/average/historical quote bases and distinct presentation-book policy.
- CTA is returned as the balancing residual of the supplied complete translation worksheet; it is not a substitute for source completeness or qualified IAS 21/PAS 21 review.
- Balanced unposted journal proposals and exact same-journal/batch posted-lineage checks.

### Lease lifecycle

- Commencement recognition proposal, rolling effective-interest liability schedule and straight-line/units-of-production ROU depreciation schedule.
- Caller-selected modification/reassessment/index-reset decisions and future cash flows, signed ROU adjustment, impairment from caller-supplied recoverable amount, termination derecognition and maturity disclosure snapshot.
- The separate-lease decision is retained; creation and approval of the separate lease record remains caller-owned.
- Balanced unposted proposals and exact posted journal-lineage checks; no statutory disclosure or PFRS 16 / IFRS 16 compliance claim.

### Intercompany and consolidation lifecycle

- Deterministic date-pinned reconciliation over caller-supplied reciprocal balances, preserving unmatched, duplicate, ambiguous and confirmation/variance exceptions.
- Nested ownership hierarchy with caller-selected control/method decisions, exact rational roll-up, source evidence and append-only ownership changes.
- NCI allocations from explicitly classified net-asset, profit/loss or OCI attribution bases.
- Generic and reciprocal intercompany elimination proposals, explicit confirmation/exception choice, exact posted lineage and reversal proposals referencing original posted lines.
- Consolidated position, profit/loss, OCI, changes-in-equity and cash-flow projection with explicit balance sheet and cash reconciliation results.

### Guardrails and exit criteria

- Policy, rate/discount evidence, control and ownership decisions, account/statement mappings, source completeness, classification, rounding and approval remain caller-owned.
- The SDK returns balanced proposals; the consuming application performs authorization, posting, storage and period controls.
- Run `npm run check` and packed-consumer verification on the final branch head; record versions and results. Authored tests are not passing evidence until executed.
- Obtain qualified review of applicable PFRS/IFRS requirements before stating standards compliance or relying on generated statutory reporting.
- Do not modify hosted CI, CodeQL or Dependabot configuration as part of this wave.

See [Wave K implementation plan](docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md) and [Progress Checklist](CHECKLIST.md).


## Wave M — Reporting delivery and ecosystem integration

| PR scope | Deliverable | Current status |
|---|---|---|
| #53 Report rendering, storage and byte-level integrity | Bounded report document, baseline PDF/XLSX/CSV renderers, SHA-256 over renderer bytes, storage authorization/retention contract and verified readback before artifact manifest return | Wave M implementation branch; final-head verification and real-provider evidence pending |
| #54 External source integration contracts and adapters | Read-only capture contract preserving adapter/source version, exact revision, capture time, completeness, fingerprint and normalized reconciliation items | Foundational capture contract implemented; provider-specific connectors remain downstream/opt-in work |
| #55 Reporting, reconciliation and disclosure provider conformance | Append-only snapshot conformance and actual-byte storage/access/retention conformance helpers | Helpers and focused tests drafted; provider-by-provider execution evidence pending |
| #56 Accounting Actuals → Budget Engine | Versioned JSON-safe actuals envelope with exact minor-unit values, scope, source, posting, reversal and revision lineage | Accounting-side export implemented; Budget Engine mapping/import and variance workflows remain downstream-owned |

Wave M does not add a Budget Engine dependency. Data flows outward from Accounting Engine; Budget Engine/application remains the importing consumer. Baseline PDF/XLSX renderers intentionally do not claim advanced styling, accessibility, regulator-template fidelity or production certification.

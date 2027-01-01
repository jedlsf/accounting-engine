# Accounting Engine

[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-Vitest-6E9F18)](https://vitest.dev/)

**Accounting Engine** is an independent, reusable TypeScript accounting domain SDK in the Majikah Finance Engine ecosystem.

- **Package:** @thezelijah/accounting-engine
- **Language:** TypeScript
- **Module format:** ESM
- **Calculation foundation:** @thezelijah/quanti-fi
- **Money representation:** @thezelijah/majik-money
- **Testing:** Vitest

The engine is designed to support accounting from general-ledger foundations through financial accounting, management accounting, subledgers, specialized accounting, and jurisdiction-specific reporting. Philippine reporting needs are first-class alongside global framework compatibility.

## Architecture

The governing separation is:

- **QuantiFi calculates.** Reuse mathematical and financial calculations rather than recreating them.
- **MajikMoney represents money.** Currency-bearing values use MajikMoney; the engine does not define another Money type.
- **Accounting Engine owns accounting.** It owns its accounting records, posting lifecycle, ledger invariants, accounting policies, workflows, and reporting projections.
- **Framework packs define reporting requirements.** Frameworks and editions are explicitly selected, versioned, and effective-dated.
- **Jurisdiction overlays extend the core.** Shared abstract contracts keep country, subnational, territory, framework, regulator and recordkeeping layers independently composable.
- **Applications compose engines.** Databases, transport, authentication, authorization, user interfaces, and deployment topology belong to consuming applications or adapters.

General Ledger is a rebuildable projection of committed journal history, not a competing source of truth. The persistence contract is provider-neutral and includes a configurable BaseAdapter and an isolated in-memory reference adapter. First-party SQLite, IndexedDB, and PostgreSQL AccountingPersistenceAdapters ship through opt-in subpaths and implement Journal, General Ledger, Period, and Wave E/F snapshot persistence, checksummed migrations, and checksummed logical namespace backup/atomic restore. SQLite uses Node's built-in `node:sqlite`; IndexedDB uses native browser/worker transactions; PostgreSQL uses an application-injected pool with serializable write transactions, bounded retries, and advisory-locked migrations. PRs #27–#28 add independent-connection conformance, atomic reversal, stale-projection rejection, restore-failure, and SQL migration rollback/retry tests. Maintainer-confirmed: the standard test suite and `npm run check` passed after PR #28 merged. Real-browser/worker, opt-in PostgreSQL server/pool, multi-process contention, unexpected crash/restart, failover, and deployment recovery are still separate evidence gates; passing the package check alone does not certify provider durability.

Read the [Architecture](docs/architecture/ARCHITECTURE.md), [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md), [Framework Support Strategy](docs/architecture/FRAMEWORK_SUPPORT.md), [Philippine Accounting Landscape](docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md), and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## SDK entrypoints

| Import | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated root API; existing named exports remain available |
| `@thezelijah/accounting-engine/domains` | Implemented accounting domain contracts and shared domain primitives |
| `@thezelijah/accounting-engine/utils` | Focused helper APIs, currently including exact-minor-unit MajikMoney serialization |
| `@thezelijah/accounting-engine/client` | Asynchronous AccountingEngineClient and typed lifecycle/integration contracts |
| `@thezelijah/accounting-engine/persistence` | Provider-neutral persistence contracts and Accounting Store |
| `@thezelijah/accounting-engine/persistence/indexeddb` | Optional IndexedDB provider |
| `@thezelijah/accounting-engine/persistence/sqlite` | Optional SQLite provider |
| `@thezelijah/accounting-engine/persistence/postgresql` | Optional PostgreSQL provider |

## Current repository status

Waves A–C are merged: accounting foundations, journals and double-entry posting, General Ledger, Trial Balance, period controls/close, four-statement financial reporting, and the bounded Wave C subledger and management-accounting domains.

Wave D (Milestones 10–13) remains partial. PRs #31–#38 merge bounded public Foreign Currency, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement domains, including caller-evidenced Fund Accounting restriction releases, paired inter-fund transfers and fund-to-General-Ledger reconciliation (PR #38). Full FX/lease lifecycles, comprehensive consolidation, authoritative government-budget integrations, COA/PAG rules, nonprofit/cooperative workflows and sector treatments remain incomplete or require authoritative source-owner and qualified professional review; financial instruments are deferred from supported scope.

Wave E includes Notes and Disclosures assembly and caller-maintained disclosure coverage assessment, Audit Support evidence registers, revision-pinned Accounting Actuals, MIS composition, unified source-versioned Reconciliation, first-party source normalizers for existing accounting domains, immutable report-artifact manifests, and versioned reporting snapshots. Wave F includes jurisdiction definitions/relationships, exact-version pack manifests/selection, authority-source records, fail-closed applicability/conformance foundations, Philippine metadata-only discovery, Wave F snapshot repositories, and the Accounting Actuals consumer contract. The first-party persistence providers persist Wave E/F snapshots; a custom adapter that omits either optional repository still receives a process-local fallback.

Wave G introduced the extensible BaseAdapter framework. Wave H PRs #22–#28 deliver first-party SQLite, IndexedDB, and PostgreSQL providers, namespace backup/restore, shared conformance, atomic reversal, stale-projection checks, and migration rollback/retry coverage. PR #29 reconciles repository progress, PR #30 adds extensible framework-family and jurisdiction-overlay composition, and PRs #31–#38 deliver the bounded Wave D public domains and Fund Accounting lifecycle additions. Maintainer-confirmed: all tests and `npm run check` passed after PR #28 merged; this does not verify PRs #30–#38. Earlier PR #33 and #34 maintainer checks reported failures later fixed, but successful final-head reruns were not reported. Provider deployment certification, real-browser/worker testing, and real PostgreSQL integration remain open.

Wave I's SDK architecture consolidation is implemented and merged in PR #40. Wave J verification and release foundations are merged in PR #41. Wave J adds the fail-closed local SQLite/PostgreSQL test requirements, real-browser/worker IndexedDB harness, packed-consumer verifier and manual verification matrix; provider/runtime/deployment evidence is still maintained separately. No hosted build/test CI was added, and CodeQL and Dependabot remain unchanged.

**Wave K — Advanced Accounting Lifecycle Completion** merged in PR #42. It adds FX recognition/remeasurement/settlement and foreign-operation translation; lease effective-interest/depreciation schedules, remeasurement, impairment, termination and disclosure snapshots; intercompany reconciliation; and nested consolidation, NCI, elimination proposals/reversals and statement projections. A merge does not establish fresh final-head software verification or qualified accounting review. Caller policy choices, source evidence, rates, ownership/control decisions, mappings and assumptions remain authoritative; generated journals are proposals, not posted entries. See the [Wave K plan](docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md) and [CHECKLIST.md](CHECKLIST.md).

**Wave L — Philippine Frameworks and Accounting Pack Activation** is in progress on [the consolidated branch](https://github.com/jedlsf/accounting-engine/tree/feat/wave-l-philippine-framework-activation). This branch adds append-only source-review governance, a 1 January 2027 source-register snapshot, and metadata profiles for IFRS 2027, IPSAS with Philippine Application Guidance, and the CDA cooperative framework. It does not activate standards interpretations or regulator schedules: source records remain `revalidation-required`, profiles remain metadata-only, and professional review plus final-head software verification are outstanding. Tax preparation and eBIRForms integration are explicitly out of scope. See the [Wave L plan](docs/superpowers/plans/2027-01-01-wave-l-philippine-framework-activation.md).

## What remains before calling the repository complete

The core SDK and first-party persistence providers are implemented, but “complete” depends on the product promise. The main remaining work is:

| Area | Remaining work |
| --- | --- |
| **Specialist accounting (Waves D/K)** | Bounded public domains are merged (PRs #31–#38). Wave K drafts full FX and lease lifecycle workflows, intercompany reconciliation runs, and nested consolidation/NCI/elimination/statement projections. Final-head software verification and qualified accounting review are pending. Authoritative budget integrations, COA/PAG rules, nonprofit/cooperative workflows and sector treatments remain separate; financial instruments are deferred. |
| **Frameworks and Philippine packs (Waves B/F/L)** | Wave L adds append-only authority-source review events and 2027 framework/source metadata. Exact-version applicability rules, regulator schedules and disclosure catalogues still require current authoritative instruments, tested rules and qualified source-owner review. All bundled source currentness remains revalidation-required. |
| **Reporting delivery (Wave E)** | Add required external source adapters, authoritative disclosure catalogues, report rendering/file storage, byte-level digest verification, export/retention controls, and professional review. Current report artifacts are manifests, not rendered files. |
| **Persistence assurance (Wave H)** | Test IndexedDB in real browsers/workers; execute the opt-in PostgreSQL suite on supported servers/pools; test multi-process contention, unexpected crash/restart, backup/restore drills, failover/PITR, and deployment operations. Keep provider capability claims conservative until then. |
| **Security and operations** | Implement authentication, authorization, tenant isolation, segregation of duties, access logging, secrets/encryption, retention, monitoring, and recovery in the consuming application/provider. These are not supplied by the SDK itself. |
| **Ecosystem and release** | Build the Accounting Actuals bridge downstream in Budget Engine/application composition if needed; add conventional build/test CI if required; finish release versioning, registry publication, support matrix, and installed-consumer smoke tests. |

This is an accounting SDK, not a complete ERP, tax engine, payroll system, bank/payment platform, regulatory filing service, or independent audit provider. See [CHECKLIST.md](CHECKLIST.md) for the actionable gates and the distinction between code completion, software verification, professional approval, and deployment certification.

## Reporting and integration boundaries

The public reporting surface includes Trial Balance, four mapped financial statements, structured Notes and Disclosures, caller-maintained disclosure coverage assessment, Audit Support evidence registers, MIS composition, unified Reconciliation, and immutable report-artifact manifests. Wave F adds source-backed authority registries, exact-version applicability rule sets, fail-closed decision assessment, fixture-based conformance comparison, a distinct Philippine authority/pack discovery catalogue, and versioned snapshot repositories (process-local by default, with first-party provider-backed persistence). Reconciliation compares normalized source balances/movements against verified Accounting Actuals, preserves exact variances and exceptions, and only pairs line items using explicit caller-supplied matching references. Built-in normalizers cover bank statements, AR/AP open items, subledger control balances, fixed assets, inventory, and Trial Balance. Statement-line comparison recomputes account-backed values from the exact Trial Balance and mapping set; externally supplied lines remain unassessed. No balancing journals, fuzzy matching, automatic currency conversion, or forced balancing are performed. Disclosure coverage assesses an exact caller-maintained, source-versioned requirement set; it does not authenticate the source or certify standards compliance. Report-artifact manifests retain the external renderer/version, digest, storage reference, and exact source snapshots, but this package does not render or upload files.

Audit-ready accounting records and evidence can support an external audit, but Accounting Engine does not issue an independent audit opinion or certify its own reports as audited. Budget management is owned by the separate Budget Engine, which depends on Accounting Engine. Accounting Engine provides posted actuals and accounting context; it has no reverse dependency, callback or Budget Engine plugin host. See [Reporting and Assurance](docs/architecture/REPORTING_AND_ASSURANCE.md), [Accounting-to-Budget Engine Boundary](docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md), and the [Accounting Actuals Consumer Contract](docs/integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md).

## Adapter architecture

First-party provider, source-system, and reporting adapters are opt-in modules inside this repository and npm package. They are not separate official adapter repositories or npm packages by default. BaseAdapter is the common extension point; providers supply accounting-specific repositories and may reuse BaseSnapshotRepository through a transactional storage driver. Optional external SDKs remain isolated from mandatory core dependencies and the package-root import. Consumer-owned custom adapters remain supported through documented ports.

## Install

Once published:

    npm install @thezelijah/accounting-engine

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

## Public entrypoints

The package root is `src/index.ts`; the curated public facade is `src/accounting-engine.ts`. Merged specialist subpaths include `foreign-currency-accounting` (PR #31), `lease-accounting` (PR #32), `intercompany-accounting` (PR #33), `consolidation-accounting` (PR #34), `fund-accounting` (PR #35), and `government-accounting` (PR #36). PR #37 adds `tax-accounting` for externally assessed tax-result evidence and `specialized-industry-accounting` for caller-valued measurements only. PR #38 merged caller-evidenced restriction releases, paired transfers and fund-to-GL reconciliation into the existing `fund-accounting` subpath. Other implemented subpaths include `accounting-foundations`, `chart-of-accounts`, `journal-accounting`, `general-ledger`, `trial-balance`, `persistence`, `accounting-periods-and-close`, `financial-accounting`, `financial-reporting`, `notes-and-disclosures`, `audit-support`, `reconciliation`, `report-artifacts`, `framework-support`, `jurisdiction-and-packs`, `accounting-overlays`, `accounting-actuals`, `mis-reporting`, `subledger-accounting`, `accounts-receivable`, `accounts-payable`, `cash-and-bank-accounting`, `fixed-asset-accounting`, `inventory-accounting`, `revenue-recognition`, `expense-accounting`, `management-accounting`, `cost-accounting`, and `project-accounting`, plus the opt-in `@thezelijah/accounting-engine/persistence/sqlite`, `@thezelijah/accounting-engine/persistence/indexeddb`, and `@thezelijah/accounting-engine/persistence/postgresql` provider subpaths. Tax Accounting and Specialized Industry Accounting are bounded evidence/measurement modules; their package subpaths do not expose tax calculation or sector-specific accounting treatments.

**SDK architecture (Wave I):** Accounting domains are physically grouped under `src/core/domains/` and published through `@thezelijah/accounting-engine/domains`. The framework-neutral application client is available through `/client`, focused developer utilities through `/utils`, and provider-neutral plus optional provider persistence paths remain under `/persistence`. Individual domain package subpaths have been removed; existing root named imports remain available. See the [migration guide](docs/migrations/SDK_ARCHITECTURE_WAVE_I.md), [design](docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md), and [implementation plans](docs/README.md#sdk-architecture-simplification-wave-i).

See [API Reference](API_REFERENCE.md), [Jurisdiction and Accounting Packs](src/core/jurisdiction-and-packs/README.md), [Accounting Overlay Architecture](docs/architecture/ACCOUNTING_OVERLAY_ARCHITECTURE.md), and [Installation Guide](INSTALLATION_GUIDE.md).

## Ecosystem

This package follows the [Majikah Finance Engine Ecosystem architecture](https://github.com/jedlsf/quanti-fi/blob/main/docs/architecture/MAJIKAH_FINANCE_ENGINE_ECOSYSTEM.md).

Related packages:
- [QuantiFi](https://github.com/jedlsf/quanti-fi)
- [MajikMoney](https://github.com/jedlsf/majik-money)

## Development

    npm install
    npm run typecheck
    npm test
    npm run build
    npm run check

See [Contributing](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) for repository conventions.

## Important notice

The SDK is a software foundation, not legal, accounting, audit, tax, or regulatory advice. A framework profile, calculation, or generated report does not by itself establish compliance. Applicable standards, regulator issuances, effective dates, entity eligibility, and professional judgments must be validated for the intended reporting period and entity.

## Project planning

The repository maintains three complementary planning documents:
- [Masterplan](https://github.com/jedlsf/accounting-engine/blob/main/MASTERPLAN.md) — long-term product scope, domain ownership, and architecture principles.
- [Roadmap](https://github.com/jedlsf/accounting-engine/blob/main/ROADMAP.md) — strategic milestones and delivery waves.
- [Checklist](https://github.com/jedlsf/accounting-engine/blob/main/CHECKLIST.md) — implementation, framework, testing, and release acceptance gates.

The detailed technical phase plan remains in [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).


## Wave M — reporting delivery and ecosystem integration

Wave M adds first-party baseline PDF/XLSX/CSV report rendering, external report storage contracts with access/retention policy references, SHA-256 and byte-length verification against bytes read back from storage, external source capture lineage, and reporting-provider conformance helpers. The storage provider owns physical bytes and enforcement; the SDK returns a report manifest only after readback verification. The baseline PDF renderer has limited text layout and ASCII glyph support; the baseline XLSX renderer creates a simple single-sheet OOXML workbook. They are not advanced or regulator-certified presentation engines.

Accounting Actuals also gains a versioned JSON-safe consumer envelope. It exposes complete, reconciled accounting facts and source lineage as exact minor-unit strings for a downstream Budget Engine adapter. Accounting Engine has no Budget Engine dependency; category mapping, budgeting, forecasts, commitments and budget-versus-actual remain downstream-owned.

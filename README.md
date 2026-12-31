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
- **Applications compose engines.** Databases, transport, authentication, authorization, user interfaces, and deployment topology belong to consuming applications or adapters.

General Ledger is a rebuildable projection of committed journal history, not a competing source of truth. The persistence contract is provider-neutral and includes a configurable BaseAdapter, an isolated in-memory reference adapter, and transactional storage-driver contracts for reusable Wave E/F immutable snapshot repositories. First-party provider/source/reporting adapters are intended to ship inside this repository and npm package as opt-in modules, not separate official adapter packages. The package ships opt-in SQLite, IndexedDB, and PostgreSQL AccountingPersistenceAdapters through `/persistence/sqlite`, `/persistence/indexeddb`, and `/persistence/postgresql`. Each implements Journal, General Ledger, Period, and Wave E/F snapshot persistence, plus checksummed logical namespace backup and atomic restore. SQLite uses Node's built-in `node:sqlite`; IndexedDB uses native browser/worker transactions; PostgreSQL uses a connection-scoped pool contract with serializable write transactions, bounded retry, and advisory-locked migrations. Real-browser and PostgreSQL integration, independent-connection contention, recovery, and full provider conformance remain operational verification gates. Interface compatibility or declared capabilities alone do not establish durable transaction guarantees.

Read the [Architecture](docs/architecture/ARCHITECTURE.md), [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md), [Framework Support Strategy](docs/architecture/FRAMEWORK_SUPPORT.md), [Philippine Accounting Landscape](docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md), and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## Current repository status

Waves A–C are merged: accounting foundations, journals and double-entry posting, General Ledger, Trial Balance, period controls/close, four-statement financial reporting, and the bounded Wave C subledger and management-accounting domains.

Wave D (Milestones 10–13) was consolidated in PR #11 but remains partial. Selected FX, lease, intercompany, fund, government/tax evidence, consolidation, specialist-measurement, and framework/regulatory metadata prototypes live in an internal module deliberately not exported as a supported public API. Complete accounting treatments, financial instruments, full consolidation, local framework behavior, and qualified review remain open.

Wave E now includes Notes and Disclosures assembly and caller-maintained disclosure coverage assessment, Audit Support evidence registers, revision-pinned Accounting Actuals, MIS composition, unified source-versioned Reconciliation, first-party source normalizers for existing accounting domains, and immutable report-artifact manifests. It also exposes versioned reporting-snapshot repositories through the Accounting Store. These are bounded SDK foundations: requirement catalogues remain caller-maintained and professionally reviewed; audit assurance, source authenticity, external render/upload, non-built-in system integrations, and durable provider guarantees are not implied. Wave F is merged and includes jurisdiction definitions/relationships, exact-version pack manifests/selection, source-backed authority records, fail-closed applicability and conformance foundations, Philippine metadata-only discovery, process-local Wave F repositories, and the Accounting Actuals consumer contract. Wave G introduced the extensible BaseAdapter framework and repeatable package verification. Wave H now includes first-party SQLite, IndexedDB, and PostgreSQL AccountingPersistenceAdapters, each with checksummed logical namespace backup and atomic restore. SQLite uses Node's built-in `node:sqlite`; IndexedDB targets browser/worker runtimes; PostgreSQL accepts an application-injected pool and keeps `pg` optional. Real-provider conformance and deployment-specific durability/recovery evidence remain open; no provider is represented as production-ready.

The current main checklist marks `npm run check` and packed-tarball consumer verification complete following the latest implementation work. Conventional GitHub Actions CI is currently absent; see [CHECKLIST.md](CHECKLIST.md) for remaining release and production gates.

## Reporting and integration boundaries

The public reporting surface includes Trial Balance, four mapped financial statements, structured Notes and Disclosures, caller-maintained disclosure coverage assessment, Audit Support evidence registers, MIS composition, unified Reconciliation, and immutable report-artifact manifests. Wave F adds source-backed authority registries, exact-version applicability rule sets, fail-closed decision assessment, fixture-based conformance comparison, a distinct Philippine authority/pack discovery catalogue, and process-local persistence for these records. Reconciliation compares normalized source balances/movements against verified Accounting Actuals, preserves exact variances and exceptions, and only pairs line items using explicit caller-supplied matching references. Built-in normalizers cover bank statements, AR/AP open items, subledger control balances, fixed assets, inventory, and Trial Balance. Statement-line comparison recomputes account-backed values from the exact Trial Balance and mapping set; externally supplied lines remain unassessed. No balancing journals, fuzzy matching, automatic currency conversion, or forced balancing are performed. Disclosure coverage assesses an exact caller-maintained, source-versioned requirement set; it does not authenticate the source or certify standards compliance. Report-artifact manifests retain the external renderer/version, digest, storage reference, and exact source snapshots, but this package does not render or upload files.

Audit-ready accounting records and evidence can support an external audit, but Accounting Engine does not issue an independent audit opinion or certify its own reports as audited. Budget management is owned by the separate Budget Engine, which depends on Accounting Engine. Accounting Engine provides posted actuals and accounting context; it has no reverse dependency, callback or Budget Engine plugin host. See [Reporting and Assurance](docs/architecture/REPORTING_AND_ASSURANCE.md), [Accounting-to-Budget Engine Boundary](docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md), and the [Accounting Actuals Consumer Contract](docs/integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md).

## Adapter architecture

First-party provider, source-system, and reporting adapters are opt-in modules inside this repository and npm package. They are not separate official adapter repositories or npm packages by default. BaseAdapter is the common extension point; providers supply accounting-specific repositories and may reuse BaseSnapshotRepository through a transactional storage driver. Optional external SDKs remain isolated from mandatory core dependencies and the package-root import. Consumer-owned custom adapters remain supported through documented ports.

## Install

Once published:

    npm install @thezelijah/accounting-engine

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

## Public entrypoints

The package root is `src/index.ts`; the curated public facade is `src/accounting-engine.ts`. Implemented subpaths include `accounting-foundations`, `chart-of-accounts`, `journal-accounting`, `general-ledger`, `trial-balance`, `persistence`, `accounting-periods-and-close`, `financial-accounting`, `financial-reporting`, `notes-and-disclosures`, `audit-support`, `reconciliation`, `report-artifacts`, `framework-support`, `jurisdiction-and-packs`, `accounting-actuals`, `mis-reporting`, `subledger-accounting`, `accounts-receivable`, `accounts-payable`, `cash-and-bank-accounting`, `fixed-asset-accounting`, `inventory-accounting`, `revenue-recognition`, `expense-accounting`, `management-accounting`, `cost-accounting`, and `project-accounting` under `@thezelijah/accounting-engine`, plus the opt-in `@thezelijah/accounting-engine/persistence/sqlite`, `@thezelijah/accounting-engine/persistence/indexeddb`, and `@thezelijah/accounting-engine/persistence/postgresql` provider subpaths. Remaining domain folders are intentionally README-only planned scaffolds.

See [API Reference](API_REFERENCE.md), [Jurisdiction and Accounting Packs](src/core/jurisdiction-and-packs/README.md), and [Installation Guide](INSTALLATION_GUIDE.md).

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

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

General Ledger is a rebuildable projection of committed journal history, not a competing source of truth. The persistence contract is provider-neutral: use the default per-store in-memory adapter for tests and lightweight workflows, or inject a custom IndexedDB, SQLite, Supabase, PostgreSQL, or other provider implementation. Provider packages are not required by the core SDK.

Read the [Architecture](docs/architecture/ARCHITECTURE.md), [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md), [Framework Support Strategy](docs/architecture/FRAMEWORK_SUPPORT.md), [Philippine Accounting Landscape](docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md), and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## Current repository status

Phases 0–6 are implemented and merged. Wave A established the accounting system of record through period close; Wave B added effective-dated financial accounting/reporting and explicit metadata-only PFRS/SME/SE/global IFRS framework selection ([PR #9](https://github.com/jedlsf/accounting-engine/pull/9)). Wave C Milestones 7–9 were merged in [PR #10](https://github.com/jedlsf/accounting-engine/pull/10): shared subledger provenance and exact control-account reconciliation; receivable/payable open items, allocations and aging; cash statement import/matching; fixed-asset and depreciation schedules; inventory valuation snapshots and issues; revenue and expense recognition schedules; and ledger-derived management, cost and project views. These remain bounded accounting-side contracts rather than complete ERP workflows: source systems own operational records, and caller-supplied valuation/recognition/classification inputs remain explicit.

Wave D (Milestones 10–13) is in progress on the feature branch. Shared contract prototypes exist for rational FX conversion/remeasurement, caller-valued lease schedules and recognition, reciprocal intercompany matching, restricted-fund balances, government accounting-effect validation, specialist measurement aggregation, framework/overlay metadata catalogues, tax-assessment journal recording, and report-artifact manifests. This is not yet a complete set of domain modules or a verified public API: financial-instrument treatment, consolidation projection runtime, nonprofit/cooperative rule packs, regulator schedule generation, and several advertised subpath barrels remain unfinished. The focused Wave D test file also needs alignment with the current contract names and types. See [CHECKLIST.md](CHECKLIST.md) for the exact implementation and release gates.

Runtime verification, packed-consumer checks, durable-provider verification, and qualified accounting review remain separate release gates; no framework or regulatory compliance claim is made.

## Install

Once published:

    npm install @thezelijah/accounting-engine

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

## Public entrypoints

The package root is `src/index.ts`; the curated public facade is `src/accounting-engine.ts`. Implemented subpaths include `accounting-foundations`, `chart-of-accounts`, `journal-accounting`, `general-ledger`, `trial-balance`, `persistence`, `accounting-periods-and-close`, `financial-accounting`, `financial-reporting`, `framework-support`, `subledger-accounting`, `accounts-receivable`, `accounts-payable`, `cash-and-bank-accounting`, `fixed-asset-accounting`, `inventory-accounting`, `revenue-recognition`, `expense-accounting`, `management-accounting`, `cost-accounting`, and `project-accounting` under `@thezelijah/accounting-engine`. Remaining domain folders are intentionally README-only planned scaffolds.

See [API Reference](API_REFERENCE.md) and [Installation Guide](INSTALLATION_GUIDE.md).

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

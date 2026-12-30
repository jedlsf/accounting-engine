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

General Ledger is a rebuildable projection of committed journal history, not a competing source of truth. The persistence contract is provider-neutral: use the default per-store in-memory adapter for tests and lightweight workflows, or inject an optional IndexedDB, SQLite, PostgreSQL/Supabase, MongoDB, or other provider adapter. Provider packages are not bundled by the core SDK; interface compatibility alone does not establish durable transaction guarantees.

Read the [Architecture](docs/architecture/ARCHITECTURE.md), [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md), [Framework Support Strategy](docs/architecture/FRAMEWORK_SUPPORT.md), [Philippine Accounting Landscape](docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md), and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## Current repository status

Phases 0–6 and Waves A–C are merged; Wave D specialized-accounting foundations were consolidated in [PR #11](https://github.com/jedlsf/accounting-engine/pull/11). Wave D remains a set of bounded internal prototypes and metadata catalogues, not a complete or release-verified public accounting treatment. Its specialized module remains intentionally unexported pending domain completion, package verification and qualified professional review. Wave C modules are bounded accounting-side contracts rather than complete ERP workflows: source systems own operational records, and caller-supplied valuation/recognition/classification inputs remain explicit.

Wave E includes bounded Notes and Disclosures assembly, an immutable Audit Support evidence-register foundation, and MIS composition of revision-pinned Accounting Actuals with explicitly sourced external KPI/planning series. The MIS module does not calculate or adapt operational data, budgets, commitments, forecasts, or scenarios. Wave F includes effective-dated jurisdiction and exact-version pack metadata contracts, plus a revision-pinned Accounting Actuals reader that rejects incomplete or mismatched journal/ledger history. Framework-pack applicability, complete required-disclosure coverage, unified Reconciliation, downstream consumer-side adapters, durable-provider conformance, and Wave G production evidence remain open. See [CHECKLIST.md](CHECKLIST.md) for exact implementation and release gates.

Runtime verification, packed-consumer checks, durable-provider verification, and qualified accounting review remain separate release gates; no framework or regulatory compliance claim is made.

## Reporting and integration boundaries

The current public reporting surface includes unadjusted/adjusted/post-closing Trial Balance projections and four mapped financial-statement projections: Statement of Financial Position (Balance Sheet), Income Statement (Profit and Loss), Cash Flow Statement and Statement of Changes in Equity. Cash-flow movements must be supplied with explicit classifications and source references. The Notes and Disclosures module assembles caller-supplied structured schedules, external facts, professional judgments and unsupported items with report/source links; it does not determine framework-required disclosures or certify completeness. MIS Reporting composes complete posted actuals with explicitly sourced external series but does not calculate them or adapt source systems. Existing subledger-to-GL reconciliation, bank-candidate matching and statement equations are bounded primitives, not yet a unified reconciliation workflow. Management, cost and project modules provide ledger-derived actual views, not a complete MIS or budget engine.

Audit-ready accounting records and evidence can support an external audit, but Accounting Engine does not issue an independent audit opinion or certify its own reports as audited. Budget management is owned by the separate Budget Engine, which depends on Accounting Engine. Accounting Engine provides posted actuals and accounting context; it has no reverse dependency, callback or Budget Engine plugin host. See [Reporting and Assurance](docs/architecture/REPORTING_AND_ASSURANCE.md) and [Accounting-to-Budget Engine Boundary](docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md).

## Install

Once published:

    npm install @thezelijah/accounting-engine

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

## Public entrypoints

The package root is `src/index.ts`; the curated public facade is `src/accounting-engine.ts`. Implemented subpaths include `accounting-foundations`, `chart-of-accounts`, `journal-accounting`, `general-ledger`, `trial-balance`, `persistence`, `accounting-periods-and-close`, `financial-accounting`, `financial-reporting`, `notes-and-disclosures`, `audit-support`, `framework-support`, `jurisdiction-and-packs`, `accounting-actuals`, `subledger-accounting`, `accounts-receivable`, `accounts-payable`, `cash-and-bank-accounting`, `fixed-asset-accounting`, `inventory-accounting`, `revenue-recognition`, `expense-accounting`, `management-accounting`, `cost-accounting`, and `project-accounting` under `@thezelijah/accounting-engine`. Remaining domain folders are intentionally README-only planned scaffolds.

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

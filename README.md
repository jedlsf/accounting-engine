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

Phases 0–5 are implemented and merged. Phase 1 established Accounting Foundations and Chart of Accounts; Phase 2 added journal lifecycle, exact double-entry validation, reversals, and atomic idempotent posting contracts; Phase 3 added the journal-derived General Ledger, account balances, opening-balance carry-forward, stage-aware Trial Balances, and provider-neutral persistence; Phase 4 added operational period controls and close workflows ([PR #5](https://github.com/jedlsf/accounting-engine/pull/5)); Phase 5 added effective-dated accounting-policy references and chart-versioned comparative four-statement projections ([PR #7](https://github.com/jedlsf/accounting-engine/pull/7)). The proposed Wave B integration adds explicit, versioned Philippine PFRS/SME/SE and global IFRS profile selection and preserves the exact framework profile and accounting-basis version in each comparative report column. Initial profiles are metadata-only; standards interpretation, eligibility decisions, transition calculations, dual-book journal generation, and statutory compliance are not delivered. Package verification and qualified accounting review remain separate gates; see [CHECKLIST.md](CHECKLIST.md).

## Install

Once published:

    npm install @thezelijah/accounting-engine

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

## Public entrypoints

The package root is `src/index.ts`; the curated public facade is `src/accounting-engine.ts`. Implemented subpaths include `accounting-foundations`, `chart-of-accounts`, `journal-accounting`, `general-ledger`, `trial-balance`, `persistence`, `accounting-periods-and-close`, `financial-accounting`, `financial-reporting`, and `framework-support` under `@thezelijah/accounting-engine`. All accounting runtime implementation belongs under `src/core`; domain folders without an implemented roadmap phase remain README-only planned scaffolds.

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

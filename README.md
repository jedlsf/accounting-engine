# Accounting Engine

[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-Vitest-6E9F18)](https://vitest.dev/)

**Accounting Engine** is an independently consumable TypeScript SDK for accounting records, posting controls, ledgers, subledgers, accounting workflows, and financial reporting. It is part of the Majikah Finance Engine ecosystem.

| Property | Value |
|---|---|
| Package | `@thezelijah/accounting-engine` |
| Language / modules | TypeScript / ESM |
| Calculation foundation | [QuantiFi](https://github.com/jedlsf/quanti-fi) |
| Currency representation | [MajikMoney](https://github.com/jedlsf/majik-money) |
| Tests | Vitest; optional native SQLite, PostgreSQL and browser/worker suites |
| License | Apache-2.0 |

## Project status

Waves A–M have been merged into `main`. This means their scoped implementation is present; it does **not** mean every feature has passed final-main verification, received qualified accounting review, or been certified for a production deployment.

The immediate project focus is **Wave N — final verification, documentation reconciliation and release readiness**. Specialist accounting coverage, authoritative framework activation, provider certification and downstream integrations continue as separately scoped workstreams.

- [Roadmap](ROADMAP.md) — milestone and wave status.
- [Completion checklist](CHECKLIST.md) — actionable remaining work and evidence gates.
- [Masterplan](MASTERPLAN.md) — product scope, architecture principles and ownership.
- [Documentation index](docs/README.md) — architecture, integration and domain documentation.
- [Verification and support matrix](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) — runtime/provider test protocol and recorded evidence.

## What the SDK provides

### Accounting system of record

- Entity, ledger book, accounting basis, fiscal calendar, periods, dimensions and chart of accounts.
- Journal lifecycle, double-entry validation, approvals, idempotent posting and reversals.
- Append-only General Ledger projections, Trial Balance, period controls, adjustments and close workflows.

### Subledger and management accounting

- Accounts receivable and payable, allocations, aging and control balances.
- Cash and bank statement import/matching contracts.
- Fixed assets, inventory, revenue recognition and expense/accrual schedules.
- Management, cost and project actuals derived from posted ledger history.

### Financial reporting and assurance support

- Mapped statements of financial position, profit or loss, cash flows and changes in equity.
- Comparative reporting, Notes and Disclosures assembly, Audit Support evidence registers, MIS composition and source-based Reconciliation.
- Immutable reporting snapshots and report-artifact manifests.
- Baseline PDF, XLSX and CSV rendering, with SHA-256 and byte-length verification against bytes read back from a storage provider.

These capabilities preserve source lineage and explicit limitations. They do not create an independent audit opinion or certify that a report is compliant.

### Specialist and framework foundations

- Foreign currency, lease, intercompany, consolidation, fund, government, tax-evidence and specialized-industry measurement domains.
- Versioned jurisdiction and framework metadata, authority-source governance and fail-closed applicability/conformance contracts.
- A versioned JSON-safe Accounting Actuals consumer envelope for downstream systems.

The specialist domains are bounded accounting capabilities, not blanket implementations of every requirement in PFRS, IFRS, IPSAS, COA or sector-specific standards. Philippine source records remain subject to revalidation and qualified review before authoritative applicability claims.

## Architecture and ownership

- **QuantiFi calculates.** Reuse its public mathematical and financial APIs.
- **MajikMoney represents money.** Currency-bearing values use MajikMoney and exact minor units.
- **Accounting Engine owns accounting.** It owns accounting facts, journal/posting invariants, ledgers, accounting controls and accounting reporting projections.
- **Framework packs provide explicit context.** Frameworks, editions, jurisdictions, authorities and effective dates are separately versioned.
- **Applications compose infrastructure.** Authentication, authorization, tenancy, network clients, physical storage, retention enforcement, deployment and user experience belong to consuming applications or adapters.
- **Peer engines remain independent.** Budget Engine consumes Accounting Actuals; Accounting Engine has no Budget Engine dependency or budget calculation workflow. Tax law, tax calculations, returns and filing remain outside this package.

See [Architecture](docs/architecture/ARCHITECTURE.md), [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md), [Architecture Decisions](docs/architecture/DECISIONS.md), [Reporting and Assurance](docs/architecture/REPORTING_AND_ASSURANCE.md), and the [Accounting Engine Client Guide](src/core/engine/README.md).

## Public package entrypoints

| Import | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated root API |
| `@thezelijah/accounting-engine/domains` | Implemented accounting domain contracts |
| `@thezelijah/accounting-engine/utils` | Focused pure developer utilities |
| `@thezelijah/accounting-engine/client` | Framework-neutral `AccountingEngineClient` |
| `@thezelijah/accounting-engine/persistence` | Provider-neutral persistence contracts and store |
| `@thezelijah/accounting-engine/persistence/sqlite` | Optional SQLite provider |
| `@thezelijah/accounting-engine/persistence/indexeddb` | Optional IndexedDB provider |
| `@thezelijah/accounting-engine/persistence/postgresql` | Optional PostgreSQL provider |

Domain implementations live under `src/core/domains/`; the shared kernel, persistence, utilities and application client remain separate layers. First-party providers are opt-in subpaths. PostgreSQL's `pg` dependency is optional and must not be eagerly loaded by the package root or generic persistence entrypoint.

## Install

The package has not yet completed its public npm release. Once published:

```bash
npm install @thezelijah/accounting-engine
```

QuantiFi and MajikMoney are direct package dependencies and are installed automatically.

For installation and examples, see the [Installation Guide](INSTALLATION_GUIDE.md). For API details, see [API Reference](API_REFERENCE.md).

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run check
```

The full local check includes typechecking, Vitest, build and packed-package verification. Real-browser IndexedDB and environment-gated database suites are separate evidence gates; consult the [Verification and Support Matrix](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md).

Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before making changes.

## Scope and assurance notice

Accounting Engine is a software SDK, not an ERP, tax engine, payroll system, banking/payment platform, regulator-filing service or independent audit provider. It does not authenticate external reviewer identities or source-owner assertions by itself. Framework profiles, calculations, reconciliations and rendered reports do not independently establish legal applicability, accounting compliance, audit assurance or regulator acceptance. Applicable source instruments, effective dates, entity eligibility and professional judgments must be validated for the intended entity and reporting period.

## Ecosystem

- [QuantiFi](https://github.com/jedlsf/quanti-fi) — mathematical and financial calculation foundation.
- [MajikMoney](https://github.com/jedlsf/majik-money) — currency and exact-money representation.
- [Majikah Finance Engine ecosystem architecture](https://github.com/jedlsf/quanti-fi/blob/main/docs/architecture/MAJIKAH_FINANCE_ENGINE_ECOSYSTEM.md).

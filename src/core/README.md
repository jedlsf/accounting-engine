# Accounting Engine Core

The core source is organized into five layers. Each layer has one responsibility so accounting rules remain separate from storage and application setup.

| Folder | Responsibility |
|---|---|
| `common/` | Shared identifiers, dates, validation, audit metadata, and immutable-value helpers |
| `domains/` | Accounting records, business rules, calculations, and domain-specific validation |
| `persistence/` | Storage contracts, the Accounting Store, and optional provider adapters |
| `utils/` | Small developer helpers composed from supported public APIs |
| `engine/` | AccountingEngineClient, application workflows, and typed integration boundaries |

## Where to begin

- [Accounting Foundations](domains/accounting-foundations/README.md) — legal entity, book, accounting basis, calendar, period, and context.
- [Chart of Accounts](domains/chart-of-accounts/README.md) — account codes, types, hierarchy, and posting rules.
- [Journal Accounting](domains/journal-accounting/README.md) — journal drafts, validation, approvals, posting, and reversal.
- [General Ledger](domains/general-ledger/README.md) — posted account activity and ledger projections.
- [Trial Balance](domains/trial-balance/README.md) — account balances and debit/credit totals.
- [Periods and Close](domains/accounting-periods-and-close/README.md) — period controls, adjustment approvals, and close checklists.
- [Financial Reporting](domains/financial-reporting/README.md) — mapped financial statement projections.
- [Persistence](persistence/README.md) — store creation, adapter contracts, and provider selection.
- [Accounting Engine Client](engine/README.md) — application-facing client lifecycle and services.

For the complete API entrypoint map, see the [API Reference](../../API_REFERENCE.md). For domain ownership and current product scope, see the [Accounting Domain Map](../../docs/architecture/ACCOUNTING_DOMAIN_MAP.md) and [Project Overview](../../docs/PROJECT_OVERVIEW.md).

## Dependency direction

The shared kernel is the lowest-level layer. Accounting domains use the shared kernel, QuantiFi, and MajikMoney. Persistence implements domain-facing storage contracts. Utilities compose existing public APIs. The application client composes domains and persistence. No domain should depend on the application client or a concrete persistence provider.

## Contribution rules

Currency values use MajikMoney and exact minor units. Reuse QuantiFi for supported calculations. Keep posted journal history immutable, make source and policy inputs explicit, and document public APIs with JSDoc. See [Agent Instructions](../../AGENTS.md) and [Contributing](../../CONTRIBUTING.md).

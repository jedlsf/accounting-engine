# Accounting Core Module Map

This directory contains Accounting Engine's independently reusable accounting domains.

## Implemented runtime domains

| Domain | Scope | Status |
|---|---|---|
| [Shared Kernel](common/README.md) | Stable identifiers, date-only values, audit provenance, errors, boundary validation, immutable snapshots | Implemented |
| [Accounting Foundations](accounting-foundations/README.md) | Entity, accounting basis, fiscal calendar, period, dimensions, ledger book, and resolved context | Phase 1 merged; package verification pending |
| [Chart of Accounts](chart-of-accounts/README.md) | Versioned account hierarchy, account classification, normal balance, posting behavior, and mappings | Phase 1 merged; package verification pending |
| [Journal Accounting](journal-accounting/README.md) | Journal lines, exact double-entry validation, lifecycle, reversal lineage, and atomic posting batches | Phase 2 merged; production adapter verification remains an application responsibility |
| [General Ledger](general-ledger/README.md) | Append-only journal-derived postings, account activity, balances, idempotent projection, and rebuild | Phase 3 implementation in current draft PR |
| [Trial Balance](trial-balance/README.md) | Opening balances, account-level movements, unadjusted/adjusted/post-closing projections, and reconciliation | Phase 3 implementation in current draft PR |
| [Persistence Adapter](persistence/README.md) | Provider-neutral journal/ledger repositories, store factory, and isolated in-memory adapter | Phase 3 implementation in current draft PR |

Phase 1 and Phase 2 are merged. The Phase 3 implementation is grouped in one draft PR; runtime checks and packed-consumer verification remain pending.

## Complete subdomain directory scaffold

The folders below are intentional README-only ownership boundaries. They are not runtime implementations, are not exported, and must remain that way until their roadmap phase is implemented.

| Folder | Domain | Planned scope |
|---|---|---|
| `accounting-periods-and-close` | Accounting Periods and Close | Cutoff, adjustments, close status, evidence, and carry-forward controls |
| `financial-accounting` | Financial Accounting | Accruals, deferrals, estimates, and recognition schedules |
| `financial-reporting` | Financial Reporting | Financial statements, disclosures, comparatives, and lineage |
| `management-accounting` | Management Accounting | Cost/profit centers and internal decision reports |
| `cost-accounting` | Cost Accounting | WIP, finished goods, cost variance, and COGS accounting |
| `accounts-receivable` | Accounts Receivable | Receivable subledger, aging, allocation, and write-offs |
| `accounts-payable` | Accounts Payable | Payable subledger, aging, allocation, and write-offs |
| `fixed-asset-accounting` | Fixed Asset Accounting | Asset register references, depreciation, and disposal postings |
| `inventory-accounting` | Inventory Accounting | Valuation, count adjustments, issues, shrinkage, and COGS |
| `revenue-recognition` | Revenue Recognition | Contract-obligation references and revenue schedules |
| `expense-accounting` | Expense Accounting | Prepayments, accruals, amortization, and allocations |
| `cash-and-bank-accounting` | Cash and Bank Accounting | Cash books, statements, matching, and reconciliation |
| `foreign-currency-accounting` | Foreign Currency Accounting | Remeasurement, exchange differences, and translation |
| `lease-accounting` | Lease Accounting | Right-of-use asset/liability schedules and lease accounting |
| `tax-accounting` | Tax Accounting | Current/deferred tax accounting and reconciliations |
| `intercompany-accounting` | Intercompany Accounting | Related-entity balances, confirmation, and settlement matching |
| `consolidation-accounting` | Consolidation Accounting | Consolidation scope, eliminations, and group views |
| `project-accounting` | Project Accounting | Project ledger, WIP, cost/revenue, and profitability |
| `fund-accounting` | Fund Accounting | Restricted funds, source/use, and fund statements |
| `nonprofit-accounting` | Nonprofit Accounting | Donation/grant accounting and restricted/unrestricted presentation |
| `cooperative-accounting` | Cooperative Accounting | Member capital, patronage/surplus, and cooperative reporting |
| `government-accounting` | Government Accounting | Public-sector funds, obligations, disbursements, and mappings |
| `specialized-industry-accounting` | Specialized Industry Accounting | Bounded financial-services, insurance, agriculture, extractive, and utility extensions |
| `framework-support` | Framework Support | Effective-dated accounting framework profiles and adoption metadata |
| `regulatory-overlays` | Regulatory Overlays | Separate SEC, BSP, IC, COA, CDA, and BIR reporting/recordkeeping overlays |
| `reporting-adapters` | Reporting Adapters | Optional external reporting, filing, and export boundaries |

## Module conventions

Implemented modules use focused types, interfaces, errors, validation, factories, tests, domain READMEs, and curated `index.ts` exports. The `src/core/index.ts` barrel exports implemented domains only.

Planned modules must not contain placeholder classes, speculative methods, or fake types. When a planned module becomes active, read the architecture, domain map, ADRs, roadmap phase, and adjacent domain READMEs before designing its public contract.

All currency-bearing values use MajikMoney. Reuse QuantiFi public formulas and date-only APIs when their semantics match. Peer engines integrate through narrow ports; they are not runtime dependencies of Accounting Engine core.

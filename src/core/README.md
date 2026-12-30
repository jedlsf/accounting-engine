# Accounting Core Module Map

This directory contains Accounting Engine's independently reusable accounting domains.

## Implemented runtime domains

| Domain | Scope | Status |
|---|---|---|
| [Shared Kernel](common/README.md) | Stable identifiers, date-only values, audit provenance, errors, boundary validation, immutable snapshots | Implemented |
| [Accounting Foundations](accounting-foundations/README.md) | Entity, accounting basis, fiscal calendar, period, dimensions, ledger book, and resolved context | Phase 1 merged; package verification pending |
| [Chart of Accounts](chart-of-accounts/README.md) | Versioned account hierarchy, account classification, normal balance, posting behavior, and mappings | Phase 1 merged; package verification pending |
| [Journal Accounting](journal-accounting/README.md) | Journal lines, exact double-entry validation, lifecycle, reversal lineage, and atomic posting batches | Phase 2 merged; production adapter verification remains an application responsibility |
| [General Ledger](general-ledger/README.md) | Append-only journal-derived postings, account activity, balances, idempotent projection, and rebuild | Phase 3 merged; package verification evidence pending |
| [Trial Balance](trial-balance/README.md) | Opening balances, account-level movements, unadjusted/adjusted/post-closing projections, and reconciliation | Phase 3 merged; package verification evidence pending |
| [Accounting Periods and Close](accounting-periods-and-close/README.md) | Versioned operational period controls, cutoff policy, adjustment authorization, late-entry provenance, close checklist/evidence/approvals, recurring occurrence generation, and reopen workflow | Phase 4 merged (PR #5); package verification evidence pending |
| [Financial Accounting](financial-accounting/README.md) | Effective-dated recognition/measurement policy references, immutable approvals, and exact-scope resolution | Phase 5 merged (PR #7); package verification tracked separately |
| [Financial Reporting](financial-reporting/README.md) | Explicit account mappings, four financial statement projections, comparative columns, framework/basis version snapshots, cash-flow movements, notes, lineage, and reconciliations | Phase 5 merged (PR #7); Wave B selection integration implemented in this branch |
| [Framework Support](framework-support/README.md) | Immutable metadata-only PFRS/SME/SE and global IFRS profiles, exact version selection, effective-date posture, and source-backed attestations | Initial Milestone 6 implementation in this branch; verification and professional review pending |
| [Persistence Adapter](persistence/README.md) | Provider-neutral journal, ledger, and period repositories; store factory; atomic period posting gate; isolated in-memory adapter | Phases 3–4 merged; durable-provider guarantees remain consumer responsibilities |

Phases 0–5 are merged. Wave B combines the Phase 5 reporting foundation with the Milestone 6 framework-selection integration proposed in this branch. Financial Reporting now retains an explicit framework profile and accounting-basis version in each report column. The initial framework catalogue is metadata-only; package verification, packed-consumer checks, and professional review remain separate gates in the repository [checklist](../../CHECKLIST.md).

## Planned domain scaffolds

The folders below are intentional README-only ownership boundaries. They are not runtime implementations, are not exported, and must remain that way until their roadmap phase is implemented.

| Folder | Domain | Planned scope |
|---|---|---|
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
| `regulatory-overlays` | Regulatory Overlays | Separate SEC, BSP, IC, COA, CDA, and BIR reporting/recordkeeping overlays |
| `reporting-adapters` | Reporting Adapters | Optional external reporting, filing, and export boundaries |

## Module conventions

Implemented modules use focused types, interfaces, errors, validation, factories, tests, domain READMEs, and curated `index.ts` exports. The `src/core/index.ts` barrel exports implemented domains only.

Planned modules must not contain placeholder classes, speculative methods, or fake types. When a planned module becomes active, read the architecture, domain map, ADRs, roadmap phase, and adjacent domain READMEs before designing its public contract.

All currency-bearing values use MajikMoney. Reuse QuantiFi public formulas and date-only APIs when their semantics match. Peer engines integrate through narrow ports; they are not runtime dependencies of Accounting Engine core.

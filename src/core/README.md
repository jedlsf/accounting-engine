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
| [Shared Subledger Accounting](subledger-accounting/README.md) | Provenance contracts, open-item primitives, and exact subledger-to-General-Ledger control-account reconciliation | Wave C implementation in this branch; runtime verification pending |
| [Accounts Receivable](accounts-receivable/README.md) | Customer open items, receipt allocations, aging, and receivable control balances | Wave C implementation in this branch; runtime verification pending |
| [Accounts Payable](accounts-payable/README.md) | Supplier open items, payment allocations, aging, and payable control balances | Wave C implementation in this branch; runtime verification pending |
| [Cash and Bank Accounting](cash-and-bank-accounting/README.md) | Immutable bank statement imports and explicit matching to cash/bank GL postings | Wave C implementation in this branch; runtime verification pending |
| [Fixed Asset Accounting](fixed-asset-accounting/README.md) | Asset accounting snapshots, depreciation schedules, and journal-linked recognition | Wave C implementation in this branch; runtime verification pending |
| [Inventory Accounting](inventory-accounting/README.md) | Inventory valuation snapshots, issues, and inventory/COGS journal evidence | Wave C implementation in this branch; runtime verification pending |
| [Revenue Recognition](revenue-recognition/README.md) | Explicit recognition schedules and journal-linked recognition events | Wave C implementation in this branch; runtime verification pending |
| [Expense Accounting](expense-accounting/README.md) | Prepaid/accrual schedules and journal-linked expense recognition | Wave C implementation in this branch; runtime verification pending |
| [Management Accounting](management-accounting/README.md) | Ledger-derived center/category views with journal-line source provenance | Wave C implementation in this branch; runtime verification pending |
| [Cost Accounting](cost-accounting/README.md) | Actual posted cost views and exact standard/actual variance | Wave C implementation in this branch; runtime verification pending |
| [Project Accounting](project-accounting/README.md) | Project revenue, costs, WIP, contribution, and source-line provenance | Wave C implementation in this branch; runtime verification pending |
| [Persistence Adapter](persistence/README.md) | Provider-neutral journal, ledger, and period repositories; store factory; atomic period posting gate; isolated in-memory adapter | Phases 3–4 merged; durable-provider guarantees remain consumer responsibilities |

Phases 0–6 are merged, including Wave B framework selection in PR #9. Wave C adds the shared subledger-to-GL reconciliation contract, receivable/payable open items, cash statement matching, asset/inventory/revenue/expense schedules, and provenance-preserving management/cost/project views. These are bounded accounting-side APIs, not complete operational systems; caller-supplied policy and source records remain explicit. Full typecheck/test/build, packed-consumer verification, provider guarantees, and professional review remain separate gates in the repository [checklist](../../CHECKLIST.md).

## Wave D implementation domains

| Domain | Scope | Status |
|---|---|---|
| [Specialized Accounting](specialized-accounting/README.md) | Versioned authority/source-backed policies and effective-date selection. | Wave D branch foundation; verification and professional review pending |
| [Foreign Currency Accounting](foreign-currency-accounting/README.md) | Rational FX conversion and caller-classified remeasurement. | Wave D branch foundation; verification and professional review pending |
| [Lease Accounting](lease-accounting/README.md) | Caller-valued lease schedules with posted recognition evidence. | Wave D branch foundation; verification and professional review pending |
| [Financial Instrument Accounting](financial-instrument-accounting/README.md) | Explicit instrument classification and external valuation/ECL inputs. | Wave D branch foundation; verification and professional review pending |
| [Tax Accounting](tax-accounting/README.md) | External tax result capture and journal evidence. | Wave D branch foundation; verification and professional review pending |
| [Intercompany Accounting](intercompany-accounting/README.md) | Reciprocal source balances and exact matching. | Wave D branch foundation; verification and professional review pending |
| [Consolidation Accounting](consolidation-accounting/README.md) | Explicit group scope, method-adjusted components and journal-backed eliminations. | Wave D branch foundation; verification and professional review pending |
| [Fund Accounting](fund-accounting/README.md) | Fund restriction definitions and posted movement balances. | Wave D branch foundation; verification and professional review pending |
| [Nonprofit Accounting](nonprofit-accounting/README.md) | Donor/grant activity by restriction/function. | Wave D branch foundation; verification and professional review pending |
| [Cooperative Accounting](cooperative-accounting/README.md) | Member share-capital and patronage events. | Wave D branch foundation; verification and professional review pending |
| [Government Accounting](government-accounting/README.md) | Appropriation, allotment, obligation and disbursement controls. | Wave D branch foundation; verification and professional review pending |
| [Specialized Industry Accounting](specialized-industry-accounting/README.md) | Caller-valued sector measurements with provenance. | Wave D branch foundation; verification and professional review pending |
| [Specialized Framework Support](specialized-framework-support/README.md) | Metadata-only local/global specialized framework sources. | Wave D branch foundation; verification and professional review pending |
| [Regulatory Overlays](regulatory-overlays/README.md) | Metadata-only regulator and recordkeeping requirements. | Wave D branch foundation; verification and professional review pending |
| [Reporting Adapters](reporting-adapters/README.md) | Report artifact manifests with policy/source evidence. | Wave D branch foundation; verification and professional review pending |

Waves A–C (Milestones 0–9) are merged, including Wave B PR #9 and Wave C PR #10. Wave D foundations are implemented in this branch; verification, source review and qualified professional review remain open in [CHECKLIST.md](../../CHECKLIST.md).

## Planned domain scaffolds

The remaining folders below are intentional README-only ownership boundaries. They are not runtime implementations, are not exported, and must remain that way until their roadmap phase is implemented.

| Folder | Domain | Planned scope |
|---|---|---|

## Module conventions

Implemented modules use focused types, interfaces, errors, validation, factories, tests, domain READMEs, and curated `index.ts` exports. The `src/core/index.ts` barrel exports implemented domains only.

Planned modules must not contain placeholder classes, speculative methods, or fake types. When a planned module becomes active, read the architecture, domain map, ADRs, roadmap phase, and adjacent domain READMEs before designing its public contract.

All currency-bearing values use MajikMoney. Reuse QuantiFi public formulas and date-only APIs when their semantics match. Peer engines integrate through narrow ports; they are not runtime dependencies of Accounting Engine core.

# Accounting Core Module Map

This directory contains Accounting Engine's independently reusable accounting domains.

**Current architecture:** Accounting domain folders are grouped under `domains/`. The shared kernel and persistence remain separate; `engine/` and `utils/` provide the application client and focused developer utilities. Package imports use the consolidated `/domains`, `/client`, and `/utils` entrypoints.

## Implemented runtime domains

| Domain | Scope | Status |
|---|---|---|
| [Shared Kernel](common/README.md) | Stable identifiers, date-only values, audit provenance, errors, boundary validation, immutable snapshots | Implemented |
| [Accounting Foundations](domains/accounting-foundations/README.md) | Entity, accounting basis, fiscal calendar, period, dimensions, ledger book, and resolved context | Wave A implementation merged |
| [Chart of Accounts](domains/chart-of-accounts/README.md) | Versioned account hierarchy, account classification, normal balance, posting behavior, and mappings | Implemented; final-main package verification is tracked in CHECKLIST.md |
| [Journal Accounting](domains/journal-accounting/README.md) | Journal lines, exact double-entry validation, lifecycle, reversal lineage, and atomic posting batches | Phase 2 merged; production adapter verification remains an application responsibility |
| [General Ledger](domains/general-ledger/README.md) | Append-only journal-derived postings, account activity, balances, idempotent projection, and rebuild | Wave A implementation merged; durable-provider conformance remains open |
| [Trial Balance](domains/trial-balance/README.md) | Opening balances, account-level movements, unadjusted/adjusted/post-closing projections, and reconciliation | Implemented; final-main package verification is tracked in CHECKLIST.md |
| [Accounting Periods and Close](domains/accounting-periods-and-close/README.md) | Versioned operational period controls, cutoff policy, adjustment authorization, late-entry provenance, close checklist/evidence/approvals, recurring occurrence generation, and reopen workflow | Wave A implementation merged; durable-provider conformance remains open |
| [Financial Accounting](domains/financial-accounting/README.md) | Effective-dated recognition/measurement policy references, immutable approvals, and exact-scope resolution | Phase 5 merged (PR #7); package verification tracked separately |
| [Financial Reporting](domains/financial-reporting/README.md) | Explicit account mappings, four financial statement projections, comparative columns, framework/basis version snapshots, cash-flow movements, note metadata, lineage, and statement equations | Phase 5 merged (PR #7) |
| [Notes and Disclosures](domains/notes-and-disclosures/README.md) | Structured, source-linked note sections plus explicit assessment against exact caller-maintained requirement sets | Assembly and bounded completeness assessment implemented; the authority catalogue is caller-maintained, not authenticated or certified |
| [Audit Support](domains/audit-support/README.md) | Immutable scoped evidence registers for requests, schedules, workpapers, findings, proposed adjustments, management responses, and external opinion references | Evidence organization implemented; authenticity and assurance are not assessed |
| [MIS Reporting](domains/mis-reporting/README.md) | Source-linked composition of complete Accounting Actuals with external KPI and planning series | Composition foundation implemented; operational source calculations remain caller-owned |
| [Framework Support](domains/framework-support/README.md) | Immutable metadata-only PFRS/SME/SE and global IFRS profiles, exact version selection, effective-date posture, and source-backed attestations | Implemented metadata/profile and source-governance foundations; source revalidation, authoritative rules and professional review remain pending |
| [Jurisdiction and Accounting Packs](domains/jurisdiction-and-packs/README.md) | Effective-dated jurisdiction versions, exact pack manifests, authority-source records, fail-closed applicability, conformance fixtures, and Philippine metadata-only overlay catalogue | Wave F SDK foundations implemented; all bundled Philippine sources require revalidation and no executable Philippine rule set is professionally approved |
| [Accounting Actuals](domains/accounting-actuals/README.md) | Revision-pinned complete posted actuals snapshots reconciled to authoritative journal history | Wave F read contract and downstream consumer contract documented; actual consumer implementation remains downstream-owned and durable-provider conformance remains open |
| [Shared Subledger Accounting](domains/subledger-accounting/README.md) | Provenance contracts, open-item primitives, and exact subledger-to-General-Ledger control-account reconciliation | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Foreign Currency Accounting](domains/foreign-currency-accounting/README.md) | Quote and position evidence, initial recognition, FX remeasurement/settlement roll-forwards, foreign-operation translation, CTA worksheet residuals, and posted journal lineage | Wave K lifecycle implementation merged in PR #42; final-main execution and qualified review pending |
| [Lease Accounting](domains/lease-accounting/README.md) | Commencement recognition, effective-interest and ROU depreciation schedules, modifications/reassessments, impairment, termination and maturity disclosure snapshots | Wave K lifecycle implementation merged in PR #42; final-main execution and qualified review pending |
| [Intercompany Accounting](domains/intercompany-accounting/README.md) | Entity-scoped balances, confirmations, settlements, reciprocal matching and batch reconciliation runs | Wave K lifecycle implementation merged in PR #42; final-main execution and qualified review pending |
| [Consolidation Accounting](domains/consolidation-accounting/README.md) | Nested ownership hierarchy, effective group interest, NCI, elimination proposals/reversals, and consolidated statement projections | Wave K lifecycle implementation merged in PR #42; final-main execution and qualified review pending |
| [Accounts Receivable](domains/accounts-receivable/README.md) | Customer open items, receipt allocations, aging, and receivable control balances | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Accounts Payable](domains/accounts-payable/README.md) | Supplier open items, payment allocations, aging, and payable control balances | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Cash and Bank Accounting](domains/cash-and-bank-accounting/README.md) | Immutable bank statement imports and explicit matching to cash/bank GL postings | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Fixed Asset Accounting](domains/fixed-asset-accounting/README.md) | Asset accounting snapshots, depreciation schedules, and journal-linked recognition | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Inventory Accounting](domains/inventory-accounting/README.md) | Inventory valuation snapshots, issues, and inventory/COGS journal evidence | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Revenue Recognition](domains/revenue-recognition/README.md) | Explicit recognition schedules and journal-linked recognition events | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Expense Accounting](domains/expense-accounting/README.md) | Prepaid/accrual schedules and journal-linked expense recognition | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Management Accounting](domains/management-accounting/README.md) | Ledger-derived center/category views with journal-line source provenance | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Cost Accounting](domains/cost-accounting/README.md) | Actual posted cost views and exact standard/actual variance | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Project Accounting](domains/project-accounting/README.md) | Project revenue, costs, WIP, contribution, and source-line provenance | Implemented; final-main verification and domain review are tracked in CHECKLIST.md |
| [Reconciliation](domains/reconciliation/README.md) | Verified-actuals-to-source comparisons, exact account variances, explicit line matching, exception preservation, and first-party normalizers | Wave E reconciliation foundation implemented; source-specific integrations and real-provider conformance remain open |
| [Report Artifacts](domains/report-artifacts/README.md) | Immutable report manifests with renderer/version, digest, external storage reference, and exact source snapshots | Wave E manifests plus Wave M baseline renderers and byte-readback delivery contracts implemented; concrete storage providers and conformance evidence remain external |
| [Persistence Adapter](persistence/README.md) | Provider-neutral journal, ledger, period, Wave E reporting, and optional Wave F jurisdiction/pack evidence repositories | Wave E/F snapshots are implemented in the first-party providers; real-provider conformance and deployment recovery remain open |

Phases 0–6 are merged, including Wave B framework selection in PR #9. Wave C Milestones 7–9 are merged in PR #10 and add shared subledger-to-GL reconciliation, receivable/payable open items, cash statement matching, asset/inventory/revenue/expense schedules, and provenance-preserving management/cost/project views. These are bounded accounting-side APIs, not complete operational systems; caller-supplied policy and source records remain explicit.

Wave D Milestones 10–13 began with bounded public specialist domains in PRs #31–#38. Wave I consolidated the source and public entrypoints in PR #40. Wave K (merged PR #42) extends four of those domains with source-backed lifecycle APIs: FX recognition/settlement/translation, lease subsequent measurement and disclosures, intercompany batch reconciliation, and nested consolidation/NCI/elimination/statement workflows. The implementation is merged; final-main typecheck, tests, build, packed-consumer verification and qualified accounting review remain separate acceptance gates. No module independently selects accounting policy, obtains external source data, authorizes/posts journals, or certifies standards compliance. See the [roadmap](../../ROADMAP.md) and [completion checklist](../../CHECKLIST.md) for the current status and remaining acceptance gates.

## Wave E status and remaining boundaries

Wave E now has runtime foundations for structured Notes and Disclosures, caller-maintained disclosure coverage assessment, immutable Audit Support evidence registers, revision-pinned Accounting Actuals, MIS composition, unified Reconciliation, and immutable report-artifact manifests. The Reconciliation normalizers cover existing Bank/Cash, AR/AP, Subledger, Inventory, Fixed Asset, and Trial Balance snapshots. Statement-line reconciliation compares account-backed lines against an exact Trial Balance and mapping-set version.

The remaining boundaries are explicit: authoritative framework/industry requirement catalogues must be researched and maintained by their owners; external source authenticity is not authenticated; Payroll, Tax Engine, intercompany, regulator and bank-provider integrations remain opt-in integration work; Wave M provides baseline rendering and delivery contracts but concrete storage providers own physical bytes and enforcement; in-memory reporting snapshots are not durable; and audit assurance remains not assessed. First-party adapters belong inside this package as opt-in subpaths. Budget Engine remains a downstream consumer and its bridge belongs in Budget Engine or application composition, not here. See [REPORTING_AND_ASSURANCE.md](../../docs/architecture/REPORTING_AND_ASSURANCE.md) and [ACCOUNTING_TO_BUDGET_ENGINE.md](../../docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md).

## Planned domain scaffolds

The remaining folders below are intentional README-only ownership boundaries. They are not runtime implementations or exported. The FX, Lease, Intercompany and Consolidation lifecycle extensions merged in PR #42. Their final-main test execution and qualified review remain open. Other README-only folders below remain planned and are not runtime implementations or exported.

| Folder | Domain | Planned scope |
|---|---|---|
| `tax-accounting` | Tax Accounting | Evidence recording for externally assessed tax results and balanced posted journals only |
| `fund-accounting` | Fund Accounting | Restricted funds, source/use, and fund statements |
| `nonprofit-accounting` | Nonprofit Accounting | Donation/grant accounting and restricted/unrestricted presentation |
| `cooperative-accounting` | Cooperative Accounting | Member capital, patronage/surplus, and cooperative reporting |
| `government-accounting` | Government Accounting | Public-sector funds, obligations, disbursements, and mappings |
| `specialized-industry-accounting` | Specialized Industry Accounting | Caller-valued, source-linked industry measurement snapshots and exact aggregation only; no sector-specific treatment |
| `regulatory-overlays` | Regulatory Overlays | Separate SEC, BSP, IC, COA, CDA, and BIR reporting/recordkeeping overlays |
| `reporting-adapters` | Reporting Adapters | Optional external reporting, filing, and export boundaries |

## Module conventions

Implemented modules use focused types, interfaces, errors, validation, factories, tests, domain READMEs, and curated `index.ts` exports. The `src/core/index.ts` barrel exports implemented domains only.

Planned modules must not contain placeholder classes, speculative methods, or fake types. When a planned module becomes active, read the architecture, domain map, ADRs, roadmap phase, and adjacent domain READMEs before designing its public contract.

All currency-bearing values use MajikMoney. Reuse QuantiFi public formulas and date-only APIs when their semantics match. Peer engines integrate through narrow ports; they are not runtime dependencies of Accounting Engine core.

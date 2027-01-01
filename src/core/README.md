# Accounting Core Module Map

This directory contains Accounting Engine's independently reusable accounting domains.

**Wave I architecture note:** This README documents the current `main` source tree and implemented domain status. The accepted target moves these domain folders under `src/core/domains/` while keeping `common/` and `persistence/` separate. Do not treat `./domains`, `./utils`, or `./client` as available package imports until the Wave I implementation PR merges. See the [design](../../docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md) and [plans](../../docs/README.md#sdk-architecture-simplification-wave-i).

## Implemented runtime domains

| Domain | Scope | Status |
|---|---|---|
| [Shared Kernel](common/README.md) | Stable identifiers, date-only values, audit provenance, errors, boundary validation, immutable snapshots | Implemented |
| [Accounting Foundations](accounting-foundations/README.md) | Entity, accounting basis, fiscal calendar, period, dimensions, ledger book, and resolved context | Wave A implementation merged |
| [Chart of Accounts](chart-of-accounts/README.md) | Versioned account hierarchy, account classification, normal balance, posting behavior, and mappings | Phase 1 merged; package verification pending |
| [Journal Accounting](journal-accounting/README.md) | Journal lines, exact double-entry validation, lifecycle, reversal lineage, and atomic posting batches | Phase 2 merged; production adapter verification remains an application responsibility |
| [General Ledger](general-ledger/README.md) | Append-only journal-derived postings, account activity, balances, idempotent projection, and rebuild | Wave A implementation merged; durable-provider conformance remains open |
| [Trial Balance](trial-balance/README.md) | Opening balances, account-level movements, unadjusted/adjusted/post-closing projections, and reconciliation | Phase 3 merged; package verification evidence pending |
| [Accounting Periods and Close](accounting-periods-and-close/README.md) | Versioned operational period controls, cutoff policy, adjustment authorization, late-entry provenance, close checklist/evidence/approvals, recurring occurrence generation, and reopen workflow | Wave A implementation merged; durable-provider conformance remains open |
| [Financial Accounting](financial-accounting/README.md) | Effective-dated recognition/measurement policy references, immutable approvals, and exact-scope resolution | Phase 5 merged (PR #7); package verification tracked separately |
| [Financial Reporting](financial-reporting/README.md) | Explicit account mappings, four financial statement projections, comparative columns, framework/basis version snapshots, cash-flow movements, note metadata, lineage, and statement equations | Phase 5 merged (PR #7) |
| [Notes and Disclosures](notes-and-disclosures/README.md) | Structured, source-linked note sections plus explicit assessment against exact caller-maintained requirement sets | Assembly and bounded completeness assessment implemented; the authority catalogue is caller-maintained, not authenticated or certified |
| [Audit Support](audit-support/README.md) | Immutable scoped evidence registers for requests, schedules, workpapers, findings, proposed adjustments, management responses, and external opinion references | Evidence organization implemented; authenticity and assurance are not assessed |
| [MIS Reporting](mis-reporting/README.md) | Source-linked composition of complete Accounting Actuals with external KPI and planning series | Composition foundation implemented; operational source calculations remain caller-owned |
| [Framework Support](framework-support/README.md) | Immutable metadata-only PFRS/SME/SE and global IFRS profiles, exact version selection, effective-date posture, and source-backed attestations | Initial Milestone 6 implementation in this branch; verification and professional review pending |
| [Jurisdiction and Accounting Packs](jurisdiction-and-packs/README.md) | Effective-dated jurisdiction versions, exact pack manifests, authority-source records, fail-closed applicability, conformance fixtures, and Philippine metadata-only overlay catalogue | Wave F SDK foundations implemented; all bundled Philippine sources require revalidation and no executable Philippine rule set is professionally approved |
| [Accounting Actuals](accounting-actuals/README.md) | Revision-pinned complete posted actuals snapshots reconciled to authoritative journal history | Wave F read contract and downstream consumer contract documented; actual consumer implementation remains downstream-owned and durable-provider conformance remains open |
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
| [Reconciliation](reconciliation/README.md) | Verified-actuals-to-source comparisons, exact account variances, explicit line matching, exception preservation, and first-party normalizers | Wave E unified reconciliation foundation implemented; non-core system integrations and durable persistence remain open |
| [Report Artifacts](report-artifacts/README.md) | Immutable report manifests with renderer/version, digest, external storage reference, and exact source snapshots | Wave E manifest foundation implemented; rendering, upload, and durable artifact storage remain external |
| [Persistence Adapter](persistence/README.md) | Provider-neutral journal, ledger, period, Wave E reporting, and optional Wave F jurisdiction/pack evidence repositories | Wave E/F in-memory snapshot repositories implemented; durable-provider conformance remains open |

Phases 0–6 are merged, including Wave B framework selection in PR #9. Wave C Milestones 7–9 are merged in PR #10 and add shared subledger-to-GL reconciliation, receivable/payable open items, cash statement matching, asset/inventory/revenue/expense schedules, and provenance-preserving management/cost/project views. These are bounded accounting-side APIs, not complete operational systems; caller-supplied policy and source records remain explicit.

Wave D Milestones 10–13 were merged in PR #11. `specialized-accounting/foundations.ts` contains bounded prototypes for selected FX, lease, intercompany, fund, external tax-assessment posting, government-effect evidence, generic industry measurement aggregation, metadata catalogues and a limited consolidation projection. Its internal barrel reuses the approved/effective-dated Financial Accounting policy resolver and specialized validation error. The barrel is deliberately not re-exported from `src/core/index.ts` and no package subpath is published. These are not stable public accounting treatments or consumer-importable APIs. PR #11 did not record final typecheck/test/build or packed-consumer verification; professional review remains open. See the [Wave D checklist](../../CHECKLIST.md).

Other Wave D domain folders remain planned README-only scopes unless explicitly identified as prototypes above. Full typecheck/test/build, packed-consumer verification, provider guarantees and professional review remain separate gates.

## Wave E status and remaining boundaries

Wave E now has runtime foundations for structured Notes and Disclosures, caller-maintained disclosure coverage assessment, immutable Audit Support evidence registers, revision-pinned Accounting Actuals, MIS composition, unified Reconciliation, and immutable report-artifact manifests. The Reconciliation normalizers cover existing Bank/Cash, AR/AP, Subledger, Inventory, Fixed Asset, and Trial Balance snapshots. Statement-line reconciliation compares account-backed lines against an exact Trial Balance and mapping-set version.

The remaining boundaries are explicit: authoritative framework/industry requirement catalogues must be researched and maintained by their owners; external source authenticity is not authenticated; Payroll, Tax Engine, intercompany, regulator and bank-provider integrations remain opt-in integration work; report rendering/file storage is external; in-memory reporting snapshots are not durable; and audit assurance remains not assessed. First-party adapters belong inside this package as opt-in subpaths. Budget Engine remains a downstream consumer and its bridge belongs in Budget Engine or application composition, not here. See [REPORTING_AND_ASSURANCE.md](../../docs/architecture/REPORTING_AND_ASSURANCE.md) and [ACCOUNTING_TO_BUDGET_ENGINE.md](../../docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md).

## Planned domain scaffolds

The remaining folders below are intentional README-only ownership boundaries. They are not runtime implementations, are not exported, and must remain that way until their roadmap phase is implemented.

| Folder | Domain | Planned scope |
|---|---|---|
| `foreign-currency-accounting` | Foreign Currency Accounting | Remeasurement, exchange differences, and translation |
| `lease-accounting` | Lease Accounting | Right-of-use asset/liability schedules and lease accounting |
| `tax-accounting` | Tax Accounting | Evidence recording for externally assessed tax results and balanced posted journals only |
| `intercompany-accounting` | Intercompany Accounting | Related-entity balances, confirmation, and settlement matching |
| `consolidation-accounting` | Consolidation Accounting | Consolidation scope, eliminations, and group views |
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

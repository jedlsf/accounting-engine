# Accounting Engine Roadmap

> **Status:** Phases 0–6 are implemented and merged (Wave B in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9)). Wave C Milestones 7–9 are implemented in the current consolidated branch; runtime verification and professional review remain release gates in [CHECKLIST.md](CHECKLIST.md).  
> **Detailed source of truth:** [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md)

This roadmap summarizes the intended evolution of `@thezelijah/accounting-engine`. It is a milestone view, not a dated delivery commitment. Sequence may be adjusted when dependencies, framework changes, or validated customer needs justify it.

## Milestone overview

| Milestone | Focus | Main outcome | Status |
| --- | --- | --- | --- |
| 0. Repository foundation | Package identity, strict TypeScript, Vitest, public facades, architecture and framework documentation | Independently buildable SDK foundation | Merged |
| 1. Accounting foundations | Entity/book context, accounting basis, periods, fiscal calendars, chart of accounts | Configurable accounting context and account structure | Merged; package verification pending |
| 2. Journals and posting | Journal lifecycle, validation, approvals, double-entry controls, idempotent posting | Controlled and auditable posting workflow | Merged; provider transaction verification pending |
| 3. General ledger and trial balance | Append-only ledger, account activity, opening balances, trial balance, provider-neutral persistence | Reconciled accounting facts, balance reporting, swappable persistence adapter | Merged (PR #4); package verification evidence pending |
| 4. Period close | Period-control lifecycle, posting cutoffs, authorized adjustments and late entries, recurring schedules, close checklist/evidence/approvals, reopen | Repeatable and traceable period close with adapter-enforced posting gates | Merged (PR #5); package verification evidence pending |
| 5. Financial accounting and reporting | Effective-dated policy references, explicit statement mappings, four statement projections, comparatives, notes, and reconciliation | Merged (PR #7); package verification and domain review tracked separately |
| 6. Initial framework profiles | Full PFRS, PFRS for SMEs, PFRS for SEs, and global IFRS metadata profiles; explicit effective-date selection and report snapshots | Versioned local and global reporting bases with reproducible historical period selections | Merged (PR #9); metadata-only scope |
| 7. Receivables, payables, cash | Shared provenance/reconciliation, receivable/payable open items, aging/allocations, bank statement import and exact match contracts | Accounting-side receivable/payable and cash-control records | Wave C branch; verification pending |
| 8. Asset, inventory, revenue, expense accounting | Asset/depreciation, inventory valuation/issue, revenue recognition, and expense schedules with explicit policies and journal links | Journal-linked accounting schedules with source lineage | Wave C branch; verification pending |
| 9. Management and project accounting | Ledger-derived management, cost, and project views with explicit account/dimension mapping and source-line provenance | Reproducible internal actuals and project contribution views | Wave C branch; verification pending |
| 10. Advanced accounting | Foreign currency, leases, financial instruments, tax accounting | Specialized financial accounting workflows |
| 11. Intercompany and consolidation | Group structure, intercompany balances, eliminations, consolidation reports | Multi-entity and group accounting |
| 12. Philippine specialized packs | CDA cooperative framework, IPSAS/PAG/COA, BSP, Insurance Commission, BIR records adapters | Philippine sector and regulator-specific reporting extensions |
| 13. Further specialist and global packs | Nonprofit, fund, government, insurance, agriculture, US GAAP, additional local frameworks | Extensible specialized and international coverage |
| 14. Production hardening and ecosystem composition | Consumer-install verification, adapters, security, observability, deployment guidance | Production-ready independent engine that can be composed into the Majikah suite |

## Delivery waves

### Wave A — Accounting system of record

Milestones 0–4 establish the reliable accounting foundation: account structure, journals, immutable postings, ledger balances, trial balances, and period close.

**Exit condition:** journals, ledger, trial balance, and close workflows reconcile, preserve history, and are idempotent under their documented contracts.

### Wave B — Financial reporting foundation

Milestones 5–6 establish financial statement projections and explicit framework selection, beginning with Philippine profiles and retaining global framework compatibility. Wave B was merged in PR #9; the initial framework profiles remain metadata-only.

**Exit condition:** reporting output identifies its reporting basis and version, effective dates are tested, and historical reports remain reproducible.

### Wave C — Subledgers and managerial accounting

Milestones 7–9 extend the ledger into receivables, payables, cash, asset, inventory, revenue, expense, management, cost, and project accounting. The current consolidated Wave C branch adds shared source provenance and exact control-account comparison, AR/AP open-item workflows, statement-line matching, caller-valued asset/inventory/recognition schedules, and ledger-derived management/cost/project projections.

**Exit condition:** accounting subledgers reconcile to general-ledger control accounts and management views preserve source provenance. Wave C code and focused tests are included in the current branch; the exit condition is not declared release-verified until `npm run check`, packed-consumer tests, and control-account integration evidence are recorded.

### Wave D — Specialized accounting and group reporting

Milestones 10–13 introduce advanced, sector-specific, public-sector, cooperative, and additional global framework capabilities.

**Exit condition:** each specialized domain has a bounded scope, explicit authority/source, effective-dated policy, tests, documentation, and professional review where the output claims framework or regulatory coverage.

### Wave E — Production and ecosystem integration

Milestone 14 hardens the package for standalone consumers and optional integration with peer engines and the Majikah Finance Suite.

**Exit condition:** stable public contracts, package verification, security controls, adapters, and end-to-end evidence are available without making infrastructure a mandatory core dependency.

## Framework priorities

Philippine framework and regulatory work is prioritized as a first-class track, but it must remain modular:

- PFRS Accounting Standards, PFRS for SMEs, and PFRS for SEs are separate financial reporting profiles.
- The amended CDA cooperative framework and IPSAS with Philippine Application Guidance are distinct specialist framework profiles.
- BSP, SEC, Insurance Commission, COA, and BIR requirements are modeled as their appropriate reporting, prudential, filing, or recordkeeping overlays.
- IFRS/IAS adoption metadata and future US GAAP support remain independent global framework tracks.

All framework versions and overlays require authoritative source checks before implementation and release. This roadmap does not certify compliance or establish entity eligibility.

## Cross-engine dependencies

Accounting Engine uses QuantiFi and MajikMoney directly. Tax computation, enterprise cost models, payroll, budgets, forecasts, and cash/runway remain independently owned by their respective engines. Accounting consumes validated instructions or exposes actual ledger facts through documented ports.

## How to use this roadmap

- Use [MASTERPLAN.md](MASTERPLAN.md) for intended product scope, principles, and long-term ownership.
- Use [CHECKLIST.md](CHECKLIST.md) for domain PR, framework pack, testing, documentation, and release acceptance.
- Use [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md) for detailed deliverables and phase exit criteria.
- Use [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md) for architecture decisions and their rationale.

Milestone implementation status records delivery of the scoped code, tests, documentation, and exports. Package/release readiness is a separate decision: retain outstanding runtime, packed-consumer, provider, and professional-review gates in `CHECKLIST.md` until evidence exists.

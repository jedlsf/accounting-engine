# Accounting Engine Roadmap

> **Status:** Waves A–C and Wave D Milestones 10–13 have been merged through [PR #11](https://github.com/jedlsf/accounting-engine/pull/11). Wave D remains implementation-incomplete and not release-verified: its specialized prototypes are internal/unexported, and domain behavior, full regression verification, packed-consumer tests and professional review remain open. Wave E now includes bounded Notes and Disclosures, Audit Support evidence and MIS composition foundations; initial Wave F jurisdiction/pack and Accounting Actuals runtime foundations are also implemented. Unified reconciliation, framework-aware disclosure coverage, external MIS adapters/calculations, Wave G and remaining Wave F integrations/release evidence remain open. See [CHECKLIST.md](CHECKLIST.md).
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
| 7. Receivables, payables, cash | Shared provenance/reconciliation, receivable/payable open items, aging/allocations, bank statement import and exact match contracts | Accounting-side receivable/payable and cash-control records | Merged in PR #10; release verification/review gates remain |
| 8. Asset, inventory, revenue, expense accounting | Asset/depreciation, inventory valuation/issue, revenue recognition, and expense schedules with explicit policies and journal links | Journal-linked accounting schedules with source lineage | Merged in PR #10; release verification/review gates remain |
| 9. Management and project accounting | Ledger-derived management, cost, and project views with explicit account/dimension mapping and source-line provenance | Reproducible internal actuals and project contribution views | Merged in PR #10; release verification/review gates remain |
| 10. Advanced accounting | Foreign currency, leases, financial instruments, current/deferred tax accounting | Versioned specialized schedules and accounting effects | In progress: FX and lease prototypes; tax posting recorder; financial-instrument runtime pending |
| 11. Intercompany and consolidation | Reciprocal balances, confirmations, group scope, eliminations, translation adjustments, consolidated statements and NCI metadata | Reproducible multi-entity group reporting without mutating subsidiary books | Partial: reciprocal balance matching prototype; consolidation runtime pending |
| 12. Philippine frameworks and regulatory overlays | CDA, IPSAS/PAG/COA, SEC, BSP FRP/MoA, Insurance Commission, BIR books/records | Separately versioned framework metadata and regulator/recordkeeping adapters | Partial: framework/overlay metadata and government-effect prototype; source expansion and schedules pending |
| 13. Further specialist and global packs | Fund/nonprofit, industry-specific, public-sector/cooperative extensions, US GAAP and other local frameworks | Independently versioned specialist and jurisdiction coverage | Partial: fund and sector-measurement primitives plus metadata; nonprofit/cooperative/industry rules pending |
| 14. Reporting, audit and reconciliation completeness | Notes/disclosures, audit-support evidence, consolidated reporting, complete reconciliation workflows, MIS composition and reusable report artifacts | Reproducible financial, management and audit-support outputs with clear assurance boundaries | In progress |
| 15. Jurisdiction and framework-pack architecture | Hierarchical jurisdiction registry, effective-dated applicability, independently versioned framework/local-adoption/industry/overlay packs, and downstream accounting-actuals contracts | Extensible jurisdiction coverage and stable data consumption by downstream engines, including Budget Engine | Partial: registry, pack-manifest selection, and complete actuals read contract implemented; consumer adapters and persistence expansion remain |
| 16. Production hardening and ecosystem composition | Full persistence coverage, adapter conformance, packed-consumer verification, security, observability, migrations and deployment guidance | Production-ready independent engine that can be composed into the Majikah suite without mandatory infrastructure | Planned |

## Delivery waves

### Wave A — Accounting system of record

Milestones 0–4 establish the reliable accounting foundation: account structure, journals, immutable postings, ledger balances, trial balances, and period close.

**Exit condition:** journals, ledger, trial balance, and close workflows reconcile, preserve history, and are idempotent under their documented contracts.

### Wave B — Financial reporting foundation

Milestones 5–6 establish financial statement projections and explicit framework selection, beginning with Philippine profiles and retaining global framework compatibility. Wave B was merged in PR #9; the initial framework profiles remain metadata-only.

**Exit condition:** reporting output identifies its reporting basis and version, effective dates are tested, and historical reports remain reproducible.

### Wave C — Subledgers and managerial accounting

Milestones 7–9 extend the ledger into receivables, payables, cash, asset, inventory, revenue, expense, management, cost, and project accounting. The consolidated implementation was merged in [PR #10](https://github.com/jedlsf/accounting-engine/pull/10). It adds shared source provenance and exact control-account comparison, AR/AP open-item workflows, statement-line matching, caller-valued asset/inventory/recognition schedules, and ledger-derived management/cost/project projections.

**Exit condition:** accounting subledgers reconcile to general-ledger control accounts and management views preserve source provenance. Code and focused tests are merged; the exit condition is not declared release-verified until `npm run check`, packed-consumer tests, control-account integration evidence, and accounting-domain review are recorded.

### Wave D — Specialized accounting and group reporting

Wave D is a four-milestone delivery, not one general compliance switch:

- **Milestone 10 — Advanced accounting:** FX quote/conversion and remeasurement prototypes; caller-valued lease schedule/recognition prototype; tax-assessment posting evidence. Financial-instrument classification, measurement, impairment, and hedge-accounting behavior remain unimplemented. Tax computation and legal interpretation remain with Tax Engine/authorized professionals.
- **Milestone 11 — Intercompany and consolidation:** reciprocal intercompany balance matching is prototyped. Group hierarchy, effective-dated consolidation scope, eliminations, translation adjustments, NCI, and consolidated statement projections remain open.
- **Milestone 12 — Philippine frameworks and overlays:** metadata-only catalogue entries exist for CDA/COA/IPSAS, US GAAP/IFRS references, IC insurers/reinsurers, BSP bank FRP/MoA, SEC adoption metadata, and selected BIR sources. A government accounting-effect validator exists. This does not implement cooperative/government accounting rules, regulator schedules, portal submission, or filing.
- **Milestone 13 — Further specialist/global packs:** fund-definition/balance and caller-valued sector-measurement aggregation prototypes exist. Nonprofit, cooperative, sector-specific insurance/banking/agriculture/extractives/utilities, and additional jurisdiction-specific accounting treatments remain open.

**Cross-cutting status:** the shared `foundations.ts` file is not integrated as a coherent public module. It references a missing local barrel/policy dependency and unresolved type contracts; `src/core/index.ts` and `package.json` currently advertise Wave D barrels/subpaths whose `index.ts` implementations are absent. The focused Wave D tests also import names that do not match the current `WaveD`-prefixed implementation. Therefore Wave D is not currently typecheck/build/test/consumer verified.

**Exit condition:** each specialized domain has a bounded owner and non-goals, authoritative source/effective-date model, immutable policy/source evidence, deterministic boundary/adversarial tests, JSDoc/domain documentation, deliberate exports, package consumer verification, and qualified professional review for any framework/regulatory treatment claim.

### Wave E — Reporting, audit and reconciliation completeness

**Scope:** Complete the ten requested reporting deliverables with honest capability boundaries: preserve existing Trial Balance and four-statement projections; extend the initial structured Notes and Disclosures assembly into reviewed framework/industry-pack applicability and complete coverage; provide audit-support schedules/evidence and external auditor sign-off references; expand reconciliation into a unified cross-domain workflow; and compose financial actuals with external operational measures for MIS. Budget reports remain Budget Engine-owned. Accounting Engine supplies posted actuals and period/account/dimension context through its own public APIs.

**Delivery status:** The initial structured Notes and Disclosures assembly foundation is introduced in PR #13. This does not complete framework-specific disclosure applicability, mandatory-note determination or assurance.

**Exit condition:** Reporting outputs are reproducible from complete accounting facts and exact policy/framework versions; notes distinguish calculated data from externally supplied narrative; audit outputs never imply an independent opinion; reconciliations preserve variances and evidence; MIS labels financial actuals separately from external operational metrics, budgets and forecasts.

### Wave F — Jurisdiction, framework packs and downstream actuals integration

**Scope:** Establish a hierarchical effective-dated jurisdiction registry; distinguish framework adoption, regulatory overlays, recordkeeping and industry packs; define pack manifests, compatibility and conformance; and publish stable accounting actuals/read contracts that downstream peer engines can consume. The registry/manifest and complete actuals-reader foundations are now implemented. Budget Engine depends on Accounting Engine. No Accounting Engine dependency, callback or adapter host for Budget Engine is permitted.

**Exit condition:** A consumer can select exact jurisdiction, framework and pack versions; historical outputs remain reproducible; downstream consumers can request complete posted actuals with account, period, dimensions, currency and journal/source lineage; partial/unposted data cannot masquerade as actuals; all provider/pack contracts pass conformance checks. The code foundation is in place; the full exit condition is not yet met.

### Wave G — Production and ecosystem integration

Milestone 14 hardens the package for standalone consumers and optional integration with peer engines and the Majikah Finance Suite.

**Exit condition:** stable public contracts, complete provider-neutral persistence coverage, package verification, adapter conformance, security controls, observability, migration/recovery guidance and end-to-end evidence are available without making infrastructure a mandatory core dependency.

## Framework priorities

Philippine framework and regulatory work is prioritized as a first-class track, but it must remain modular:

- PFRS Accounting Standards, PFRS for SMEs, and PFRS for SEs are separate financial reporting profiles.
- The amended CDA cooperative framework and IPSAS with Philippine Application Guidance are distinct specialist framework profiles.
- BSP, SEC, Insurance Commission, COA, and BIR requirements are modeled as their appropriate reporting, prudential, filing, or recordkeeping overlays.
- IFRS/IAS adoption metadata and future US GAAP support remain independent global framework tracks.

All framework versions and overlays require authoritative source checks before implementation and release. This roadmap does not certify compliance or establish entity eligibility.

## Cross-engine dependencies

Accounting Engine uses QuantiFi and MajikMoney directly. Tax computation, enterprise cost models, payroll, budgets, forecasts and cash/runway remain independently owned by their respective engines. Budget Engine depends on Accounting Engine and consumes posted actuals through Accounting Engine's public APIs; Accounting Engine must not import, call or host Budget Engine types/functions. Any bridge belongs in Budget Engine or application composition. Accounting consumes validated source instructions or exposes actual ledger facts through documented ports.

## How to use this roadmap

- Use [MASTERPLAN.md](MASTERPLAN.md) for intended product scope, principles, and long-term ownership.
- Use [CHECKLIST.md](CHECKLIST.md) for domain PR, framework pack, testing, documentation, and release acceptance.
- Use [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md) for detailed deliverables and phase exit criteria.
- Use [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md) for architecture decisions and their rationale.

Milestone implementation status records delivery of the scoped code, tests, documentation, and exports. Package/release readiness is a separate decision: retain outstanding runtime, packed-consumer, provider, and professional-review gates in `CHECKLIST.md` until evidence exists.

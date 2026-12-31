# Accounting Engine Roadmap

> **Current baseline:** `main` at `792647b8d1c8b9859dacd445a0cbc6b023fc50c5fb3445c19e91cd9a5cba4f8a` (30 December 2026).
> **Status:** Waves A–C are merged. Wave D contains merged but incomplete internal prototypes. Wave E has Notes and Disclosures, Audit Support, Accounting Actuals, and MIS composition foundations; unified Reconciliation and disclosure completeness remain open. Wave F has jurisdiction/pack metadata and actuals-reader foundations; applicability, downstream consumer integration, and persistence expansion remain open. Wave G is planned.
> **Detailed source of truth:** [CHECKLIST.md](CHECKLIST.md) and [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

This is a milestone roadmap, not a dated delivery commitment. Merge status, software verification, durable-provider conformance, and qualified professional review are separate states.

## Milestone overview

| Milestone | Focus | Main outcome | Current status |
| --- | --- | --- | --- |
| 0. Repository foundation | Package identity, strict TypeScript, Vitest, facades, architecture and framework documentation | Independently buildable SDK foundation | Merged |
| 1. Accounting foundations | Entity/book context, accounting basis, periods, fiscal calendars, chart of accounts | Configurable accounting context and account structure | Merged |
| 2. Journals and posting | Journal lifecycle, validation, approvals, double-entry controls, idempotent posting | Controlled and auditable posting workflow | Merged |
| 3. General Ledger and Trial Balance | Append-only ledger, account activity, opening balances, Trial Balance, provider-neutral persistence | Reconciled accounting facts and balance reporting | Merged; durable-provider conformance remains open |
| 4. Period close | Operational period controls, cutoffs, adjustments, close evidence/approvals, reopen | Traceable period-close workflow | Merged; durable-provider conformance remains open |
| 5. Financial accounting and reporting | Effective-dated policy references, explicit statement mappings, four statements, comparatives | Reproducible mapped statements | Merged; professional review and broader framework rules remain open |
| 6. Initial framework profiles | Philippine PFRS families and global IFRS metadata, exact period selection | Versioned framework/basis snapshots | Merged; metadata-only |
| 7. Receivables, payables and cash | Open items, allocations, aging, bank statement import/matching, subledger/GL controls | Accounting-side AR/AP and cash controls | Merged; wider integration and domain review remain open |
| 8. Asset, inventory, revenue and expense | Asset/depreciation, inventory/issue, revenue/expense schedules and journal links | Journal-linked accounting schedules | Merged; policy decisions remain caller-supplied |
| 9. Management and project accounting | Ledger-derived management, cost and project actuals | Provenance-preserving internal actuals views | Merged; budgets/forecasts remain outside this package |
| 10. Advanced accounting | FX, leases, financial instruments and tax accounting | Complete, reviewed specialist accounting modules | Partial internal prototypes; instruments and full FX/lease/tax workflows remain open |
| 11. Intercompany and consolidation | Reciprocal balances, group scope, confirmations, eliminations, translation, NCI | Reproducible group reporting | Partial prototypes; full consolidation workflow remains open |
| 12. Philippine frameworks and overlays | CDA, IPSAS/PAG/COA, SEC, BSP, Insurance Commission, BIR records boundaries | Source-backed local profile and overlay behavior | Partial metadata/evidence foundations; reviewed schedules and treatments remain open |
| 13. Specialist and global packs | Fund, nonprofit, cooperative, public sector, sector-specific and other local frameworks | Versioned specialist coverage | Partial fund/sector prototypes; specialist treatments remain open |
| 14. Reporting, audit and reconciliation | Notes/coverage assessment, audit evidence, unified reconciliation, MIS and artifact manifests | Reproducible reporting/control snapshots with explicit evidence and assurance boundaries | Wave E SDK foundation implemented: source-versioned reconciliation, caller-set disclosure assessment, Audit Support, MIS, and report-artifact manifests; external integration, authority catalogues, rendering, durable providers and professional assurance remain open |
| 15. Jurisdiction, packs and accounting actuals | Hierarchical jurisdiction registry, exact-version pack selection, actuals read model | Reproducible jurisdiction/pack selection and downstream actuals contracts | Partial: registry, manifest selection and complete Accounting Actuals reader implemented; applicability, consumer bridge and persistence expansion remain open |
| 16. Production and ecosystem readiness | Durable persistence, adapters, security, CI, migrations, observability, package verification | Production-ready standalone SDK and supported integration surface | Planned |

## Delivery waves

### Wave A — accounting system of record

Milestones 0–4 establish Accounting Foundations, Chart of Accounts, journals, posting, General Ledger, Trial Balance, provider-neutral persistence ports, and period controls/close workflows.

**Status:** Implementation merged in PRs #1–#5. The default in-memory adapter is isolated per store. A production provider must still prove durable atomicity, concurrent idempotency, transaction isolation, and recovery.

### Wave B — financial reporting foundation

Milestones 5–6 add effective-dated policy references, explicit statement mappings, four financial-statement projections, comparatives, and exact-version framework-selection snapshots.

**Status:** Merged in PRs #7–#9. Framework profiles remain metadata-only. The SDK does not infer entity eligibility, interpret standards, generate transition journals, or certify compliance.

### Wave C — subledgers and managerial accounting

Milestones 7–9 add source-linked AR/AP, cash/bank matching, fixed assets, inventory, revenue/expense schedules, and ledger-derived management/cost/project views.

**Status:** Merged in PR #10. These are accounting-side records and calculations, not invoice, procurement, payment, physical inventory, asset operations, budgets, enterprise cost pools, or forecasting systems. Source and policy inputs remain explicit. Provider-backed reconciliation and qualified domain review remain open.

### Wave D — specialized accounting and group reporting

Wave D is not a completed accounting-compliance milestone. PR #11 introduced bounded shared prototypes in `src/core/specialized-accounting/foundations.ts`, with an internal barrel and focused tests. The module is deliberately not exported through `src/core/index.ts` or a package subpath.

- **Milestone 10:** selected FX, caller-valued lease, and external tax-assessment evidence prototypes exist. Financial-instrument accounting and complete FX/lease workflows remain open.
- **Milestone 11:** reciprocal intercompany matching and a limited caller-prepared consolidation projection exist. Full confirmation, settlement, ownership/NCI, translation, elimination, and consolidated reporting workflows remain open.
- **Milestone 12:** framework/regulatory source metadata and a government accounting-effect validator exist. Metadata does not implement PFRS, IPSAS/PAG/COA, CDA, SEC, BSP, Insurance Commission, or BIR accounting/reporting behavior.
- **Milestone 13:** fund and caller-valued sector-measurement prototypes exist. Nonprofit, cooperative, government, and industry-specific treatments remain open.

The prototype file and internal barrel are present. They are intentionally not public APIs; do not describe them as missing files or advertised package subpaths. Completion requires domain-owned modules, bounded contracts, authoritative source/effective-date controls, adversarial tests, public documentation, deliberate exports, packed-consumer verification, and professional review where required.

### Wave E — reporting, audit, reconciliation and MIS

The current package includes Notes and Disclosures assembly (PR #13), Audit Support evidence registers, a revision-pinned Accounting Actuals reader, and MIS Reporting composition of complete actuals with explicitly sourced external series.

Remaining work:
- Framework/industry pack disclosure applicability, mandatory-note catalogues, completeness evaluation, and reviewed presentation.
- Unified cross-domain Reconciliation for bank, subledgers, assets, inventory, payroll/tax integrations, intercompany, suspense/clearing, opening balances, and statements.
- Persistence for disclosure/audit/reconciliation/report artifacts once lifecycle/version semantics are stable.
- First-party adapters for supported source domains, shipped inside this repository/package as opt-in modules rather than separate official adapter packages.

Budget reports and budget calculations remain Budget Engine-owned. Accounting Engine provides posted actuals and accounting context only.

### Wave F — jurisdiction, framework packs and downstream actuals

The current package includes an effective-dated jurisdiction registry, multi-valued subject relationships, exact-version pack manifests/selection, and a revision-pinned Accounting Actuals reader.

Remaining work:
- Source-backed applicability evaluation and reviewed executable rules for packs that claim accounting behavior.
- Conformance fixtures for each supported framework, adoption, regulatory, recordkeeping, industry, or reporting/export pack.
- A consumer-side Accounting Actuals adapter in Budget Engine or consuming-application composition. It must not be hosted by Accounting Engine.
- Expanded persistence for additional supported aggregates as their lifecycle and replay semantics stabilize.

### Wave G — production and ecosystem readiness

Wave G completes durable provider conformance, broader persistence, package/export verification, security and dependency automation, migrations/recovery, observability, and end-to-end integration evidence.

**Adapter packaging rule:** first-party adapters are part of this repository and the `@thezelijah/accounting-engine` package. Place them with their owning domain or under a focused in-package integration/provider module and expose opt-in subpaths. Do not create separate official first-party adapter repositories or npm packages by default. Optional external SDKs must not be mandatory dependencies of the core/root import. Consumer-owned custom adapters remain supported.

Wave E's default reporting repositories are process-local in-memory snapshots. A custom composite adapter that omits `reporting` receives an in-memory fallback; Wave E records are not durable unless the provider implements the optional `reporting` adapter.

The current repository contains no `.github/workflows` files. The latest main commit has a successful Socket Security project report, but no conventional GitHub Actions CI status. Restoring repeatable CI is part of Wave G.

## Recommended next implementation PR

**Wave F — source-backed jurisdiction and Accounting Pack applicability/conformance.**

Now that Wave E can assess an explicit caller-maintained disclosure requirement set and retain exact report/source snapshots, the next logical vertical slice is to turn selected jurisdiction/pack metadata into source-backed, effective-dated applicability contracts. Begin with a bounded Philippine framework/overlay scope: primary authority/source records, entity class, exact framework and basis versions, jurisdiction relationships, effective windows, adoption posture, explicit exclusions, and conformance fixtures. Keep SEC, BSP, Insurance Commission, CDA, COA/IPSAS-PAG and BIR recordkeeping/tax obligations as distinct overlays rather than one generic Philippine switch.

Do not auto-select legal applicability from address, currency, locale or entity label. Each implemented rule requires current authority/source validation and qualified professional review. Keep downstream Budget Engine integration downstream-owned.

## Framework priorities

Prioritize source-backed Philippine support while preserving global extensibility. Keep local adoption, accounting standards, regulator overlays, recordkeeping requirements, and industry packs as distinct versioned concepts. Validate every source's authority, applicability, effective dates, amendments, and entity scope before implementing behavior.

## Cross-engine dependencies

Accounting Engine depends directly on QuantiFi and MajikMoney. Tax calculation, enterprise costing, payroll, budgets, forecasts, product/service/subscription source records, and bank/payment-provider operations remain externally owned. Optional first-party adapters may translate supported external inputs, but their implementations belong in this repository/package and must use documented public contracts.

Budget Engine depends on Accounting Engine and consumes posted actuals through Accounting Engine's public APIs. Accounting Engine must not import, call, or host Budget Engine types, callbacks, or adapters. Any bridge belongs in Budget Engine or consuming-application composition.

## How to use this roadmap

Use this document for milestone sequencing. Use [CHECKLIST.md](CHECKLIST.md) for actionable remaining work and [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md) for detailed technical phase scope and acceptance criteria.

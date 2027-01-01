# Documentation Index

## Architecture

- [Architecture](architecture/ARCHITECTURE.md) — layers, ownership, dependency direction, and core invariants.
- [Accounting Domain Map](architecture/ACCOUNTING_DOMAIN_MAP.md) — domain responsibilities, workflows, industries, and routing guidance.
- [Framework Support](architecture/FRAMEWORK_SUPPORT.md) — global framework registry, effective-dated packs, multi-book support, and regulatory overlays.
- [Philippine Accounting Landscape](architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md) — PFRS families, cooperative/public-sector frameworks, BSP/Insurance Commission reporting, and BIR records boundaries.
- [Implementation Roadmap](architecture/IMPLEMENTATION_ROADMAP.md) — sequenced vertical slices and exit criteria.
- [Architecture Decisions](architecture/DECISIONS.md) — key decisions and rationale.

## SDK architecture simplification (Wave I)

- [Architecture design](superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md) — accepted Approach A, target source layout, package entrypoints, client contract, DRY rules, and acceptance criteria.
- [Domain/export consolidation plan](superpowers/plans/2027-01-01-accounting-domain-export-consolidation.md) — physical domain moves, unified barrel, package export migration, and architecture checks.
- [Utilities plan](superpowers/plans/2027-01-01-accounting-sdk-utilities.md) — typed builders, parsers, inspectors, pure migrations/upgrades, and package validation.
- [AccountingEngineClient plan](superpowers/plans/2027-01-01-accounting-engine-client.md) — client contract, async initialization, state subscriptions, resource ownership, integrations, and disposal.

Wave I is implemented and merged in PR #40: accounting domains are grouped under `src/core/domains/`, with public `/domains`, `/utils`, and `/client` package entrypoints. See the [Wave I migration guide](migrations/SDK_ARCHITECTURE_WAVE_I.md).

## Verification and release foundations (Wave J)

- [Wave J implementation plan](superpowers/plans/2027-01-01-wave-j-verification-release-foundations.md) — consolidated manual verification scope, required SQLite/PostgreSQL execution guards, real-browser/worker IndexedDB coverage and packed-consumer acceptance.
- [Verification and Support Matrix](architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) — tested runtime versions, manual commands, provider requirements and evidence limitations.

## Advanced accounting lifecycle completion (Wave K)

- [Wave K implementation plan](superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md) — consolidated scope, implementation status, evidence/decision boundaries, verification protocol and qualified-review exit criteria.
- [Foreign Currency Accounting](../src/core/domains/foreign-currency-accounting/README.md) — initial recognition, open-item remeasurement and settlement, foreign-operation translation, CTA worksheet residual and journal lineage.
- [Lease Accounting](../src/core/domains/lease-accounting/README.md) — effective-interest and ROU depreciation schedules, modifications/reassessments, impairment, termination and maturity data.
- [Intercompany Accounting](../src/core/domains/intercompany-accounting/README.md) — caller-supplied reciprocal balances, confirmation exceptions and date-pinned reconciliation runs.
- [Consolidation Accounting](../src/core/domains/consolidation-accounting/README.md) — nested groups, exact effective ownership, NCI, elimination proposals/reversals and consolidated statement projections.

Wave K is drafted in `feat/wave-k-advanced-accounting-lifecycle`. The module implementations and tests are not yet final-head verified; qualified accounting review is also outstanding. Policy choices, rate/discount evidence, control and ownership conclusions, mappings, source completeness and journal posting remain caller-owned. No standards-compliance claim is made.

## Architecture extensions and reporting design

- [Accounting-to-Budget Engine Boundary](architecture/ACCOUNTING_TO_BUDGET_ENGINE.md) — one-way dependency, processed posted actuals, public consumer contracts and ownership split.
- [Accounting Actuals Consumer Contract](integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md) — exact scope, lineage, validation, mapping, and downstream adapter acceptance criteria.
- [Reporting, Audit Support and Reconciliation](architecture/REPORTING_AND_ASSURANCE.md) — Wave E delivery, disclosure coverage limits, unified reconciliation, artifacts and assurance boundaries.
- [Jurisdiction and Framework-Pack Architecture](architecture/JURISDICTION_AND_FRAMEWORK_PACKS.md) — hierarchical jurisdiction model, versioned framework/industry packs and regulatory-overlay separation.

## Implemented core domains

- [Accounting Core Module Map](../src/core/README.md) — implemented domains, milestone status, and README-only planned folders.
- [Accounting Foundations](../src/core/domains/accounting-foundations/README.md) — entity, book, basis, fiscal calendar, period, dimensions, and context.
- [Chart of Accounts](../src/core/domains/chart-of-accounts/README.md) — account hierarchy, posting behavior, and mappings.
- [Journal Accounting](../src/core/domains/journal-accounting/README.md) — journal lifecycle, exact debit/credit balancing, reversals, and posting batches.
- [General Ledger](../src/core/domains/general-ledger/README.md) — journal-derived immutable postings, account activity, balances, and rebuilds.
- [Trial Balance](../src/core/domains/trial-balance/README.md) — opening balances, reporting stages, dimensions, and reconciliation.
- [Persistence Adapter](../src/core/persistence/README.md) — provider-neutral accounting repositories, configurable BaseAdapter extension framework, transactional Wave E/F snapshot storage driver, migration/recovery hooks, and in-memory reference adapter.
- [Accounting Periods and Close](../src/core/domains/accounting-periods-and-close/README.md) — versioned period controls, cutoffs, adjustment authorization, close checklists, approvals, recurrence, and reopen workflows (Phase 4 merged in PR #5).
- [Financial Accounting](../src/core/domains/financial-accounting/README.md) — effective-dated recognition/measurement policy references and approval lifecycle (Phase 5 merged in PR #7).
- [Financial Reporting](../src/core/domains/financial-reporting/README.md) — explicit statement mappings, four-statement projections, comparatives, framework/basis version snapshots, cash-flow movement inputs, and reconciliation lineage.
- [Notes and Disclosures](../src/core/domains/notes-and-disclosures/README.md) — structured disclosure sections, evidence links, unsupported items, preparer/reviewer state and explicit non-completeness boundaries.
- [Accounting Actuals](../src/core/domains/accounting-actuals/README.md) — revision-pinned complete posted actuals and journal/ledger consistency checks.
- [Audit Support](../src/core/domains/audit-support/README.md) — immutable source-linked evidence registers and explicit assurance boundaries.
- [MIS Reporting](../src/core/domains/mis-reporting/README.md) — composition of complete actuals with externally sourced operational series.
- [Reconciliation](../src/core/domains/reconciliation/README.md) — verified-actuals-to-source comparisons, exact variances, explicit matching and first-party normalizers.
- [Report Artifacts](../src/core/domains/report-artifacts/README.md) — immutable manifests linking externally rendered files to exact source snapshots.
- [Jurisdiction and Accounting Packs](../src/core/domains/jurisdiction-and-packs/README.md) — exact effective-dated jurisdiction and metadata-manifest selection, source-backed applicability and conformance contracts.
- [Framework Support](../src/core/domains/framework-support/README.md) — immutable Philippine PFRS/SME/SE and global IFRS profile metadata, exact version selection, effective-date posture, and source attestations.
- [Shared Subledger Accounting](../src/core/domains/subledger-accounting/README.md) — source provenance, subledger-to-GL control-account reconciliation, and shared open-item mechanics.
- [Accounts Receivable](../src/core/domains/accounts-receivable/README.md) — receivables, receipt allocations, aging, and control balances.
- [Accounts Payable](../src/core/domains/accounts-payable/README.md) — payables, payment allocations, aging, and control balances.
- [Cash and Bank Accounting](../src/core/domains/cash-and-bank-accounting/README.md) — immutable bank statement imports and explicit matching to GL postings.
- [Fixed Asset Accounting](../src/core/domains/fixed-asset-accounting/README.md) — asset snapshots, caller-calculated depreciation schedules, and posted recognition.
- [Inventory Accounting](../src/core/domains/inventory-accounting/README.md) — inventory valuations, issues, and inventory/COGS journal evidence.
- [Revenue Recognition](../src/core/domains/revenue-recognition/README.md) — versioned recognition schedules and journal-linked events.
- [Expense Accounting](../src/core/domains/expense-accounting/README.md) — prepaid/accrual schedules and journal-linked expense recognition.
- [Management Accounting](../src/core/domains/management-accounting/README.md) — provenance-preserving ledger views by responsibility center.
- [Cost Accounting](../src/core/domains/cost-accounting/README.md) — actual posted cost classifications and exact standard/actual variance.
- [Project Accounting](../src/core/domains/project-accounting/README.md) — project actuals by dimension with source-line evidence.

## Wave D implementation-in-progress and Wave F foundations

- [Wave F source-backed applicability and conformance](../src/core/domains/jurisdiction-and-packs/README.md#wave-f-source-and-applicability-contracts) — exact-source registry, reviewed applicability rules, Philippine metadata-only catalogue, fixture conformance and evidence limits.

- [Wave D scope and delivery criteria](architecture/IMPLEMENTATION_ROADMAP.md#phase-10--advanced-accounting-foreign-currency-leases-financial-instruments-and-tax) — milestone-level runtime scope, explicit non-goals and exit criteria.
- [Wave D source/effective-date strategy](architecture/FRAMEWORK_SUPPORT.md#wave-d-source-and-pack-composition-contract) — framework profiles, regulator overlays, provenance, versioning and review gates.
- [Wave D domain status](architecture/ACCOUNTING_DOMAIN_MAP.md#wave-d-implementation-status-and-domain-boundaries) — current shared prototypes versus outstanding module behavior.
- [Specialized Accounting prototype](../src/core/domains/specialized-accounting/README.md) — current non-public shared contract file and remaining domain-splitting work.
- [Wave E status](architecture/REPORTING_AND_ASSURANCE.md) — delivered reporting/reconciliation foundations, explicit limits, external integrations and durable-provider requirements.

- [Wave L Philippine framework source governance and activation](superpowers/plans/2027-01-01-wave-l-philippine-framework-activation.md) — source review lifecycle, 2027 framework research, rule activation gates, regulatory schedule boundaries and specialist accounting review requirements.

## Developer guidance

- [Repository instructions](../AGENTS.md)
- [API Reference](../API_REFERENCE.md)
- [Installation Guide](../INSTALLATION_GUIDE.md)
- [Security](../SECURITY.md)
- [Contributing](../CONTRIBUTING.md)


## Reporting delivery and ecosystem integration (Wave M)

- [Wave M implementation plan](superpowers/plans/2027-01-01-wave-m-reporting-ecosystem-integration.md) — report rendering, byte integrity/storage, external source adapters, provider conformance and one-way Accounting Actuals export.
- [Reporting Adapters](../src/core/domains/reporting-adapters/README.md) — renderer, artifact-store and external-source contract boundaries.

Wave M adds baseline PDF/XLSX/CSV output and storage readback verification, while production-provider security/durability evidence and downstream Budget Engine mapping/import remain explicit review gates.

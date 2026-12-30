# Documentation Index

## Architecture

- [Architecture](architecture/ARCHITECTURE.md) — layers, ownership, dependency direction, and core invariants.
- [Accounting Domain Map](architecture/ACCOUNTING_DOMAIN_MAP.md) — domain responsibilities, workflows, industries, and routing guidance.
- [Framework Support](architecture/FRAMEWORK_SUPPORT.md) — global framework registry, effective-dated packs, multi-book support, and regulatory overlays.
- [Philippine Accounting Landscape](architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md) — PFRS families, cooperative/public-sector frameworks, BSP/Insurance Commission reporting, and BIR records boundaries.
- [Implementation Roadmap](architecture/IMPLEMENTATION_ROADMAP.md) — sequenced vertical slices and exit criteria.
- [Architecture Decisions](architecture/DECISIONS.md) — key decisions and rationale.

## Implemented core domains

- [Accounting Core Module Map](../src/core/README.md) — implemented domains, milestone status, and README-only planned folders.
- [Accounting Foundations](../src/core/accounting-foundations/README.md) — entity, book, basis, fiscal calendar, period, dimensions, and context.
- [Chart of Accounts](../src/core/chart-of-accounts/README.md) — account hierarchy, posting behavior, and mappings.
- [Journal Accounting](../src/core/journal-accounting/README.md) — journal lifecycle, exact debit/credit balancing, reversals, and posting batches.
- [General Ledger](../src/core/general-ledger/README.md) — journal-derived immutable postings, account activity, balances, and rebuilds.
- [Trial Balance](../src/core/trial-balance/README.md) — opening balances, reporting stages, dimensions, and reconciliation.
- [Persistence Adapter](../src/core/persistence/README.md) — provider-neutral journal, General Ledger, and period repositories, atomic posting rules, and in-memory default.
- [Accounting Periods and Close](../src/core/accounting-periods-and-close/README.md) — versioned period controls, cutoffs, adjustment authorization, close checklists, approvals, recurrence, and reopen workflows (Phase 4 merged in PR #5).
- [Financial Accounting](../src/core/financial-accounting/README.md) — effective-dated recognition/measurement policy references and approval lifecycle (Phase 5 merged in PR #7).
- [Financial Reporting](../src/core/financial-reporting/README.md) — explicit statement mappings, four-statement projections, comparatives, framework/basis version snapshots, cash-flow movement inputs, and reconciliation lineage.
- [Framework Support](../src/core/framework-support/README.md) — immutable Philippine PFRS/SME/SE and global IFRS profile metadata, exact version selection, effective-date posture, and source attestations.
- [Shared Subledger Accounting](../src/core/subledger-accounting/README.md) — source provenance, subledger-to-GL control-account reconciliation, and shared open-item mechanics.
- [Accounts Receivable](../src/core/accounts-receivable/README.md) — receivables, receipt allocations, aging, and control balances.
- [Accounts Payable](../src/core/accounts-payable/README.md) — payables, payment allocations, aging, and control balances.
- [Cash and Bank Accounting](../src/core/cash-and-bank-accounting/README.md) — immutable bank statement imports and explicit matching to GL postings.
- [Fixed Asset Accounting](../src/core/fixed-asset-accounting/README.md) — asset snapshots, caller-calculated depreciation schedules, and posted recognition.
- [Inventory Accounting](../src/core/inventory-accounting/README.md) — inventory valuations, issues, and inventory/COGS journal evidence.
- [Revenue Recognition](../src/core/revenue-recognition/README.md) — versioned recognition schedules and journal-linked events.
- [Expense Accounting](../src/core/expense-accounting/README.md) — prepaid/accrual schedules and journal-linked expense recognition.
- [Management Accounting](../src/core/management-accounting/README.md) — provenance-preserving ledger views by responsibility center.
- [Cost Accounting](../src/core/cost-accounting/README.md) — actual posted cost classifications and exact standard/actual variance.
- [Project Accounting](../src/core/project-accounting/README.md) — project actuals by dimension with source-line evidence.

## Developer guidance

- [Repository instructions](../AGENTS.md)
- [API Reference](../API_REFERENCE.md)
- [Installation Guide](../INSTALLATION_GUIDE.md)
- [Security](../SECURITY.md)
- [Contributing](../CONTRIBUTING.md)

## Wave D domains

- [Specialized Accounting](../src/core/specialized-accounting/README.md) — Versioned policy references and effective-date selection.
- [Foreign Currency Accounting](../src/core/foreign-currency-accounting/README.md) — Explicit FX rates, exact conversion and remeasurement.
- [Lease Accounting](../src/core/lease-accounting/README.md) — Caller-valued lease schedules and journal-linked recognition.
- [Financial Instrument Accounting](../src/core/financial-instrument-accounting/README.md) — Instrument classification and supplied valuation/ECL snapshots.
- [Tax Accounting](../src/core/tax-accounting/README.md) — External tax assessment result capture.
- [Intercompany Accounting](../src/core/intercompany-accounting/README.md) — Reciprocal balance matching and confirmation.
- [Consolidation Accounting](../src/core/consolidation-accounting/README.md) — Explicit group scope, component aggregation and posted eliminations.
- [Fund Accounting](../src/core/fund-accounting/README.md) — Fund restrictions, posted movements and exact balances.
- [Nonprofit Accounting](../src/core/nonprofit-accounting/README.md) — Donor/grant restrictions and activity/function summaries.
- [Cooperative Accounting](../src/core/cooperative-accounting/README.md) — Member share-capital and patronage records.
- [Government Accounting](../src/core/government-accounting/README.md) — Budget-control snapshots and availability calculations.
- [Specialized Industry Accounting](../src/core/specialized-industry-accounting/README.md) — Caller-valued sector measurement records.
- [Specialized Framework Support](../src/core/specialized-framework-support/README.md) — Metadata-only specialized framework sources.
- [Regulatory Overlays](../src/core/regulatory-overlays/README.md) — Metadata-only regulator/prudential/recordkeeping sources.
- [Reporting Adapters](../src/core/reporting-adapters/README.md) — Output manifests bound to source and policy evidence.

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

## Developer guidance

- [Repository instructions](../AGENTS.md)
- [API Reference](../API_REFERENCE.md)
- [Installation Guide](../INSTALLATION_GUIDE.md)
- [Security](../SECURITY.md)
- [Contributing](../CONTRIBUTING.md)

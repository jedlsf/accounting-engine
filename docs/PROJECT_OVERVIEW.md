# Project Overview

This document is the single maintained overview of Accounting Engine scope, delivery phases, and current release work. It replaces separate overlapping roadmap, masterplan, and completion-checklist documents.

## Purpose

Accounting Engine is an independently usable TypeScript SDK for accounting records, posting, ledgers, accounting controls, subledgers, and reporting. It is part of the Majikah Finance Engine ecosystem but does not require other Majikah applications.

The package is not a complete ERP, tax system, payroll application, banking platform, regulator-filing service, or independent audit provider.

## Product ownership

- **QuantiFi** supplies mathematical and financial calculation APIs.
- **MajikMoney** represents all currency-bearing values and exact minor-unit amounts.
- **Accounting Engine** owns accounting facts, journals, posting invariants, ledgers, accounting controls, subledgers within scope, and accounting reporting projections.
- **Applications and providers** own user authentication, authorization, identity, tenancy, network transport, credentials, physical storage, retention, deployment, and operational recovery.
- **Peer engines** retain their own business domains. Budgeting and forecasts remain downstream; tax law, tax calculation, returns, and filing remain outside this package.

## Delivery phases

The phase labels below describe product areas, not promises of professional or deployment approval.

| Phase | Scope | Implementation status |
|---|---|---|
| 1. Accounting foundation | Entities, books, bases, fiscal calendars, chart of accounts, journals, posting, General Ledger, Trial Balance, and periods | Implemented |
| 2. Financial accounting and reporting | Policy references, mapped statements, comparative reporting, framework selection metadata | Implemented foundations |
| 3. Subledger and management accounting | Receivables, payables, cash, assets, inventory, revenue, expenses, cost, and project actuals | Implemented foundations |
| 4. Specialist accounting | FX, leases, intercompany, consolidation, fund, government, tax-evidence, and specialized-industry domains | Bounded implementations; coverage remains partial |
| 5. Reporting and assurance support | Notes and disclosures, audit evidence, Accounting Actuals, MIS, reconciliation, report artifacts, and baseline renderers | Implemented foundations |
| 6. Jurisdiction and framework governance | Jurisdiction hierarchy, authority source registry, versioned packs, applicability, and conformance contracts | Metadata and governance foundations; authoritative rules not activated |
| 7. Persistence providers | In-memory, SQLite, IndexedDB, and PostgreSQL adapters | Implementations merged; real-runtime and deployment evidence remains separate |
| 8. Developer SDK and client | Curated public entrypoints, utilities, AccountingEngineClient, service namespaces, and transport-neutral API contracts | Implemented |
| 9. Verification and 0.1.0 release | Final-main checks, runtime/provider/browser matrix, documentation, package contents, consumer smoke test, and publication | In progress |

A phase marked implemented means that its scoped code is present in the repository. It does not mean that it has passed all final-main tests, received qualified accounting review, become an authoritative framework implementation, or been certified for production use.

## Current 0.1.0 release work

The latest main baseline used for this release branch is commit `662fb03c041a7f78d930ee251dc259d032f7d28c19977203827511a69a8ee42f` (2 January 2027). PR #48 added the application-facing client and namespaced services.

The previous local standard package check (before PR #48) passed typechecking, build, tests, and packed-consumer imports for all eight package entrypoints: 306 tests passed and 11 were skipped. The recorded run did not capture the tested commit SHA or Node.js/npm versions and did not include `npm ci`. It is preliminary evidence, not final-main verification.

Before publication, record these checks against the final release candidate:

1. Run `npm ci` and `npm run check` on the exact commit, recording Node.js/npm versions and the complete result.
2. Verify the declared Node.js lines: 22.12.x, 24.x, and 26.x.
3. Run the required native SQLite suite, a real PostgreSQL integration suite, and the IndexedDB Chromium/worker suite. Do not count skipped tests as passed.
4. Verify the tarball and perform a separate clean consumer installation using the published entrypoints.
5. Run `npm pack --dry-run` and `npm publish --dry-run --access public` before the actual publication.
6. Publish 0.1.0 only after the package and public documentation agree.

See the [Verification and Support Matrix](architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) for exact commands and the evidence record.

## Work deliberately outside the initial release gate

The following work can continue after an initial public SDK release as separately scoped projects:

- Qualified review of supported accounting treatments and financial statement presentation.
- Revalidation of Philippine and international authority sources and activation of professionally reviewed framework rules.
- Complete SEC, BSP, Insurance Commission, CDA, COA, and sector-specific schedules.
- Additional nonprofit, cooperative, public-sector, and specialist accounting workflows.
- Financial instruments, expected credit loss, hedge accounting, and other separately scoped domains.
- Production deployment certification for specific database, browser, tenant, backup, encryption, and recovery configurations.
- Concrete cloud, banking, regulator, and object-storage integrations.

## Release principles

- Publish what is implemented, not a claim that all future phases are complete.
- Make unsupported, incomplete, unreviewed, and environment-dependent behavior clear.
- Keep provider capability flags conservative until supported by evidence.
- Preserve compatibility and accounting history; breaking API changes require migration guidance.
- Keep this overview as the one current project-status document. Put detailed architecture in `docs/architecture/` and domain guidance beside its source.

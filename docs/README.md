# Documentation

Use this page to find the maintained documentation for Accounting Engine.

## Start here

- [README](../README.md) — product overview and package entrypoints.
- [Installation Guide](../INSTALLATION_GUIDE.md) — copy-and-paste installation and setup.
- [API Reference](../API_REFERENCE.md) — public API and domain navigation.
- [Project Overview](PROJECT_OVERVIEW.md) — product scope, delivery phases, current status, and release gates.
- [Changelog](../CHANGELOG.md) — package changes.
- [Verification and Support Matrix](architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) — commands, runtime expectations, and recorded test evidence.

## Architecture and accounting

- [Architecture](architecture/ARCHITECTURE.md) — code layers, domain ownership, and key rules.
- [Accounting Domain Map](architecture/ACCOUNTING_DOMAIN_MAP.md) — where to start for a particular accounting task.
- [Architecture Decisions](architecture/DECISIONS.md) — recorded design decisions.
- [Framework Support](architecture/FRAMEWORK_SUPPORT.md) — framework profile selection and limitations.
- [Philippine Accounting Landscape](architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md) — PFRS families and public-sector/regulator boundaries.
- [Accounting Overlay Architecture](architecture/ACCOUNTING_OVERLAY_ARCHITECTURE.md) — jurisdiction and overlay composition.
- [Jurisdiction and Framework Packs](architecture/JURISDICTION_AND_FRAMEWORK_PACKS.md) — versioned jurisdiction and pack records.
- [Reporting and Assurance](architecture/REPORTING_AND_ASSURANCE.md) — statements, disclosures, actuals, reconciliation, and assurance boundaries.
- [Accounting to Budget Engine Boundary](architecture/ACCOUNTING_TO_BUDGET_ENGINE.md) — ownership and one-way integration direction.

## Integrations and SDK guides

- [Accounting Actuals Consumer Contract](integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md) — JSON-safe actuals export and source lineage.
- [SDK Architecture Migration Guide](migrations/SDK_ARCHITECTURE_MIGRATION.md) — public package import changes and client initialization.
- [Core Module Map](../src/core/README.md) — source layout and domain ownership.
- [Persistence Guide](../src/core/persistence/README.md) — storage contracts and provider choices.
- Each implemented domain has a README beside its source in `src/core/domains/`.

## Repository guidance

- [Agent Instructions](../AGENTS.md)
- [Contributing](../CONTRIBUTING.md)
- [Security Policy](../SECURITY.md)
- [Pull Request Template](../.github/PULL_REQUEST_TEMPLATE.md)

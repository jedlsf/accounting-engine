# Documentation Index

This index is the navigation entrypoint for maintained documentation. Use the root planning documents for current project status; historical design records are retained for traceability and are not the active backlog.

## Start here

- [Project README](../README.md) — package overview, capabilities, boundaries and entrypoints.
- [Roadmap](../ROADMAP.md) — strategic milestones and implementation wave status.
- [Completion Checklist](../CHECKLIST.md) — actionable verification, review and release gates.
- [Masterplan](../MASTERPLAN.md) — product scope, architectural principles and ownership.
- [API Reference](../API_REFERENCE.md) — public API documentation.
- [Installation Guide](../INSTALLATION_GUIDE.md) — package entrypoints, installation and examples.
- [Verification and Support Matrix](architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) — manual test protocol and actual evidence.

## Architecture

- [Architecture](architecture/ARCHITECTURE.md) — layers, ownership, dependency direction and core invariants.
- [Accounting Domain Map](architecture/ACCOUNTING_DOMAIN_MAP.md) — domain responsibilities, workflow routing and limitations.
- [Architecture Decisions](architecture/DECISIONS.md) — durable decisions and rationale.
- [Framework Support](architecture/FRAMEWORK_SUPPORT.md) — framework families, profile selection and overlays.
- [Philippine Accounting Landscape](architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md) — PFRS families, cooperative/public-sector frameworks and regulator boundaries.
- [Accounting Overlay Architecture](architecture/ACCOUNTING_OVERLAY_ARCHITECTURE.md) — jurisdiction and overlay composition.
- [Jurisdiction and Framework Packs](architecture/JURISDICTION_AND_FRAMEWORK_PACKS.md) — exact-version jurisdiction and pack model.
- [Reporting, Audit Support and Reconciliation](architecture/REPORTING_AND_ASSURANCE.md) — statements, disclosures, actuals, reconciliation, rendering and assurance boundaries.
- [Accounting to Budget Engine Boundary](architecture/ACCOUNTING_TO_BUDGET_ENGINE.md) — one-way dependency and ownership split.

## Integrations

- [Accounting Actuals Consumer Contract](integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md) — JSON-safe actuals export, scope, lineage and downstream acceptance criteria.

## SDK and domain documentation

- [Accounting Core Module Map](../src/core/README.md) — implemented runtime domains and shared core layers.
- [Persistence Architecture](../src/core/persistence/README.md) — provider-neutral contracts, adapters, snapshots and persistence limits.
- Domain-specific README files are maintained alongside their implementations under `src/core/domains/`.
- [Wave I SDK Migration Guide](migrations/SDK_ARCHITECTURE_WAVE_I.md) — changes to the unified `/domains`, `/utils` and `/client` entrypoints.

## Developer guidance

- [Repository Instructions](../AGENTS.md)
- [Contributing](../CONTRIBUTING.md)
- [Security Policy](../SECURITY.md)
- [Pull Request Template](../.github/PULL_REQUEST_TEMPLATE.md)

## Historical design records

The accepted designs and implementation plans under [`superpowers/specs/`](superpowers/specs/) and [`superpowers/plans/`](superpowers/plans/) document how earlier slices were reasoned about and delivered. They are historical references, not current status reports. For the authoritative current state, use [ROADMAP.md](../ROADMAP.md) and [CHECKLIST.md](../CHECKLIST.md).

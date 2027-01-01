# Contributing

## Before changing code

Read:
- [Repository instructions](AGENTS.md)
- [Architecture](docs/architecture/ARCHITECTURE.md)
- [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md)
- The README in the domain directory being changed
- The relevant QuantiFi and MajikMoney public API documentation
- [Roadmap](ROADMAP.md) and [Completion Checklist](CHECKLIST.md) for current project status

The shipped source layout is `src/core/common/`, `src/core/domains/`, `src/core/persistence/`, `src/core/utils/`, and `src/core/engine/`. Public imports use the package root, `/domains`, `/utils`, `/client`, `/persistence`, and the opt-in provider subpaths. Do not recreate the former pre-Wave-I layout or add individual domain package subpaths.

## Engineering rules

- Keep core accounting implementation under `src/core`.
- Use Vitest and test behavior before implementation.
- Reuse QuantiFi and MajikMoney; do not create another money abstraction.
- Preserve strict TypeScript and do not introduce implicit `any`.
- Add useful JSDoc to every public export.
- Keep public exports deliberate and update the API Reference and relevant domain README.
- Avoid speculative abstractions, redundant source files and empty directories.
- Keep provider-specific dependencies isolated behind optional subpaths.
- Keep Tax Engine, Costing Engine, Payroll, Budget Engine and other peer-engine boundaries intact.
- Preserve exact minor units, immutable posted history, idempotency and source lineage.

## Framework changes

Framework-specific changes must include:
- Authoritative source and official source URL.
- Framework/overlay identifier and edition.
- Publication/adoption and effective dates.
- Supported scope, exclusions and transition provisions.
- Tests for effective-date selection and historical reproducibility.
- A documentation update in Framework Support or the Philippine framework landscape.

Do not reproduce full copyrighted standards text. Do not claim compliance merely because a calculation, metadata profile or statement format exists. Require qualified source-owner/accounting review before activating authoritative rules.

## Pull requests

A pull request should state the domain, behavior, public contract changes, framework scope, tests, documentation changes and limitations. Distinguish implementation from verification, professional review and deployment evidence. Run `npm run check` before marking an implementation PR ready for review, and record any environment-gated suites that were not run.

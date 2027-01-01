# Contributing

## Before changing code

Read:
- AGENTS.md
- docs/architecture/ARCHITECTURE.md
- docs/architecture/ACCOUNTING_DOMAIN_MAP.md
- The README in the domain directory being changed
- The relevant QuantiFi and MajikMoney public API documentation

**Planned Wave I layout:** the current source tree remains authoritative until the implementation PR lands. That PR will move domains under `src/core/domains/`, retain `common/` and `persistence/` as separate layers, add `utils/` and `engine/`, and publish `./domains`, `./utils`, and `./client`. Read the [design](docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md) and [implementation plans](docs/README.md#sdk-architecture-simplification-wave-i) before touching this migration. Do not pre-create duplicate folders or update consumers to future paths before the export map is changed.

## Engineering rules

- Keep core accounting implementation under src/core.
- Use Vitest and test behavior before implementation.
- Reuse QuantiFi and MajikMoney.
- Preserve strict TypeScript and do not introduce any.
- Add useful JSDoc to every public export.
- Keep public exports deliberate and update the API reference.
- Avoid speculative abstractions and empty directories.
- Keep database and provider code outside the core.
- Keep Tax Engine, Costing Engine, Payroll, and other peer engine boundaries intact.

## Framework changes

Framework-specific changes must include:
- Authoritative source and official source URL.
- Framework/overlay identifier and edition.
- Publication/adoption and effective dates.
- Supported scope, exclusions, and transition provisions.
- Tests for effective-date selection and historical reproducibility.
- A documentation update in FRAMEWORK_SUPPORT.md or the Philippine framework landscape.

Do not reproduce full copyrighted standard text. Do not claim compliance merely because a calculation or statement format exists.

## Pull requests

A pull request should state the domain, behavior, public contract changes, framework scope, tests, documentation changes, and any limitations. Run npm run check before marking an implementation PR ready for review.

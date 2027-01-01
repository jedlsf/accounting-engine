# Contributing

Thank you for helping improve Accounting Engine. Changes should keep accounting behavior clear, reproducible, and easy for application developers to use.

## Before changing code

1. Read [Agent Instructions](AGENTS.md) and [Project Overview](docs/PROJECT_OVERVIEW.md).
2. Read the [Architecture](docs/architecture/ARCHITECTURE.md) and [Accounting Domain Map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md).
3. Read the README in the domain or provider you are changing.
4. Check the existing public APIs of QuantiFi and MajikMoney before adding calculations or money helpers.

## Code expectations

- Keep accounting implementation under `src/core`.
- Reuse MajikMoney for every currency-bearing value and preserve exact minor units.
- Reuse QuantiFi for matching calculation APIs.
- Keep domain rules in their owning domains. Keep storage and application orchestration in their existing layers.
- Use strict TypeScript and avoid implicit `any`.
- Add JSDoc to every exported class, interface, type, enum, and function, and to every public or protected class method and constructor.
- Add tests for normal behavior, invalid values, limits, replay, and concurrency or persistence behavior where relevant.
- Keep the public export map deliberate. Update the relevant domain README, API Reference, and examples whenever a public API changes.

## Accounting and framework changes

A framework-related change must identify the exact source, edition, effective dates, jurisdiction, entity scope, limitations, and review status. Do not reproduce copyrighted standards text. Do not treat an authority link or metadata profile as proof that the source is current or that an accounting treatment is compliant.

Keep external judgments explicit. The SDK must not silently select rates, convert currencies, create accounting decisions, force a ledger balance, or mutate posted history.

## Verification

Run these commands from a clean checkout:

~~~bash
npm ci
npm run check
npm pack --dry-run
~~~

The package check includes JSDoc validation, TypeScript typechecking, Vitest, build, and packed-package verification. Environment-gated database and browser tests must be run separately. Follow the [Verification and Support Matrix](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) and record skipped suites honestly.

## Pull requests

Describe the problem, the change, the affected public APIs, tests actually run, documentation changes, compatibility impact, and known limitations. Use the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Keep one pull request focused on a coherent change.

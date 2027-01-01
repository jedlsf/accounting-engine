# Repository Instructions

These instructions apply to changes in this repository. The package is an independently consumable TypeScript accounting SDK.

## Architecture and ownership

- QuantiFi provides mathematical and financial calculations. Reuse its public APIs when their meaning matches.
- MajikMoney is the only money representation. Do not create another money class, currency abstraction, or implicit conversion.
- Accounting Engine owns accounting records, journals, posting invariants, ledgers, accounting subledgers in scope, period controls, and accounting reporting projections.
- Applications and adapters own authentication, authorization, trusted actor identity, tenancy, network access, credentials, physical storage, retention enforcement, and deployment operations.
- Tax law interpretation, tax calculations, returns, and filing remain outside this package. Budget plans, commitments, forecasts, and budget-versus-actual calculations belong to Budget Engine.
- Keep domain dependencies acyclic. Domains must not depend on the application client, persistence implementations, or higher-level utilities.

## Source layout

All runtime source belongs under `src/core/`:

- `common/` — shared low-level contracts and helpers.
- `domains/` — independently owned accounting capabilities.
- `persistence/` — provider-neutral contracts and opt-in storage providers.
- `utils/` — developer helpers composed from the supported APIs.
- `engine/` — the application-facing AccountingEngineClient.

The root public facades are `src/index.ts` and `src/accounting-engine.ts`. Add public exports intentionally through the existing barrels and package export map. Do not add individual domain package subpaths without an explicit architecture decision.

## Accounting integrity

- Use MajikMoney and exact minor-unit arithmetic for monetary values. Never use floating-point arithmetic for posted amounts.
- Require explicit entity, ledger book, accounting basis, period, currency, effective date, source, and policy context where relevant.
- Posted journals and General Ledger history are append-only. Correct them through explicit reversals or adjustments.
- Treat committed journals as authoritative history and the General Ledger as a rebuildable projection.
- Preserve source identity, version, fingerprint, timestamp, actor assertion, and lineage.
- Keep idempotency, optimistic concurrency, replay, and transaction boundaries explicit.
- Never infer accounting treatment, rates, framework eligibility, or legal rules from a locale, label, or account name.
- A balanced calculation or generated statement is not proof of standards compliance or audit assurance.

## TypeScript and developer experience

- Keep strict typing. Do not introduce implicit `any`, unsafe casts without a documented reason, or hidden type coercion.
- Every exported class, interface, type alias, enum, and exported function must have meaningful JSDoc.
- Every public or protected class constructor, method, getter, and setter must have JSDoc. Document public interface methods and their parameters and return behavior where useful.
- Add focused tests for successful cases, invalid inputs, boundaries, replay, conflicts, and failure behavior.
- Keep public APIs discoverable through the relevant domain README, API Reference, and Installation Guide.
- Use public package imports in examples. Do not teach consumers to import private source files.

## Package and verification rules

- Keep optional provider dependencies behind their own package entrypoints. The root and generic persistence entrypoint must not eagerly load optional provider SDKs.
- Keep tests, scripts, configuration, and contributor-only documents in the Git repository, but exclude development-only files from the npm tarball through the package allow-list.
- Before proposing a release, run `npm ci`, `npm run check`, and `npm pack --dry-run`. Record exactly which provider/browser/runtime suites were executed or skipped.
- Never claim tests, professional accounting review, authoritative framework activation, or production deployment certification unless evidence exists.

See [Project Overview](docs/PROJECT_OVERVIEW.md), [Contributing](CONTRIBUTING.md), [API Reference](API_REFERENCE.md), and [Verification and Support Matrix](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md).

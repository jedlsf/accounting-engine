## Summary

Describe the problem, the approach, and the result for users or the accounting domain.

## Related work

- Issue:
- Related PRs:
- Project phase:

## Change type

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor
- [ ] Security or correctness hardening
- [ ] Documentation
- [ ] Breaking change
- [ ] Dependency or build change

## Scope and ownership

- Which accounting domain owns the behavior?
- Which public contracts and modules does it depend on?
- Are peer-engine boundaries and one-way dependencies preserved?
- Are providers first-party opt-in modules or consumer-owned adapters?

## Accounting and source evidence

- [ ] Entity, book, accounting basis, period, currency, and as-of scope are explicit.
- [ ] Monetary values use MajikMoney and exact minor-unit arithmetic.
- [ ] Policy, rate, recognition, and classification decisions are explicit inputs.
- [ ] Source identity, version, fingerprint, timestamp, and lineage are preserved.
- [ ] Invalid, unsupported, incomplete, ambiguous, and stale inputs fail closed or remain visible.
- [ ] No workflow silently changes a source system, forces a balance, or mutates posted history.

Source authority and review status, if applicable:

## Public API

- [ ] Exported classes, interfaces, types, enums, and functions have meaningful JSDoc.
- [ ] Public/protected class methods and constructors have JSDoc.
- [ ] Public exports and package subpaths are deliberate.
- [ ] Examples use supported package imports.
- [ ] Domain README, API Reference, and installation examples are updated.
- [ ] Compatibility and migration notes are included where needed.

## Verification

Record commands actually run on the final PR head. Do not mark skipped suites as passed.

- [ ] `npm ci`
- [ ] `npm run check`
- [ ] `npm pack --dry-run`
- [ ] Packed consumer imports for all declared entrypoints
- [ ] Required provider/browser suites for changed behavior
- [ ] `git diff --check`

Results and environment:

## Security and operational impact

- [ ] Inputs and resource use are bounded.
- [ ] Secrets and sensitive data are absent from logs and fixtures.
- [ ] Authentication, authorization, tenant isolation, and provider responsibilities remain clear.
- [ ] Transaction, idempotency, concurrency, recovery, and migration behavior are documented where relevant.

## Documentation and rollout

- [ ] README
- [ ] API Reference and Installation Guide
- [ ] Project Overview
- [ ] Domain/provider documentation
- [ ] Changelog and migration guidance where relevant

Known limitations, follow-up work, and reviewer focus:

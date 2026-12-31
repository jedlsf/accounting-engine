## Summary

Describe the problem, the approach, and the user-visible or accounting-domain outcome.

## Related work

- Issue: #
- Related PRs:
- Roadmap milestone / wave:

## Change type

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor
- [ ] Security or correctness hardening
- [ ] Documentation
- [ ] Breaking change
- [ ] Dependency or build change

## Scope and ownership

- Which accounting domain owns the new behavior?
- Which existing public contracts or modules does it depend on?
- Are any peer engines involved? Confirm dependency direction and ownership.
- Are adapters first-party in-package opt-in modules, or consumer-owned custom adapters?
- Does the package root remain usable without optional provider/source SDKs?

## Accounting semantics and source authority

- [ ] Entity, book, accounting basis, period, currency, and as-of scope are explicit.
- [ ] Effective dates use inclusive-start / exclusive-end boundaries where applicable.
- [ ] Monetary values use MajikMoney and exact minor-unit arithmetic; no floating-point money arithmetic is introduced.
- [ ] Recognition, measurement, classification, rounding, and tolerances are explicit caller inputs or source-backed reviewed policy—not inferred from labels or locale.
- [ ] Source system, source ID/version, fingerprint, capture time, and lineage are preserved.
- [ ] Unsupported, incomplete, ambiguous, and out-of-scope cases fail closed or remain visible as exceptions.
- [ ] No workflow silently changes a source system, forces a balance, or posts an adjustment journal.

Authority/source reference (if relevant):
Effective date / jurisdiction / entity class:
Professional review required? If yes, identify the reviewer/status:

## Public API and package impact

- [ ] Public types and runtime behavior have complete JSDoc.
- [ ] Domain README and focused module exports are updated.
- [ ] Root facade and package subpath exports are intentional and curated.
- [ ] Optional dependencies are not added to mandatory core dependencies.
- [ ] Examples use public package imports rather than internal deep imports.
- [ ] Compatibility and migration notes are included when needed.

New or changed package subpaths:

Breaking changes and migration guidance:

## Verification

Record the actual commands and results from the final PR head. Do not check a box for a command that was not run.

- [ ] `npm ci`
- [ ] `npm run typecheck` (or the repository's equivalent)
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run check`
- [ ] Architecture / dependency-boundary tests
- [ ] `npm pack`
- [ ] Packed-tarball consumer test for root import
- [ ] Packed-tarball consumer test for each added/changed public subpath
- [ ] Adversarial tests for invalid input, resource limits, duplicates, replay, stale versions, partial history, and concurrency where applicable

Commands and outcomes:

```text
Paste exact commands and concise results here. Mark unrun checks as NOT RUN and explain why.
```

## Persistence, migration, and recovery

- [ ] Repository/aggregate versioning and immutable history are documented.
- [ ] Idempotency, optimistic concurrency, transaction boundaries, replay, and conflict behavior are covered.
- [ ] Durable-provider guarantees are tested against the actual database (not inferred from in-memory tests or interface conformance).
- [ ] Migration, backup, recovery, and rollback behavior is documented where applicable.
- [ ] In-memory behavior is clearly distinguished from durable persistence.

## Security, privacy, and operational risks

- [ ] Inputs are bounded and validated at trust boundaries.
- [ ] No secrets, tokens, credentials, or sensitive personal data are logged or added to fixtures.
- [ ] External SDKs/network access are isolated behind opt-in adapter boundaries.
- [ ] Access control, tenant isolation, data retention, and artifact sensitivity are addressed where applicable.
- [ ] Failure behavior is explicit and does not leave partial accounting writes.

Risks and mitigations:

## Documentation checklist

- [ ] README
- [ ] API Reference
- [ ] Domain README / module map
- [ ] CHECKLIST.md
- [ ] ROADMAP.md
- [ ] Implementation roadmap
- [ ] Architecture / domain map
- [ ] Architecture decision record, if a lasting design decision was made
- [ ] Examples and installation guidance

## Rollout and review

- Deployment or release notes:
- Rollback / recovery plan:
- Reviewer focus areas:
- Remaining limitations / follow-up PRs:

## Reviewer checklist

- [ ] Scope is a coherent vertical slice and does not introduce unrelated changes.
- [ ] The implementation follows domain ownership and one-way peer-engine dependencies.
- [ ] Accounting results are reproducible from explicit, versioned inputs and source lineage.
- [ ] No automatic fuzzy matching, forced balancing, hidden conversion, or unsupported accounting treatment has been introduced.
- [ ] Disclosure coverage, regulatory applicability, and audit assurance are not self-certified.
- [ ] Every stated verification result is evidenced on the final PR head.

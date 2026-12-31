# Wave H Implementation Plan — Durable Persistence Providers

**Status:** Planned; implementation tasks are not complete  
**Design:** [Wave H Durable Persistence Providers and Conformance](../specs/2026-12-31-wave-h-durable-persistence-provider-design.md)

## Phase 0 — baseline and compatibility

- [ ] Rebase from the latest `main` after Wave G PR #20.
- [ ] Capture the current public export map, repository contracts, supported Node matrix, and package verification behavior.
- [ ] Confirm the selected IndexedDB, SQLite, and PostgreSQL client APIs and exact supported versions before adding dependencies.
- [ ] Verify exact MajikMoney serialization/rehydration APIs and define versioned persistent encodings.
- [ ] Add the conventional `.github/workflows/ci.yml` Node matrix; preserve CodeQL separately.

## Phase 1 — shared provider foundation

- [ ] Define shared key, record, transaction, revision, and migration contracts without weakening `BaseAdapter`.
- [ ] Define namespace-aware logical schema and deterministic record serialization.
- [ ] Add ordered migration metadata, checksum calculation, lock acquisition, drift detection, and interrupted-run recovery.
- [ ] Add portable backup payload canonicalization, SHA-256 validation, staged restore, and recovery errors.
- [ ] Keep optional database clients out of required dependencies and generic entrypoints.

## Phase 2 — IndexedDB provider

- [ ] Implement database open/upgrade lifecycle, object stores, indexes, version migrations, and blocked/version-change handling.
- [ ] Implement atomic repository operations using one active readwrite transaction for all participating stores.
- [ ] Implement Journal, General Ledger, Period, Wave E, and Wave F persistence.
- [ ] Implement bounded indexed queries, deterministic ordering, generation-bound cursors, and safe transaction abort behavior.
- [ ] Add multi-connection/tab concurrency, quota, blocked-upgrade, transaction-abort, and restart tests.
- [ ] Export through `/persistence/indexeddb` only.

## Phase 3 — SQLite provider

- [ ] Select and pin the SQLite runtime/driver based on supported Node versions and installation constraints.
- [ ] Implement normalized schema, uniqueness constraints, indexes, foreign keys, and ordered checksummed migrations.
- [ ] Implement transaction-safe Journal, General Ledger, Period, Wave E, and Wave F repositories.
- [ ] Implement consistent backup/restore and bounded busy/locked retry behavior.
- [ ] Add separate-connection race, restart, rollback, migration, backup, restore, and corruption tests.
- [ ] Export through `/persistence/sqlite` only.

## Phase 4 — PostgreSQL provider

- [ ] Select and pin the PostgreSQL client API; keep one checked-out connection for each full transaction.
- [ ] Implement namespace-aware schema, database-enforced unique constraints, row/advisory locks, and ordered checksummed migrations.
- [ ] Implement transaction-safe Journal, General Ledger, Period, Wave E, and Wave F repositories.
- [ ] Implement bounded serialization/deadlock retry and consistent backup/restore integration.
- [ ] Add multi-connection race, serialization failure, deadlock retry, isolation, migration, backup, restore, and recovery tests.
- [ ] Export through `/persistence/postgresql` only.

## Phase 5 — shared conformance and packaging

- [ ] Extract a reusable conformance suite that accepts an adapter factory and cleanup lifecycle.
- [ ] Run identical accounting semantic tests against memory and all real providers; distinguish memory tests from durable-provider evidence.
- [ ] Add concurrent adapter-instance tests, failure injection, restart/recovery, and provider-specific test services.
- [ ] Extend packed-consumer validation to every provider subpath without importing optional clients from root.
- [ ] Verify package files, types, exports, optional dependencies, and installation guides.
- [ ] Run `npm ci`, `npm run check`, provider integration suites, and packed-consumer checks on the final commit.
- [ ] Record exact runtime/provider versions and CI run URLs.

## Phase 6 — documentation and acceptance

- [ ] Publish each provider's configuration, lifecycle, migration, backup, restore, diagnostics, and recovery guide.
- [ ] Update API Reference, persistence README, README, ADRs, architecture map, roadmap, checklist, and AGENTS guidance.
- [ ] Verify claims against actual passing conformance output; leave incomplete provider capabilities explicitly unsupported.
- [ ] Record security review and migration compatibility notes before release.

## Consolidated PR acceptance checklist

- [ ] All three provider implementations are included or the PR is explicitly re-scoped before implementation; no partial provider is presented as fully supported.
- [ ] Journal posting/reversal and period enforcement are atomic at the real provider boundary.
- [ ] Cross-instance idempotency, optimistic writes, cursor stability, and projection rebuild semantics pass.
- [ ] Wave E/F snapshot persistence passes sequential/replay/conflict/rollback tests.
- [ ] Migrations are checksummed and concurrency-safe; backup and restore are verified against corruption and restart.
- [ ] Optional provider dependencies remain isolated from root imports.
- [ ] CI, CodeQL, full tests, build, and packed-consumer imports pass on final head.
- [ ] Documentation contains no unsupported durability or production-readiness claims.

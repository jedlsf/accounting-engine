# Wave H Implementation Plan — Durable Persistence Providers

**Status:** In progress; this PR introduces the first SQLite snapshot-storage foundation. Full accounting repositories and provider conformance remain open.  
**Design:** [Wave H Durable Persistence Providers and Conformance](../specs/2026-12-31-wave-h-durable-persistence-provider-design.md)

## Phase 0 — baseline and compatibility

- [x] Rebase from the latest `main` after merged Wave H planning PR #21.
- [x] Capture the current public export map, repository contracts, supported Node matrix, and package verification behavior.
- [ ] Confirm concrete IndexedDB, SQLite, and PostgreSQL client packages and exact supported versions before adding dependencies; this PR defines a driver-neutral SQLite connection boundary without adding a native client dependency.
- [x] Verify MajikMoney's public `toJSON()` / `parseFromJSON()` contract and preserve exact minor-unit string serialization.
- [ ] Add CI workflows. CI is intentionally deferred; maintainers run manual local verification.

## Phase 1 — shared provider foundation

- [x] Define the initial async SQLite connection/transaction boundary without weakening `BaseAdapter`.
- [x] Define a namespace-aware snapshot schema and JSON codec with exact MajikMoney rehydration.
- [x] Add ordered snapshot-schema migration metadata, SHA-256 checksums, IMMEDIATE transaction locking, and migration checksum-drift detection.
- [ ] Add portable backup payload canonicalization, SHA-256 validation, staged restore, and recovery errors.
- [x] Keep optional SQLite clients out of required dependencies and keep the provider out of generic entrypoints.

## Phase 2 — IndexedDB provider

- [ ] Implement database open/upgrade lifecycle, object stores, indexes, version migrations, and blocked/version-change handling.
- [ ] Implement atomic repository operations using one active readwrite transaction for all participating stores.
- [ ] Implement Journal, General Ledger, Period, Wave E, and Wave F persistence.
- [ ] Implement bounded indexed queries, deterministic ordering, generation-bound cursors, and safe transaction abort behavior.
- [ ] Add multi-connection/tab concurrency, quota, blocked-upgrade, transaction-abort, and restart tests.
- [ ] Export through `/persistence/indexeddb` only.

## Phase 3 — SQLite provider

- [ ] Select and pin a concrete SQLite runtime/driver based on supported Node versions and installation constraints; this PR provides only the injectable connection contract.
- [x] Implement the initial namespace-aware snapshot schema, primary-key uniqueness, latest-version index, and ordered checksummed snapshot migration.
- [ ] Implement transaction-safe Journal, General Ledger, and Period repositories; this PR only implements Wave E/F snapshot storage.
- [ ] Implement consistent backup/restore and bounded busy/locked retry behavior.
- [ ] Add real separate-connection race, restart, migration, backup, restore, and corruption tests; this PR adds unit coverage using a transactional fake only.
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
- [ ] Run `npm ci`, `npm run check`, provider integration suites, and packed-consumer checks manually on the final commit. CI workflows are intentionally out of scope.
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
- [ ] Manual full tests, typecheck, build, and packed-consumer imports pass on final head. No new CI workflows are required for this wave.
- [ ] Documentation contains no unsupported durability or production-readiness claims.

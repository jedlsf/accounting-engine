# Wave H — Durable Persistence Providers and Conformance

**Status:** Active design specification. SQLite plus backup/restore are merged; the current consolidated IndexedDB provider PR implements the required accounting repositories and namespace backup/restore. PostgreSQL and full provider conformance remain open.  
**Baseline:** Wave G PR #20 merged to `main` on 31 December 2026  
**Repository:** `jedlsf/accounting-engine`

## 1. Objective

Move Accounting Engine from a provider-extensible, process-local default to first-party durable persistence implementations with verified transaction, concurrency, migration, backup, and recovery behavior.

Wave G remains the architectural foundation. `BaseAdapter<TConfiguration>` is the common provider extension point; provider implementations must retain the accounting-specific repository semantics and must not flatten journal history, posting, reversals, period controls, or ledger projection into generic CRUD.

## 2. First-party providers

Wave H targets three opt-in provider modules:

| Provider | Runtime/use case | Required boundary |
| --- | --- | --- |
| IndexedDB | Browser and worker applications | Native read/write transactions spanning the required object stores; independent tabs/contexts must observe conflict-safe behavior |
| SQLite | Embedded and local Node deployments | Provider-native write transactions, uniqueness constraints, revision checks, migrations, and consistent database backup |
| PostgreSQL | Server and managed relational deployments | Connection-scoped transactions, database-enforced uniqueness/locking, bounded serialization retry, and migration locking |

IndexedDB uses the browser/worker Web Platform API and does not add a runtime package dependency; `fake-indexeddb` is used only as a development test harness. SQLite uses Node's built-in `node:sqlite`. Provider-specific runtime modules remain isolated; no provider SDK may become a mandatory core dependency.

### Not first-party in this wave

Supabase, AWS, GCP, Firebase, MongoDB, and other hosted or document providers remain consumer-owned extensions of `BaseAdapter` unless a separate concrete module is explicitly implemented and conformance-tested. A PostgreSQL adapter does not automatically establish Supabase support; the selected Supabase connection mode must demonstrably preserve the same transaction and concurrency contract.

## 3. Public module layout

Target source organization:

```text
src/core/persistence/
  providers/
    indexeddb/
      adapter.ts
      driver.ts
      schema.ts
      migrations/
      README.md
    sqlite/
      adapter.ts
      driver.ts
      schema.ts
      migrations/
      README.md
    postgresql/
      adapter.ts
      driver.ts
      schema.ts
      migrations/
      README.md
  conformance/
    contract.ts
    shared/
    providers/
```

Target package entrypoints:

- `@thezelijah/accounting-engine/persistence/indexeddb`
- `@thezelijah/accounting-engine/persistence/sqlite`
- `@thezelijah/accounting-engine/persistence/postgresql`

The package root and `@thezelijah/accounting-engine/persistence` must remain usable without loading a browser runtime, SQLite client, PostgreSQL client, or any other optional provider dependency. Provider entrypoints expose only the appropriate adapter, typed options, and provider-owned helpers.

## 4. Complete accounting repository surface

Each first-party adapter must implement:

1. `JournalRepository`: initial draft creation, optimistic immutable workflow snapshots, current journal reads, bounded deterministic queries, book history revisions, atomic posting batches, idempotent replay, payload conflict detection, and atomic original-journal reversal state updates.
2. `GeneralLedgerRepository`: unique journal-line projection rows, idempotent projection append, bounded stable activity queries, projection revisions, and revision-guarded full-book replacement/rebuild.
3. `AccountingPeriodRepository`: versioned controls, close checklists, adjustment authorizations, and recurring schedules with optimistic snapshot updates.
4. Wave E reporting repositories exposed through `BaseSnapshotRepository`.
5. Wave F jurisdiction/pack repositories exposed through `BaseSnapshotRepository`.

A provider must not claim full `AccountingStore` support when it supplies only snapshot storage. Any explicitly partial adapter must make unsupported surfaces visible at construction/type level and must fail closed rather than substituting a separate in-memory repository unnoticed.

## 5. Transaction and consistency invariants

### Journal posting

The atomic commit must include all posted journal snapshots, all reversed-original journal snapshots, the posting-batch idempotency record, and the book-scoped journal-history revision. A failure at any step leaves all of them unchanged.

The uniqueness key is `(ledgerBookId, idempotencyKey)`. Replaying the same canonical request returns the prior committed result. Reusing the key with a different fingerprint or payload returns a typed conflict. A process-local mutex is not sufficient.

Period authorization, close-checklist, and hard-close checks must be evaluated inside the same provider transaction/serialization boundary that commits the posting. A preflight read outside the transaction cannot authorize the write.

### General Ledger

Projection rows are unique by `(bookId, journalId, journalLineId)`. Projection batch replay is keyed by book and batch identity and must reject changed payloads. Projection replacement checks both the source journal-history revision and expected projection revision atomically.

Projection rebuild remains derived work; it must never rewrite or mutate source journals.

### Immutable snapshots

Wave E/F snapshots preserve sequential versions, exact replay, conflict rejection, detached immutable reads, and rollback on failure. The implementation behind `PersistenceSnapshotStorageDriver.transaction` must guarantee atomic read/latest/insert across independent connections/instances.

### Query and cursor behavior

All repository queries remain bounded and deterministic. Cursors are bound to the canonical filter and the relevant repository generation/revision. Mutations that invalidate a cursor must cause explicit stale-cursor rejection, not duplicate, skipped, or mixed-generation pages.

## 6. Provider-specific requirements

### IndexedDB

- Use object-store keys and indexes that encode namespace, book, aggregate identity, version, and idempotency uniqueness.
- Place all dependent reads and writes in one active IndexedDB transaction.
- Do not await unrelated network, filesystem, or arbitrary application work while a transaction is active; transaction lifetime must remain valid.
- Verify behavior across multiple database connections/tabs, transaction abort, version-change handling, blocked upgrades, quota/storage failures, and worker contexts.
- Define explicit database upgrade migrations and close/connection lifecycle behavior.

### SQLite

- Use parameterized statements and schema-level primary/unique indexes for all idempotency and source identity constraints.
- Use provider-native transaction modes/locking that serialize competing writers and make compare-and-swap revision checks atomic.
- Define busy/locked retry limits, WAL/journal-mode expectations where supported, foreign-key enforcement, and safe connection lifecycle.
- Back up through a consistent SQLite snapshot/backup mechanism; do not copy a live database file blindly.

### PostgreSQL

- Acquire and use one checked-out connection for the complete transaction; do not issue transaction statements through a pool abstraction that may route statements to different connections.
- Enforce uniqueness and referential constraints in PostgreSQL itself. Use explicit row/advisory locks or an appropriate isolation level for aggregate revision and posting invariants.
- Retry serialization/deadlock failures only when the whole transaction is safe to retry, with a bounded policy; never retry a partially committed logical operation.
- Use parameterized SQL, bounded query plans, and migration locks/checksums.
- Create backups from a consistent database snapshot using the selected operationally supported method; document that provider-level backup responsibility may remain with the deployment operator.

## 7. Serialization and security

- Preserve MajikMoney currency identity and exact minor units. Store an explicit versioned representation and rehydrate through supported MajikMoney factories; never use floating-point amounts.
- Keep branded IDs as their exact canonical string representation.
- Validate stored records when reading them back from an untrusted or externally modifiable database. Corruption and incompatible schema versions must fail closed.
- Scope every query and unique key by the adapter namespace/tenant where applicable.
- Parameterize SQL; validate IndexedDB key components; enforce existing payload, collection, and page-size limits.
- Do not include credentials, connection strings, SQL parameter values, provider clients, or secret-bearing URLs in descriptors, health results, thrown metadata, or logs.
- Do not silently fall back to memory after a connection, migration, quota, transaction, or restore failure.

## 8. Migrations, backup, and restore

- Migrations are ordered and immutable once released, carry stable identifiers and SHA-256 checksums, and are serialized across independent adapter instances.
- A migration runner detects version gaps and checksum drift before applying changes. Each migration is transactional where the provider supports it and safely retryable after interruption.
- Backup creation represents one consistent provider snapshot, includes provider/schema/namespace metadata, and computes a SHA-256 checksum over canonical payload bytes.
- Restore validates the full envelope, payload checksum, namespace policy, schema compatibility, resource bounds, and all stored records before exposing recovered data.
- Restore is atomic or performed into an isolated staging namespace/database that is switched into service only after successful verification.

## 9. Conformance evidence

One reusable conformance suite must run against each real provider. At minimum it covers:

- Two or more independently constructed adapters/connections racing on the same book and idempotency key.
- Atomic posting, reversal pairs, close-policy enforcement, and all-or-nothing failure injection.
- Identical replay and changed-payload conflict, batch identity reuse, and optimistic version conflicts.
- Multi-instance read-after-write visibility and isolation.
- Deterministic bounded pagination and stale cursor rejection after a relevant mutation.
- Duplicate/missing/orphan ledger rows, revision races, projection append/replay, and full rebuild replacement.
- Snapshot sequence, exact replay, conflicting replay, detached reads, and rollback.
- Concurrent migrations, version-gap rejection, checksum drift rejection, interrupted migration recovery.
- Consistent backup, payload tampering, checksum rejection, restore, and restart/read-back verification.
- Resource bounds, malformed storage records, connection loss, transaction abort, disk/quota exhaustion, and safe error behavior.

Mocks and the in-memory adapter remain valuable for fast unit tests but cannot satisfy provider conformance. CI must report provider/runtime versions and preserve the exact commands and results.

## 10. CI, documentation, and release gates

- Restore conventional Node-matrix CI for clean install, typecheck, full tests, build, and packed consumer checks; keep CodeQL as a separate workflow.
- Add browser-capable IndexedDB tests and real SQLite/PostgreSQL integration jobs using isolated test databases/services.
- Add provider-specific installation, configuration, lifecycle, migration, backup, restore, observability, and recovery guides.
- Add each provider subpath to packed-tarball consumer checks while verifying unrelated optional modules are not loaded.
- Keep the roadmap, checklist, implementation roadmap, API reference, provider READMEs, and package exports aligned.
- Record exact passing CI run URLs on the final PR head. Local verification must be recorded separately from CI.
- Do not describe any provider as production-ready until its own conformance and operational recovery evidence is complete.

## 11. Exit criteria

Wave H is complete only when all three first-party providers implement the declared repository surface, their real-provider conformance suites pass, optional package boundaries are verified from a packed consumer, migration/backup/restore/recovery guides are published, and capability declarations match observed behavior. Any provider not meeting those criteria remains explicitly experimental or unsupported.

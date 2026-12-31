# SQLite persistence foundation

> Status: Initial Wave H provider slice. This module supplies an async SQLite connection contract, checksummed snapshot schema migration, exact MajikMoney JSON codec, and Wave E/F snapshot storage driver. It is **not yet** a complete `SQLiteAdapter` or durable `AccountingStore` provider.

## Design

The module follows the modular storage organization used by Majik Signature Client: one reusable database/transaction boundary, provider-owned schema and migrations, a shared snapshot driver, and domain repository adapters added separately as transaction semantics are implemented.

The core persistence barrel does not import this module. Import it explicitly:

```ts
import {
  SQLitePersistenceSnapshotStorageDriver,
  type SQLiteDatabase,
} from "@thezelijah/accounting-engine/persistence/sqlite";
```

The application supplies a `SQLiteDatabase` implementation for its selected SQLite runtime. This PR does not select or add a native SQLite package.

## Database contract

`SQLiteDatabase.transaction(callback, { mode: "immediate" })` must:

1. Use one physical database connection for the entire callback.
2. Start a provider-native `BEGIN IMMEDIATE` transaction or equivalent.
3. Commit only after the callback resolves; roll back when it rejects.
4. Never use only a process-local JavaScript mutex for cross-connection safety.

The caller owns connection pooling, busy timeout/retry policy, file location, and shutdown lifecycle.

## Snapshot storage

`SQLitePersistenceSnapshotStorageDriver` implements `PersistenceSnapshotStorageDriver`, so `BaseSnapshotRepository<T>` can persist Wave E reporting snapshots and Wave F jurisdiction/pack snapshots.

Records are keyed by `(namespace, collection, snapshot_id, version)`. The schema enforces primary-key uniqueness and indexes latest-version reads. Read/latest/insert operations execute in one IMMEDIATE transaction. Sequential versions, exact replay, conflict behavior, cloning, and immutable results remain owned by `BaseSnapshotRepository`.

Migrations are ordered, checksummed, and recorded in `accounting_engine_schema_migrations`. An existing version with a different identifier or checksum fails closed.

## Monetary serialization

MajikMoney's public `toJSON()` stores currency code and an exact minor-unit string. The codec rehydrates through `MajikMoney.parseFromJSON()`. No monetary amount is converted to a floating-point number. Malformed currency data, JSON, excessive nesting, and payloads over 2 MiB are rejected.

## Explicit limitations

This slice does not implement:

- `JournalRepository`, `GeneralLedgerRepository`, or `AccountingPeriodRepository` over SQLite;
- a composite `SQLiteAdapter extends BaseAdapter`;
- provider backup/restore, WAL management, busy/locked retry policy, or operational recovery;
- a concrete native SQLite client or worker transport;
- real-provider integration/concurrency tests.

Do not set full-provider durability, atomicity, or cross-process capability flags from this snapshot driver alone. The next SQLite slice must implement the accounting repositories using provider-native transactions and then run the shared conformance suite against a real SQLite database.

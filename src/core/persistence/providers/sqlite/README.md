# SQLite persistence provider

> Status: SQLite now has a first-party SQLiteAdapter for Journal, General Ledger, and Accounting Period repositories, plus Phase E/F snapshot repositories. It includes namespace-scoped logical backup and checksum-verified atomic restore. Full independent-connection and provider-conformance evidence remains outstanding; this is not a production-readiness certification.

## Design and import boundary

The module follows the modular storage organization used by Majik Signature Client: a reusable database/transaction boundary, provider-owned schema and migrations, a shared snapshot driver, and accounting-specific repositories that preserve domain transaction semantics.

Import it explicitly. The package root and generic /persistence entrypoint do not eagerly load Node's SQLite module:

~~~ts
import { createAccountingStore } from "@thezelijah/accounting-engine";
import {
  SQLiteAdapter,
  openNodeSQLiteDatabase,
} from "@thezelijah/accounting-engine/persistence/sqlite";

const database = await openNodeSQLiteDatabase("./accounting.sqlite");
const adapter = new SQLiteAdapter(database, {
  namespace: "tenant-a",
  durable: true,
  crossProcessConcurrency: true,
  closeDatabaseOnClose: true,
});
const store = createAccountingStore({ adapter });

await adapter.initialize();
~~~

Set durable: true only for a persistent file-backed database, not :memory:. Set crossProcessConcurrency: true only when the supplied implementation uses SQLite-native transaction locks against the shared database. The first-party Node wrapper uses native BEGIN IMMEDIATE transactions.

The database is application-owned by default. Use closeDatabaseOnClose: true only when the adapter owns the connection and should close it from adapter.close().

## Node.js runtime

openNodeSQLiteDatabase(location, options?) dynamically imports Node's built-in node:sqlite and wraps DatabaseSync in the asynchronous SQLiteDatabase contract. No native npm dependency is added.

- Node 22.5 through 22.12 requires starting Node with --experimental-sqlite.
- Node 22.13 and later supported releases do not require that flag.
- File-backed databases use WAL mode by default; :memory: remains ephemeral.
- busyTimeoutMs defaults to 5,000 ms and is bounded to 0–120,000 ms.
- journalMode can be configured with a supported SQLite journal mode.

The wrapper serializes access to one DatabaseSync connection so asynchronous transaction callbacks cannot interleave operations on that connection. Connections opened through the helper for the same resolved file path also share an in-process queue to avoid synchronous busy waits blocking another callback on the event loop. SQLite's native locking remains the cross-process authority. No busy/locked retry or automatic retry policy is implemented.

## Database and transaction contract

Custom SQLiteDatabase implementations must:

1. Use one physical database connection for the entire transaction callback.
2. Map immediate to native BEGIN IMMEDIATE or an equivalent provider-native write lock.
3. Commit only after the callback resolves and roll back when it rejects.
4. Keep transaction operations on the callback's supplied SQLiteTransaction.
5. Never use only a process-local JavaScript mutex for cross-connection safety.

The caller owns connection pooling, file location, credential policy, and shutdown lifecycle.

## Accounting repositories

SQLiteAdapter extends BaseAdapter and supplies:

- journals: immutable journal snapshots, optimistic workflow appends, revision-bound bounded queries, atomic posting batches, book-scoped idempotency, reversal updates, and period-policy checks in the posting transaction.
- generalLedger: immutable source-line postings, idempotent projection batches, account/period/date/dimension filters, revision-bound cursors, and atomic whole-book projection replacement guarded by source and projection revisions.
- periods: versioned period controls, close checklists, adjustment authorizations, and recurring schedule snapshots with validation and optimistic version protection.
- reporting and jurisdictionPacks: reusable Phase E/F snapshot repositories backed by the shared SQLite snapshot driver.

Journal history and General Ledger projection remain separate transactions by design. The projection can be retried or rebuilt from committed journal history; the adapter does not create a distributed transaction across the two operations.

## Schema and migrations

Migrations are ordered, checksummed, and recorded in accounting_engine_schema_migrations. The current schema versions are:

- v1: namespace-scoped immutable Phase E/F snapshot storage.
- v2: accounting domain snapshots, revisions, idempotency records, General Ledger postings, and dimension indexes.

An existing version with a different migration ID or checksum fails closed. Each migration is applied under a native IMMEDIATE transaction.

## Monetary serialization

MajikMoney is encoded explicitly using canonical integer minor-unit strings and its currency code, then rehydrated through MajikMoney.parseFromJSON(). No amount is converted to a floating-point number. Malformed currency data, malformed JSON, excessive nesting, unsupported values, and payloads over 2 MiB are rejected.

## Backup and restore

The adapter exposes the BaseAdapter lifecycle methods:

~~~ts
const backup = await adapter.createBackup();

// Persist the backup object in an operator-controlled secure location.
// Restore it into another SQLite database configured for the same namespace.
await recoveryAdapter.restoreBackup(backup);
~~~

The backup is a **logical, namespace-scoped export**, not a byte-for-byte database-file copy. It captures the namespace's immutable snapshots, journal/period domain snapshots, revisions, idempotency records, General Ledger postings and dimensions, together with the installed migration identifiers and checksums. All rows are read inside one SQLite read transaction.

The portable PersistenceBackup envelope carries a canonical-payload SHA-256 digest. The digest detects payload corruption or modification but is not a digital signature or proof of who created the backup; authenticity and access control remain operational responsibilities. Restore validates the envelope, exact namespace, payload structure, embedded snapshot JSON, installed migration checksums, schema version, 64 MiB payload ceiling and 250,000-row ceiling before opening a write transaction. It then replaces only the target namespace in one native IMMEDIATE transaction. Other namespaces and the database-wide migration ledger are preserved; a failed restore rolls back the namespace replacement.

Restore currently requires the backup schema version to exactly match the installed SQLite provider schema. No cross-version schema conversion is implied. The logical backup does not include raw database-file settings, WAL files, credentials, external report files, or application configuration. Keep backups in access-controlled storage and encrypt them at rest/in transit according to the deployment's data classification. The library does not upload or retain backup files.

## Shared provider conformance tests

The shared contract in `tests/conformance/persistence-provider-conformance.ts` is registered against two independent SQLite connections to the same temporary file-backed database. It checks cross-connection idempotent posting, exact MajikMoney values, changed-request conflicts, stale ledger cursors, source-history-guarded rebuilds, atomic reversal commits (including the original journal's reversed state), reversal ledger rows, immutable Phase E snapshot replay/conflicts, and period-close policy enforcement.

The SQLite backup/restore test already injects a database trigger failure after namespace replacement begins and verifies rollback. The integration suite also injects a failure after the first statement of a later migration, verifies that migration version rolls back, closes and reopens the file-backed database, and applies the corrected same-version migration idempotently. This verifies controlled migration-error recovery, not recovery from an unexpected process or machine crash. Multi-process contention and deployment-specific durability remain unproven.

## Explicit limitations

This provider does not currently implement:

- raw database-file backup, WAL-file copying, automatic scheduling, remote storage, or backup encryption;
- busy/locked retry, automatic retry, or connection-pool management;
- a shared distributed transaction across SQLite, IndexedDB, PostgreSQL, or consumer-owned providers;
- full independent-connection / multi-process conformance evidence for all repository operations.

Real-database integration tests are included for Node runtimes where `node:sqlite` is available. The migration-recovery test requires no external service but does require that runtime binding. These tests must still be run on the supported Node matrix and supplemented by the full adapter conformance suite before the provider is described as production-ready. The repository's standard checks remain manually run; this change does not add CI workflows.

## Public exports

The opt-in /persistence/sqlite entrypoint exports SQLiteAdapter, repository classes, SQLiteDatabase / SQLiteTransaction, NodeSQLiteDatabase, openNodeSQLiteDatabase, migration and backup utilities, schema constants, snapshot serialization, and SQLitePersistenceSnapshotStorageDriver.

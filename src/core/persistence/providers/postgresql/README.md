# PostgreSQL persistence provider

> Status: First-party PostgreSQL repositories, serializable connection-scoped transactions, checksummed migrations, and namespace backup/restore are implemented in this branch. The opt-in real-PostgreSQL integration suite requires an external PostgreSQL database. Independent-pool contention, crash recovery, and deployment-specific durability remain subject to manual conformance; this provider is not production-readiness certified.

> Package subpath: `@thezelijah/accounting-engine/persistence/postgresql`

## Import boundary and optional client

The PostgreSQL provider is isolated behind the opt-in package subpath. The package root and provider-neutral `/persistence` entrypoint do not import or bundle the `pg` client.

Install a PostgreSQL client in the application:

```powershell
npm install pg
```

Wrap the application's `pg.Pool` in the provider's structural pool contract:

```ts
import { Pool } from "pg";
import { createAccountingStore } from "@thezelijah/accounting-engine";
import {
  PostgreSQLAdapter,
  PostgreSQLDatabase,
} from "@thezelijah/accounting-engine/persistence/postgresql";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
});

const database = new PostgreSQLDatabase(pool, {
  maxTransactionRetries: 3,
  retryDelayMs: 10,
});

const adapter = new PostgreSQLAdapter(database, {
  namespace: "tenant-a",
  // Keep these false until the deployment's durability and concurrency posture
  // has been independently verified.
  durable: false,
  crossProcessConcurrency: false,
  closeDatabaseOnClose: true,
});

const store = createAccountingStore({ adapter });
await adapter.initialize();
```

The provider accepts a structural `PostgreSQLPool` and checked-out client interface. It does not require a direct runtime dependency on `pg`, and other clients can be used when their pool/connection behavior satisfies that contract. A checked-out client must pin all statements for one transaction to the same physical connection; `release()` must return it to the pool.

## Transaction and concurrency model

- Accounting writes use PostgreSQL `SERIALIZABLE` transactions.
- Read-only operations and namespace backup use `REPEATABLE READ READ ONLY` transactions.
- Every transaction callback is pinned to one checked-out client for its full BEGIN/COMMIT/ROLLBACK lifetime.
- Serialization failures (`40001`), deadlocks (`40P01`), and unique-key races (`23505`) are retried with a bounded retry count. Callbacks can therefore run more than once and must contain database operations only; do not perform network calls, publish messages, or other external side effects inside a provider transaction.
- Native unique constraints remain the final idempotency guard. Journal posting, reversal, and period-policy reads/writes remain in the same serializable transaction.
- Schema migrations are serialized with a PostgreSQL transaction-scoped advisory lock and database-enforced migration-ledger constraints.

The query layer compiles the provider repositories' positional `?` placeholders into PostgreSQL `$1`, `$2`, … parameters while preserving single/double-quoted text, dollar-quoted bodies, and SQL comments. Applications should use bound values, not interpolate untrusted data into SQL strings.

## Schema and migrations

The provider creates tables with the `accounting_engine_` prefix in the connection's active PostgreSQL schema. Rows are partitioned logically by the required namespace column; namespaces are not PostgreSQL schemas and do not replace database roles, grants, or row-level security.

The checksummed migration ledger currently contains:

- v1: immutable Phase E/F snapshot storage.
- v2: accounting domain snapshots, revisions, posting idempotency records, General Ledger postings, and dimension indexes.

An existing migration version with a different identifier or checksum fails closed. Migrations are applied in one serializable transaction under a transaction-scoped advisory lock.

## Repository behavior

The adapter extends `BaseAdapter` and provides:

- **Journal:** immutable draft/workflow snapshots, bounded deterministic queries, revision-bound cursors, book-scoped idempotency, atomic posting/reversal commits, and period-policy checks within the commit transaction.
- **General Ledger:** immutable journal-derived postings, idempotent projection append, bounded activity queries, revision-bound cursors, and atomic whole-book projection replacement guarded by source-history and projection revisions.
- **Accounting periods:** versioned controls, close checklists, adjustment authorizations, and recurring journal schedules with optimistic version protection.
- **Phase E/F snapshots:** shared immutable reporting and jurisdiction/pack snapshot repositories using the same PostgreSQL transaction driver.

Journal history remains authoritative. General Ledger is a rebuildable projection and is not updated as part of a distributed transaction with journal posting; the consumer retries projection or rebuilds it from committed journal history.

Queries are bounded to 500 records per page (100 by default). Oversized scans fail rather than returning silent partial results. Cursors are bound to canonical filters and repository revisions.

## Monetary serialization

The provider uses the same bounded immutable JSON format as the other first-party providers. `MajikMoney` values are encoded explicitly as currency code plus canonical integer minor-unit strings, then rehydrated through `MajikMoney.parseFromJSON()`. Monetary values are not converted to floating point. Individual snapshots are limited to 2 MiB and nesting depth 64.

## Backup and restore

`PostgreSQLAdapter` exposes the standard lifecycle methods:

```ts
const backup = await adapter.createBackup();

// Store the returned logical backup in an operator-controlled secure location.
// Restore through an adapter connected to the destination database and the
// exact same namespace/schema version.
await recoveryAdapter.restoreBackup(backup);
```

The backup is a logical namespace export, not a physical PostgreSQL base backup, WAL archive, or point-in-time recovery mechanism. It includes the namespace's Phase E/F snapshots, journal/period snapshots, revisions, idempotency records, General Ledger postings and dimensions, and migration metadata. All export rows are read inside one repeatable-read transaction. The payload is bounded to 64 MiB and 250,000 rows.

A canonical-payload SHA-256 digest detects accidental corruption or modification; it is not a signature and does not authenticate the backup source. Restore validates the envelope, exact namespace, schema and migration history, row structures, embedded snapshot JSON, payload limits and checksum before replacing the target namespace in one serializable transaction. Other namespaces and the migration ledger are preserved. Restore requires the exact installed schema version; there is no implicit migration of backup payloads between versions.

The library does not encrypt, upload, schedule, or retain backups. Operators remain responsible for backup destination security, encryption at rest/in transit, access control, retention, WAL/PITR strategy, and tested disaster-recovery procedures.

## Integration tests

The normal test suite always runs the PostgreSQL driver tests. Real-database integration tests are opt-in and are skipped unless both the `pg` client and `ACCOUNTING_ENGINE_POSTGRES_URL` are available.

For local/manual integration testing:

```powershell
npm install --no-save --no-package-lock pg
$env:ACCOUNTING_ENGINE_POSTGRES_URL = "postgres://user:password@localhost:5432/accounting_test"
npm run test -- tests/unit/postgresql-accounting-adapter.test.ts
```

The namespace backup/restore integration test uses a second isolated PostgreSQL database and additionally requires `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`. Do not point test connection strings at production databases; the suite creates and mutates provider tables and tenant records.

The opt-in PostgreSQL adapter tests cover migration initialization, exact MajikMoney persistence, independent-pool idempotent posting, period-close enforcement, and namespace backup/restore. They also inject a trigger failure after namespace deletion begins and verify the SERIALIZABLE restore transaction preserves the destination's previous data. The migration-recovery test creates an isolated schema, injects invalid DDL after a prior migration statement, verifies the entire PostgreSQL migration transaction rolls back, reconnects with a fresh pool, and applies the corrected migration plan idempotently. The configured test role must be permitted to create and drop schemas.

The shared contract in `tests/conformance/persistence-provider-conformance.ts` is registered against two independent PostgreSQL pools when `ACCOUNTING_ENGINE_POSTGRES_URL` and the application-installed `pg` client are available. It verifies cross-pool idempotent posting, exact money, changed-request conflict, stale cursors, source-history-guarded rebuilds, atomic reversal and original-journal status updates, reversal ledger rows, Phase E snapshot replay/conflict/versioning, and period-close enforcement. The interrupted-migration/retry case is a separate opt-in real-PostgreSQL integration test. These tests do not establish the complete provider conformance matrix or production readiness. Run them against the exact PostgreSQL major version, extensions, pool configuration, isolation policy, and managed-service configuration intended for deployment. A skipped environment-gated suite is not passing evidence.

The shared suite is part of the normal Vitest collection but its PostgreSQL cases are skipped unless the real-server environment is configured. The PostgreSQL adapter restore-failure regression additionally requires `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL` to point to a separate test database. The migration-recovery test uses `ACCOUNTING_ENGINE_POSTGRES_URL` and creates/drops an isolated schema in that database; grant schema DDL privileges to the test role.

## Explicit limitations

This provider does not currently certify:

- deployment-specific durability, replication, failover, point-in-time recovery, or backup retention;
- multi-process/pool contention and crash/restart behavior across the complete repository surface;
- managed-provider compatibility beyond the documented structural pool contract;
- Supabase, Neon, AWS, GCP, Firebase, or other hosted-service features beyond ordinary PostgreSQL connectivity;
- production readiness or an external assurance/compliance outcome.

Keep `durable` and `crossProcessConcurrency` false until the actual deployment passes the relevant recovery and independent-pool conformance checks. Interface compatibility and a passing in-memory driver test are not provider conformance evidence.

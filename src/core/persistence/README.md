# Persistence Adapter

> Status: Provider-neutral repositories and the default in-memory adapter are implemented. Opt-in SQLite, IndexedDB, and PostgreSQL AccountingPersistenceAdapters implement Journal, General Ledger, Period, and Phase E/F snapshot persistence and checksummed namespace-scoped logical backup/atomic restore. Complete independent-connection, recovery, and provider-conformance evidence remains outstanding.
> Package subpath: `@thezelijah/accounting-engine/persistence`

## Purpose and ownership

Persistence defines provider-neutral storage ports for Accounting Engine records and read models. First-party provider adapters are maintained in this repository/package as opt-in subpaths; no separate official first-party adapter packages are intended by default. Consumer-owned custom adapters remain supported. The package does not bundle a mandatory database client. First-party SQLite and IndexedDB implementations use their runtime-native database APIs; PostgreSQL accepts an application-injected pool and keeps the `pg` client optional.

The package includes a default in-memory adapter. It is intentionally process-local and instance-scoped; it is not a durable database. First-party SQLite, IndexedDB, and PostgreSQL adapters are available through opt-in provider subpaths. Each implements the required Journal, General Ledger, and Period repositories plus Phase E/F snapshot repositories, with namespace-scoped logical backup and checksum-verified atomic restore. None is certified by the complete durable-provider conformance suite.

## Current coverage and expansion target

The public `AccountingPersistenceAdapter` requires `journals`, `generalLedger`, and `periods`, and may optionally provide `reporting` and `jurisdictionPacks` adapters. `createAccountingStore` always exposes `store.reporting` and `store.jurisdictionPacks`; when a custom composite adapter omits either optional property, the store creates an isolated process-local in-memory fallback. Those fallbacks are not backed by the custom provider and are not durable. Custom providers that need durable Phase E/Phase F retention must implement the relevant optional repositories.

The Phase E reporting repositories cover immutable versions of reconciliation runs, disclosure assemblies, disclosure coverage assessments, audit evidence registers, MIS reports, and report-artifact manifests. The Phase F `jurisdictionPacks` adapter adds separate repositories for jurisdiction-registry snapshots, pack manifests, authority-source registries, applicability rule sets/assessments, and conformance suites/assessments. The default repositories use the same exact ID/version, immutable create-only, sequential append, identical replay and conflict-rejection semantics. Both adapters are isolated in-memory fallbacks, not durable database implementations.

## Public surface

- `AccountingPersistenceAdapter`, `AccountingStore`, `ReportingPersistenceAdapter`, `ReportingSnapshotRepository<T>`, and `ImmutableReportingSnapshot`
- `AbstractAccountingPersistenceAdapter` for class-based provider implementations
- `AccountingStoreOptions` and `createAccountingStore(options?)`
- `createInMemoryAccountingPersistenceAdapter()`
- `createInMemoryReportingPersistenceAdapter()`
- `createInMemoryJurisdictionPackPersistenceAdapter()`
- `store.jurisdictionPacks.jurisdictionRegistries`, `accountingPackManifests`, `authoritySourceRegistries`, `applicabilityRuleSets`, `applicabilityAssessments`, `conformanceSuites`, and `conformanceAssessments`
- `store.reporting.reconciliationRuns`, `disclosureAssemblies`, `disclosureAssessments`, `auditEvidenceRegisters`, `misReports`, and `reportArtifacts`
- `JournalRepository`
- `GeneralLedgerRepository`
- `AccountingPeriodRepository`
- `GeneralLedgerAccountBalanceQuery`
- `AccountingPageRequest`, `AccountingPage<T>`, `JournalQueryFilter`, and `GeneralLedgerQueryFilter`
- `AccountingPersistenceValidationError`, `AccountingPersistenceConflictError`, and `AccountingPersistenceCursorError`

## Default and custom providers

A new independent memory adapter is created for every call without an adapter:

```ts
const store = createAccountingStore();
```

To use a custom provider:

```ts
const store = createAccountingStore({
  adapter: myAccountingPersistenceAdapter,
});
```

The custom object implements `AccountingPersistenceAdapter`, which requires `journals`, `generalLedger`, and `periods`. It may implement `reporting` for Phase E and `jurisdictionPacks` for Phase F. If either is omitted, `createAccountingStore` creates a process-local in-memory fallback for that store; those records are not durable in the custom database. The public interfaces return Promises.

Class-based providers may extend `AbstractAccountingPersistenceAdapter` and provide the required repositories plus optional `reporting` and `jurisdictionPacks` implementations. The base class adds no persistence behavior or transaction guarantees.

First-party provider adapters belong in this repository/package and should be exposed through opt-in subpaths with optional SDK dependencies. Consumer-owned providers may live outside it. Each `AccountingStore` receives one composite adapter; splitting repositories across databases does not create cross-provider transaction guarantees.

## Provider adapter conformance

The core's repository tests exercise the in-memory implementation only. The shared test contract in `tests/conformance/persistence-provider-conformance.ts` is registered in `tests/unit/persistence-provider-conformance.test.ts` against separate provider instances sharing one backing store. It runs against IndexedDB through `fake-indexeddb`, SQLite when Node's `node:sqlite` is available, and PostgreSQL when `ACCOUNTING_ENGINE_POSTGRES_URL` and an application-installed `pg` client are supplied. It verifies initialization/migration and health lifecycle, capability defaults, cross-connection idempotent posting, exact MajikMoney values, changed-request conflict, stale cursors, source-history-guarded ledger rebuilds, atomic reversal and original-journal status updates, exact reversal ledger rows, Phase E snapshot replay/conflict/versioning, and period-close policy enforcement.

Provider-specific recovery tests inject a mid-restore failure into IndexedDB and PostgreSQL; SQLite has an existing trigger-based restore rollback test. The current test set also exercises controlled interrupted-migration rollback and retry for SQLite and PostgreSQL, including reopening the database/pool before applying the corrected migration plan. These tests establish rollback/retry for the tested path, not full crash/restart or failover recovery. `fake-indexeddb` is not real-browser/worker evidence, and an environment-gated PostgreSQL suite that is skipped is not passing evidence.

Every durable provider implementation—whether first-party and shipped as an opt-in module in this package or consumer-owned—must run equivalent integration tests against its actual database and demonstrate:

- Store/tenant isolation and immutable source lineage.
- Atomic journal posting and reversal updates, including no partial writes on a late conflict.
- Concurrent idempotent retries, conflicting replay rejection, and optimistic version protection.
- Bounded cursor pagination with stable filter/revision checks.
- Idempotent General Ledger projection, conflict detection, and revision-guarded rebuild/recovery.
- Schema migration behavior and recovery after interrupted operations.
- Reporting snapshot version sequencing, exact replay, conflicting replay, process restart retention, and concurrent create behavior for every durable Phase E and Phase F repository.

Passing the in-memory tests, implementing the TypeScript interfaces, or advertising support for a database does not prove a provider's durability or production readiness. Provider implementations own database-specific transaction, uniqueness, locking, schema migration, credentials, authentication, and authorization behavior.

## Repository operations

### JournalRepository

- `createDraft(journal)`: create an initial version-one draft with exactly one creation event.
- `appendSnapshot(journal, expectedVersion)`: append a pre-posting lifecycle snapshot if the stored version matches; accounting content must be identical and exactly one allowed workflow event is appended.
- `getJournal(bookId, journalId)`: retrieve the current snapshot.
- `queryJournals(filter)`: bounded, deterministic, cursor-based query returning the latest snapshot for each journal ID.
- `getRevision(bookId)`: monotonic source-history revision for rebuild consistency.
- `commitBatch(batch)`: inherited from the Phase 2 `JournalPostingPort`; atomically persists posted journals and original-journal reversal updates.

Drafts and workflow snapshots are versioned. Posted journals cannot be changed through `appendSnapshot`. Posting and reversal status updates are committed only via the atomic posting batch.

### AccountingPeriodRepository

The Phase 4 repository stores versioned period-control snapshots and their related workflow records:

- createControl, appendControl, and getControl for the operational state associated with an immutable foundation period.
- createChecklist, appendChecklist, and getChecklist for required close tasks, evidence, waivers, and approvals.
- createAdjustmentAuthorization, appendAdjustmentAuthorization, and getAdjustmentAuthorization for period-scoped journal permissions.
- createRecurringSchedule, appendRecurringSchedule, and getRecurringSchedule for reusable recurrence definitions.

Every append uses an expected version and preserves the aggregate's immutable identity/configuration and event history. These workflow records are not journal facts and do not alter the General Ledger.

### GeneralLedgerRepository

- `appendBatch(batch)`: append an entire derived projection with source-batch idempotency and replay/conflict behavior.
- `getPosting(bookId, id)`: retrieve a posting by composite `journalId` + `journalLineId` identity.
- `queryPostings(filter)`: bounded, deterministic, cursor-based account activity query.
- `getProjectionRevision(bookId)`: current derived projection revision.
- `replaceProjection(input)`: atomic whole-book replacement of the derived read model after source-history and projection revision checks.

A rebuild never updates or deletes journal history. It replaces only the derived General Ledger projection. The adapter should serialize replacement against concurrent appends and must reject stale source or projection revisions.

## CRUD semantics and accounting immutability

The adapter intentionally does not offer a generic CRUD surface for posted accounting history.

| Operation | Journal history | General Ledger |
|---|---|---|
| Create | Create an initial draft | Not permitted directly; project from committed journals |
| Read | Get latest snapshot | Get immutable posting |
| Query | Bounded journal query | Bounded activity query |
| Append | Append valid versioned pre-posting workflow snapshot; commit posted batch atomically | Append idempotent projection batch |
| Replace | Not permitted for journal history | Explicit full-book rebuild of derived projection only |
| Update/delete | Not exposed | Not exposed for individual postings |

A user-facing `set`, generic `put`, or `delete` method would imply that a posted accounting fact can be overwritten or erased. Corrections must instead be represented by a new journal and reversal/adjustment postings.

## Pagination and concurrency

- Page default: 100; maximum: 500.
- Cursors are opaque and bound to the original query filters and collection generation.
- A changed collection invalidates an outstanding cursor; the adapter throws `AccountingPersistenceCursorError`.
- Journal workflow appends use optimistic expected-version protection.
- Journal posting batches require atomic persistence and idempotency keyed by ledger book + caller key.
- When a period control is registered, commitBatch must read that current control plus referenced adjustment authorization/close checklist and enforce the posting gate in the same provider transaction as journal/reversal writes. An application preflight is not sufficient.
- Soft-close adjustments/reversals require an approved authorization naming the exact journal and period; closing journals require an approved checklist for that exact book/period; hard close rejects every new posting.
- Unregistered periods preserve legacy posting behavior and make no cutoff/close guarantee. Consumers must register controls before relying on enforcement.
- Ledger projection append is unique by ledger book + source journal posting batch.
- Whole-book rebuild uses journal-history and General Ledger revisions to reject stale work.

The in-memory adapter checks period state and referenced authorizations/checklists before its first journal/reversal map mutation; no await occurs inside that mutation boundary. The Phase E and Phase F in-memory snapshot repositories enforce sequential versions, immutable detached snapshots, identical replay, and conflicting-version rejection within one process. They lose all data when the process/store is discarded. Custom durable adapters must provide equivalent transactionality, uniqueness, concurrency protection, replay/conflict handling, isolation, migration, backup, and recovery. Merely implementing the TypeScript interface does not demonstrate those database-level guarantees.

## In-memory lifecycle

The default memory adapter:
- has no module-level singleton or shared global state;
- creates fresh maps for each store instance;
- returns detached, frozen records;
- enforces the same snapshot, idempotency, conflict, and cursor-generation rules as its public contract;
- loses all data when the store or process is discarded.

Store-level Trial Balance queries compare the latest posted/reversed journal snapshots against projected ledger rows before calculation. Every committed journal line must have exactly one matching posting; missing, duplicate, orphaned, stale, or content-mismatched rows cause a persistence conflict rather than a partial report.

`AccountingStore.getAccountBalance({ context, accountId, ...filters })` reads every matching page, checks the projection revision remained stable, and calculates exact MajikMoney balances. Use `GeneralLedgerRepository.queryPostings` for activity pages; use the store convenience for a complete account balance over the supplied filters.

Use it for tests, examples, prototypes, and ephemeral workflows. Use a durable custom provider for production data retention.

## Limits

- Query page size: 1–500, default 100.
- Complete journal history read by a store operation: up to 500,000 journals.
- Complete General Ledger history read by a store operation: up to 1,000,000 postings.
- General Ledger append batch: 1–5,000 postings.
- General Ledger full-book rebuild: up to 1,000,000 postings.

## Related modules

- [Journal Accounting](../journal-accounting/README.md) owns journal validation, workflow, posting, reversal, and atomic journal commit contracts.
- [General Ledger](../general-ledger/README.md) owns immutable journal-derived ledger facts.
- [Trial Balance](../trial-balance/README.md) calculates reporting-stage summaries from General Ledger.
- [Accounting Foundations](../accounting-foundations/README.md) supplies entity/book/immutable period context.
- [Accounting Periods and Close](../accounting-periods-and-close/README.md) owns period-control state and close workflows.

## SQLite provider (Phase H)

The opt-in `@thezelijah/accounting-engine/persistence/sqlite` subpath exports:

- `SQLiteAdapter extends BaseAdapter`, composing the Journal, General Ledger, and Period repositories with the shared Phase E/F snapshot driver.
- `SQLiteJournalRepository`, including atomic posting/reversal commits, idempotency, period-policy enforcement, and revision-bound queries.
- `SQLiteGeneralLedgerRepository`, including idempotent projection append, indexed account/date/period/dimension queries, and revision-guarded rebuilds.
- `SQLiteAccountingPeriodRepository`, including versioned controls, close checklists, adjustment authorizations, and recurring schedules.
- `NodeSQLiteDatabase` and `openNodeSQLiteDatabase`, an optional runtime wrapper over Node's built-in `node:sqlite` module.
- `SQLiteDatabase` / `SQLiteTransaction`, ordered checksummed migrations, v1 snapshot and v2 accounting schemas, and exact MajikMoney serialization.

The generic `/persistence` entrypoint does not import the Node SQLite module. File-backed durability and cross-process locking are declared explicitly in `SQLiteAdapterOptions`; their values must reflect the actual database location and transaction implementation. Logical namespace backup and validated restore are available through `BaseAdapter.createBackup()` and `restoreBackup()`. Full provider-conformance evidence remains open, so do not treat this implementation as production-readiness certification. See [SQLite provider](providers/sqlite/README.md).

## IndexedDB provider (Phase H)

The opt-in `@thezelijah/accounting-engine/persistence/indexeddb` subpath exports:

- `IndexedDBAdapter extends BaseAdapter`, composing Journal, General Ledger, Period, and shared Phase E/F snapshot repositories.
- `openIndexedDBDatabase` / `closeIndexedDBDatabase`, with ordered schema creation, checksummed migration metadata, blocked-upgrade callback, and version-change connection handling.
- Native readwrite transaction boundaries for journal posting/reversal and period-policy checks, ledger append/rebuild, immutable period workflows, and snapshot writes.
- Bounded, deterministic Journal and General Ledger queries with revision/filter-bound cursors.
- `createBackup()` / `restoreBackup()` through the standard adapter lifecycle, exporting and replacing only one logical namespace in a consistent/atomic provider transaction.
- Exact MajikMoney serialization using canonical minor-unit strings and rehydration through the MajikMoney public JSON contract.

IndexedDB's database and schema are created with `openIndexedDBDatabase(name)`; the adapter receives the open connection. The `durable` capability defaults to false because IndexedDB data may be cleared or evicted. An application may set it true only after obtaining supported persistent-storage posture and adopting its own operational policy; this is an attestation, not a guarantee. `crossProcessConcurrency` remains false until independent-tab behavior is verified against supported browser engines. A logical backup is checksummed, but SHA-256 is not a signature or authenticity guarantee. The package does not encrypt backup data or provide remote retention. See [IndexedDB provider](providers/indexeddb/README.md).



## PostgreSQL provider (Phase H)

The opt-in `@thezelijah/accounting-engine/persistence/postgresql` subpath exports:

- `PostgreSQLAdapter extends BaseAdapter`, composing Journal, General Ledger, Period, and shared Phase E/F snapshot repositories.
- `PostgreSQLDatabase`, `PostgreSQLPool`, `PostgreSQLClient`, and transaction contracts for an application-injected pool; the `pg` package is an optional peer, not a bundled runtime dependency.
- Serializable accounting write transactions, repeatable-read read-only snapshots, transaction-scoped connection pinning, bounded retries for serialization/deadlock/unique-key races, and advisory-locked schema migrations.
- Ordered checksummed v1/v2 migrations, exact MajikMoney minor-unit serialization, bounded deterministic queries, revision-bound cursors, and namespace-scoped logical backup/atomic restore.

The package root and generic `/persistence` entrypoint do not import PostgreSQL clients. Keep `durable` and `crossProcessConcurrency` false until the actual deployment has passed recovery and independent-pool conformance. A passing driver test does not establish PostgreSQL service, pool, or failover conformance. See [PostgreSQL provider](providers/postgresql/README.md).

## Explicit non-goals

- A third-party native SQLite dependency or first-party PostgreSQL client dependency. PostgreSQL is provided through the opt-in adapter subpath with an application-injected pool; hosted Supabase, MongoDB, AWS, GCP, and Firebase Accounting Store adapters remain consumer-owned.
- Provider-neutral Persistence does not own database-specific migration execution, connection-pool lifecycle, credentials, networking, authentication, or authorization. First-party adapters expose provider lifecycle hooks; applications own credentials, network access, grants, and deployment security.
- Multi-provider distributed transactions. Journal posting and ledger projection are intentionally separate commits; projection can be retried or rebuilt from committed journal history.
- Generic update/delete for posted accounting facts.
- Durable storage in the default in-memory adapter.

## Agent routing guidance

Use Persistence when constructing an Accounting Store, injecting a database provider, implementing a storage adapter, or reasoning about storage concurrency, idempotency, cursor pagination, and rebuild operations. Do not put database client code inside General Ledger or Trial Balance. Keep first-party provider implementations under `src/core/persistence/providers/`, isolate optional client integrations behind their own opt-in subpaths, and implement the stable persistence contracts.


## Phase G — extensible provider adapter framework

`BaseAdapter` is the primary extension point for new providers. It standardizes a safe adapter descriptor, protected provider configuration, declared capability metadata, lifecycle hooks, health checks, schema-migration hooks, and backup/restore hooks. It does not replace the accounting-specific Journal, General Ledger, and Period repository contracts.

A provider subclass supplies those repositories and may supply a `PersistenceSnapshotStorageDriver`. The driver exposes atomic transactions with `read`, `readLatest`, and `insert` primitives. `BaseSnapshotRepository` uses the driver to implement shared Phase E reporting and Phase F jurisdiction/pack immutable snapshot repositories, including sequential versions, exact replay, conflict detection, cloning, and freezing.

Example provider shape (repository factory functions are supplied by the provider implementation):

```ts
import { BaseAdapter } from "@thezelijah/accounting-engine/persistence";
import type {
  AccountingPeriodRepository,
  GeneralLedgerRepository,
  JournalRepository,
} from "@thezelijah/accounting-engine/persistence";

class ExampleProviderAdapter extends BaseAdapter<{ readonly endpoint: string }> {
  public readonly journals: JournalRepository;
  public readonly generalLedger: GeneralLedgerRepository;
  public readonly periods: AccountingPeriodRepository;

  public constructor(options: ExampleOptions) {
    const driver = new ExampleTransactionalSnapshotDriver(options.client);
    super({
      descriptor: {
        id: options.adapterId,
        provider: "example-provider",
        version: "1",
        namespace: options.namespace,
      },
      configuration: { endpoint: options.endpoint },
      capabilities: {
        durable: true,
        atomicTransactions: true,
        crossProcessConcurrency: true,
      },
      snapshotStorageDriver: driver,
      lifecycle: {
        initialize: () => options.client.connect(),
        close: () => options.client.close(),
        healthCheck: () => options.client.healthCheck(),
      },
    });
    // Implement with provider-native transactions and indexes.
    this.journals = createExampleJournalRepository(options.client);
    this.generalLedger = createExampleGeneralLedgerRepository(options.client);
    this.periods = createExamplePeriodRepository(options.client);
  }
}
```

This is an architectural shape, not a shipped provider implementation. Hold credential-bearing clients inside the provider implementation. Do not expose secrets through descriptors, health results, errors, or logs.

### Provider implementation status

- **In memory:** shipped as `InMemoryAdapter`, the reference implementation and default store provider. It is isolated by adapter instance and process-local.
- **SQLite, IndexedDB, and PostgreSQL:** first-party opt-in providers are shipped. Their provider-specific independent-connection/tab or pool contention, crash/recovery, and full conformance evidence remain open; none is certified production-ready.
- **Supabase, AWS, GCP, Firebase, MongoDB and custom providers:** can integrate through `BaseAdapter` and/or `PersistenceSnapshotStorageDriver`, but must also implement all accounting repositories and their own provider transactions.

Do not describe an adapter as production-ready merely because it extends `BaseAdapter` or declares `durable: true`. Provider evidence must cover atomic posting/reversal, concurrent idempotency, optimistic concurrency, cross-process isolation, bounded stable cursors, projection rebuilds, snapshot replay/conflicts, schema migrations, consistent backup, restore verification, and recovery. Provider SDKs remain optional and must not be imported from the package root.

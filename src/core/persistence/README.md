# Persistence Adapter

> Status: Provider-neutral journal, General Ledger, and period repositories plus an isolated in-memory adapter are implemented and verified. Optional database adapters and provider-specific durable-conformance evidence remain separate.
> Package subpath: `@thezelijah/accounting-engine/persistence`

## Purpose and ownership

Persistence defines provider-neutral storage ports for Accounting Engine records and read models. It keeps database technology outside the core package so consumers can attach separate IndexedDB, SQLite, PostgreSQL/Supabase, MongoDB, or custom adapter packages without changing accounting-domain code. These are compatible provider targets, not bundled or production-verified implementations.

The package includes a default in-memory adapter. It is intentionally process-local and instance-scoped; it is not a durable production database.

## Current coverage and expansion target

The current public `AccountingPersistenceAdapter` composes only the `journals`, `generalLedger`, and `periods` repositories. This is the implemented contract and must not be described as persistence coverage for every accounting domain. Factories and immutable snapshots in subledger, asset, inventory, revenue/expense, management, cost and project modules do not by themselves provide durable repository workflows.

The roadmap target is to add provider-neutral repository contracts as each aggregate becomes implementation-ready: foundations and chart versions; financial-accounting policies and framework selections; receivables/payables; bank statements and matches; fixed-asset and inventory records; recognition schedules; reconciliation workflows; Notes and Disclosures; Audit Support evidence; and report artifacts. Each addition needs explicit versioning, immutability, query scope, idempotency/replay, source lineage, concurrency and rebuild semantics. The provider contract should cover supported persisted aggregates without introducing generic update/delete for posted accounting facts.

These are planned acceptance requirements, not current public repositories or package subpaths. Provider implementations remain external. A TypeScript adapter interface alone does not establish durable transactionality or recovery guarantees.

## Public surface

- `AccountingPersistenceAdapter` and `AccountingStore`
- `AbstractAccountingPersistenceAdapter` for class-based provider implementations
- `AccountingStoreOptions` and `createAccountingStore(options?)`
- `createInMemoryAccountingPersistenceAdapter()`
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

The custom object implements `AccountingPersistenceAdapter`, which composes `journals`, `generalLedger`, and `periods` repositories. The provider can be synchronous internally or asynchronous externally; the public interfaces return Promises.

Class-based providers may extend `AbstractAccountingPersistenceAdapter` and provide those same repositories. The base class adds no persistence behavior or transaction guarantees; it is a typed extension point for provider packages.

Provider-specific adapters are not included in the core package. They can be published independently and implement these interfaces as optional packages. Each `AccountingStore` receives one composite adapter; splitting repositories across databases does not create cross-provider transaction guarantees.

## Provider adapter conformance

The core's repository tests exercise the in-memory implementation only. Every durable provider implementation—whether first-party and shipped as an opt-in module in this package or consumer-owned—must run equivalent integration tests against its actual database and demonstrate:

- Store/tenant isolation and immutable source lineage.
- Atomic journal posting and reversal updates, including no partial writes on a late conflict.
- Concurrent idempotent retries, conflicting replay rejection, and optimistic version protection.
- Bounded cursor pagination with stable filter/revision checks.
- Idempotent General Ledger projection, conflict detection, and revision-guarded rebuild/recovery.
- Schema migration behavior and recovery after interrupted operations.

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

The in-memory adapter checks period state and referenced authorizations/checklists before its first journal/reversal map mutation; no await occurs inside that mutation boundary. Custom adapters must provide equivalent durable uniqueness, serializable transactions or explicit locking, concurrency protection, replay/conflict handling, and isolation. Merely implementing the TypeScript interface does not demonstrate those database-level guarantees.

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

## Explicit non-goals

- A bundled IndexedDB, SQLite, Supabase, PostgreSQL, MongoDB, or hosted database client.
- Database schema migrations, connection pools, credentials, network requests, authentication, or authorization.
- Multi-provider distributed transactions. Journal posting and ledger projection are intentionally separate commits; projection can be retried or rebuilt from committed journal history.
- Generic update/delete for posted accounting facts.
- Durable storage in the default in-memory adapter.

## Agent routing guidance

Use Persistence when constructing an Accounting Store, injecting a database provider, implementing a storage adapter, or reasoning about storage concurrency, idempotency, cursor pagination, and rebuild operations. Do not put database client code inside General Ledger or Trial Balance. Keep provider-specific packages outside core and implement the stable persistence contracts.

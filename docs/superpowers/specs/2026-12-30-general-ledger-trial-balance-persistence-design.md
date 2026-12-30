# Phase 3 — General Ledger, Trial Balance, and Provider-Neutral Persistence

## Intent

Implement the next complete Accounting Engine vertical slice: derive an append-only General Ledger from committed Phase 2 journal batches, expose account activity and balance queries, support opening balances/carry-forward through posted opening journals and prior ledger history, and calculate unadjusted, adjusted, and post-closing Trial Balances. Add a provider-neutral persistence boundary with a per-store in-memory default so consumers can substitute IndexedDB, SQLite, Supabase, PostgreSQL, or another database without changing accounting-domain code.

## Approved architecture

Approach A — Journal-derived ledger projection — is selected. Committed journals remain the authoritative history. The General Ledger is a rebuildable read model containing one posting per committed journal line. Projection writes are idempotent and append-only; a separate explicit whole-book rebuild replaces only the derived projection from authoritative journal history.

## Goals

- Convert committed posted journal lines into immutable, queryable General Ledger postings with exact source lineage.
- Make projection retries safe and detect a source batch reused with different content.
- Query account activity by book, date range, period, accounts, and dimensions with bounded cursor pagination.
- Calculate account balances from immutable postings using exact minor-unit arithmetic and MajikMoney output values.
- Calculate unadjusted, adjusted, and post-closing Trial Balances as of an explicit date.
- Preserve opening balances through posted opening journals and derive subsequent opening balances/carry-forward from prior posted ledger history; do not introduce a balance seed that bypasses journal history.
- Provide a provider-neutral AccountingPersistenceAdapter with journal and General Ledger repositories.
- Expose createAccountingStore({ adapter? }); each call without an adapter creates a fresh, isolated in-memory store.
- Provide a default in-memory adapter implementing the same contracts as custom adapters.
- Provide explicit journal create/read/query/append-snapshot operations and ledger append/read/query/rebuild operations. Do not expose generic update/delete for immutable posted accounting history.
- Keep Trial Balance as a deterministic projection, not a second source of truth.
- Add strict types, validation, safe domain errors, JSDoc, tests, public exports, and complete documentation.

## Non-goals

- Implement a production IndexedDB, SQLite, Supabase, PostgreSQL, or other provider-specific package in this phase.
- Add database, network, HTTP, browser, cloud, or broker dependencies to the core package.
- Mutate or delete posted journals or General Ledger postings.
- Treat CRUD as permission to overwrite immutable journal or ledger history.
- Add period opening/closing controls, cutoff rules, or late-entry handling (Phase 4).
- Add foreign-currency conversion or remeasurement.
- Add financial statements, framework interpretation, tax, subledgers, or consolidation.
- Add automatic retained-earnings closing journals. Post-closing Trial Balance reflects closing journals only when they have actually been posted.

## Persistence contract

AccountingPersistenceAdapter composes:
- journals: a JournalRepository extending the existing atomic JournalPostingPort. It supports createDraft, appendSnapshot with expected-version protection, getJournal, and bounded queryJournals. Posting batches continue to use the existing commit contract and atomically save posted journals plus reversal-original snapshots.
- generalLedger: a GeneralLedgerRepository supporting idempotent appendBatch, getPosting, bounded queryPostings, and atomic replaceProjection for an explicit whole-book rebuild.

Repository calls are asynchronous so synchronous and asynchronous providers can implement the same interface. Query methods use opaque cursors and bounded page sizes. A cursor is valid only for the collection generation/snapshot from which it was issued; adapters must reject stale cursors rather than silently skip or duplicate rows.

Journal writes are append-only snapshots. createDraft only accepts a version-one draft with its creation event. appendSnapshot only appends a valid next workflow snapshot using an expected version and must preserve immutable accounting content. Posting/reversal transitions are committed only through the existing atomic commitBatch boundary. There are no journal or ledger update, put, or delete methods.

Ledger projection append uniqueness is scoped by (bookId, sourceJournalPostingBatchId). Identical batch/fingerprint returns the original result as replayed; same source batch with different content conflicts. A projection contains one posting per journal line and stores source journal ID, line ID, journal posting batch, accounting date, period, chart, account, side, amount, dimensions, and journal classification/reference fields.

A whole-book rebuild is a distinct operation on a derived projection. It atomically replaces General Ledger rows for the specified book only, from a complete posted journal history and a deterministic source-history fingerprint. It never modifies journal records. If journal history changes during a rebuild, the adapter must reject the stale rebuild or serialize it with concurrent appends.

## In-memory default

createAccountingStore() creates a new in-memory adapter per invocation. No module-level singleton or shared global Map is permitted. Every returned record is detached and immutable. The adapter enforces the same version, uniqueness, idempotency, atomicity, and cursor-generation rules as required of custom providers. Data is process-local and is lost when the store instance/process is discarded.

## Trial Balance rules

- The query requires a resolved AccountingContext, matching ChartOfAccountsDefinition, and explicit asOfDate inside the selected accounting period.
- The selected period is half-open: [startDateInclusive, endDateExclusive).
- Opening balances are the net debit/credit positions from all postings in the same book strictly before the selected period start.
- Current-period movements include postings from period start through asOfDate inclusive.
- unadjusted includes regular/system/opening activity but excludes adjustment and closing activity.
- adjusted includes unadjusted activity plus adjusting entries.
- post-closing includes adjusted activity plus closing entries.
- A reversal inherits the effective trial-balance classification of its original journal. Classification is resolved from the complete posted journal history; unresolved/missing/cyclic reversal lineage is an error, never silently classified as a normal journal.
- Opening journals are retained as ordinary posted history and contribute to opening or period movement according to their accounting date.
- No closing journal is synthesized. A post-closing Trial Balance only reflects actual posted closing journals.
- Rows contain separate debit and credit balances, opening debit/credit balances, and current-period debit/credit movements, all represented by MajikMoney. No monetary conversion through JavaScript number is permitted.
- Dimension filters select matching posting lines. Optional dimension grouping produces separate account/dimension rows; unassigned dimensions are represented explicitly. Zero-balance rows are opt-in.
- Trial Balance debit and credit ending totals must reconcile exactly in minor units; the output reports the reconciliation result and must not conceal an imbalance.

## Query and resource rules

- General Ledger pagination is bounded and cursor-based; default page size 100 and maximum 500.
- Journal repository pagination is bounded; default page size 100 and maximum 500.
- A query cursor is opaque to the caller and scoped to its filter and collection generation. A stale cursor yields a stable persistence cursor error.
- Batch projection limits are bounded and validated before persistence.
- Full rebuild and Trial Balance calculations are limited to 1,000,000 postings per operation; reversal lineage resolution is limited to 128 links.
- Dates remain QuantiFi AccountingDate values and use half-open date range conventions, except explicit asOfDate inclusive queries.
- Stable output ordering is accounting date, journal ID, line number for ledger postings; journal ID for journal queries; account code then account ID then grouped dimensions for Trial Balance rows.

## Public API outline

- createAccountingStore(options?)
- createInMemoryAccountingPersistenceAdapter()
- AccountingPersistenceAdapter, AccountingStore, JournalRepository, GeneralLedgerRepository
- prepareGeneralLedgerProjectionBatch(result, journalHistory?)
- commitGeneralLedgerProjectionBatch(batch, repository)
- prepareGeneralLedgerRebuild(journalHistory, bookId)
- calculateAccountBalance(postings, functionalCurrencyCode)
- calculateTrialBalance(input)
- Store conveniences: projectJournalBatch(result), rebuildGeneralLedger(bookId), and queryTrialBalance(input).

## Compatibility and constraints

- Preserve existing Phase 1/2 public contracts and root facades.
- Use ESM relative imports with .js extensions.
- Keep all accounting runtime code under src/core.
- MajikMoney owns every currency-bearing value; QuantiFi owns reusable date/math helpers.
- No peer-engine imports, database packages, or framework dependencies.
- Use strict TypeScript with exactOptionalPropertyTypes; do not weaken tsconfig or add inferred any.
- Every public class, interface, type, enum, constant, and function receives useful JSDoc.
- Vitest tests cover success, invalid inputs, immutability, precision, replay/conflict, atomicity, pagination invalidation, rebuild, carry-forward, period boundary, dimension, stage and reversal scenarios.

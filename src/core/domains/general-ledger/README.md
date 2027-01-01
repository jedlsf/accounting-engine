# General Ledger

> Status: Implemented in Phase 3; full package verification is pending.
> Package import: use the root package or `@thezelijah/accounting-engine/domains`. This domain is not a separate package subpath.

## Purpose and ownership

General Ledger owns the immutable, append-only accounting facts derived from committed journal lines, plus rebuildable activity and balance read models. Journal Accounting remains authoritative for the committed journal and its lifecycle. General Ledger is a derived accounting projection, not a second journal source of truth.

Each committed journal line projects to one General Ledger posting. The posting retains its composite source identity (journal ID + journal-line ID), entity, book, basis, period, chart version, account, debit/credit side, MajikMoney amount, accounting date, dimensions, source posting batch, fingerprint, timestamp, and actor.

## Public surface

- `LedgerPostingId`, `GeneralLedgerPosting`, `LedgerAccountBalance`
- `PreparedGeneralLedgerProjectionBatch`, `GeneralLedgerProjectionCommitResult`, `GeneralLedgerProjectionPort`
- `PreparedGeneralLedgerRebuild`, `GeneralLedgerRebuildResult`
- `prepareGeneralLedgerProjectionBatch(result, journalHistory?)`
- `createGeneralLedgerProjectionFingerprint(input)`
- `commitGeneralLedgerProjectionBatch(batch, port)`
- `prepareGeneralLedgerRebuild(journalHistory, bookId, sourceHistoryRevision)`
- `calculateAccountBalance(postings, functionalCurrencyCode)`

The persistence-facing query and storage interfaces are in [Persistence](../persistence/README.md): `GeneralLedgerRepository` supports `appendBatch`, `getPosting`, `queryPostings`, `getProjectionRevision`, and `replaceProjection`. The provider-backed `AccountingStore.getAccountBalance` convenience reads all matching pages and calculates a complete account balance.

## Projection and replay rules

Projection preparation is pure and deterministic. It creates one posting for every line in every committed journal in the source batch. The canonical request fingerprint includes the full projected posting payload and source journal batch identity.

A provider must:
- atomically append all rows or none;
- enforce uniqueness of the source journal batch within the ledger book;
- return the original result as `replayed` for an identical request;
- reject the same source batch with different content;
- prevent duplicate journal-line posting identities.

Projection read-back is checked against the complete prepared rows, not merely IDs or row counts.

## Reversals and rebuilding

A reversal posting keeps its source type as `reversal` and also stores an `effectiveJournalType` resolved through the original journal chain. This lets Trial Balance classify a reversal in the same reporting stage as the original entry. Missing, cross-book, or cyclic reversal lineage is rejected.

A full-book rebuild uses the latest posted/reversed journal snapshot per journal ID from authoritative history. It replaces only the derived General Ledger rows for that book. It never edits, deletes, or recreates journal records. The adapter must compare both source-journal and target-projection revisions so concurrent changes cannot be silently overwritten.

## Account activity and balances

General Ledger queries are bounded, cursor-based, and support ledger-book, period, account, date-range, and dimension filters. Results have deterministic accounting-date/journal/line ordering. Amounts remain MajikMoney; balance aggregation uses exact BigInt minor-unit arithmetic.

## Resource limits

- Projection batch: 1–5,000 journal-line postings.
- Full-book rebuild: up to 1,000,000 postings.
- Reversal lineage resolution: maximum depth 128.
- Query pages: 100 by default, 500 maximum.
- Complete store-level history reads are bounded to 500,000 journals or 1,000,000 ledger postings per operation.

## Related modules

- [Journal Accounting](../journal-accounting/README.md) owns source journals, approval, posting, and reversal commands.
- [Chart of Accounts](../chart-of-accounts/README.md) supplies account definitions and postable-account controls.
- [Accounting Foundations](../accounting-foundations/README.md) supplies book, basis, period, currency, and dimensions.
- [Trial Balance](../trial-balance/README.md) aggregates General Ledger history by reporting stage.
- [Persistence](../persistence/README.md) provides provider-neutral repositories and the default in-memory implementation.

## Explicit non-goals

- Operational source transactions such as invoices, orders, payments, payroll, or inventory quantities.
- Journal draft/review/approval ownership.
- Period open/close, cut-off, locks, or late-entry policy.
- Foreign-currency conversion, exchange-rate selection, or remeasurement.
- Financial statement formatting, tax computation, accounting-framework interpretation, or regulatory filing.
- A database, network, or provider SDK dependency in the core package.

## Agent routing guidance

Use General Ledger when a workflow asks for posted account activity, immutable ledger facts, account balance calculation, journal-to-ledger projection, or projection recovery. Do not create postings directly from operational events; create and commit a journal first, then project the committed journal result. For adjusted/post-closing account summaries, use Trial Balance.

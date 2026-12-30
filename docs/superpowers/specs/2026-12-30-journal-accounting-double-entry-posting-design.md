# Phase 2 — Journal Accounting and Double-Entry Posting

> Status: Approved implementation design for the second runtime milestone.
> Package: `@thezelijah/accounting-engine`
> Related roadmap: `docs/architecture/IMPLEMENTATION_ROADMAP.md`

## Problem and consumer workflow

Accounting Foundations and Chart of Accounts now provide the entity/book/basis/period/currency context and valid account targets. Phase 2 turns a source instruction or accountant action into a balanced, reviewed, approved, and atomically committed journal.

The public consumer workflow is:

1. Resolve the accounting context and effective chart.
2. Create an immutable draft with caller-supplied journal/line IDs, dates, audit metadata, and MajikMoney line values.
3. Edit draft data in the application by creating and submitting the next draft snapshot. The core itself never mutates the supplied snapshot.
4. Submit only after all lines resolve to postable accounts and debit/credit totals balance exactly.
5. Approve or reject the submitted journal; rejection requires a reason and may be explicitly reopened as a new draft version.
6. Prepare a batch of approved journals from one ledger book and one accounting period.
7. Commit through an atomic JournalPostingPort implementation that guarantees ledger-book-scoped idempotency.
8. For corrections, create a separate reversal journal with opposite sides and exact original-line references. The posting port commits the reversal and original's `reversed` lifecycle snapshot atomically.

## Source-of-truth ownership

- Journal Accounting owns the journal aggregate, lines, accounting classification, review lifecycle, posting intent, and reversal lineage.
- Accounting Foundations owns the entity, ledger book, basis, period, accounting date context, dimensions, and functional currency.
- Chart of Accounts owns account identity, chart version, and postable/header behavior.
- MajikMoney owns the monetary value and currency-aware exact arithmetic.
- QuantiFi owns reusable calculations and date-only primitives; it does not own journal posting invariants or persistence.
- Operational source systems remain authoritative for invoices, sales orders, payments, payroll results, asset movements, inventory transactions, bank statements, and other originating events.
- Database persistence, transactions, uniqueness, locking, authorization, and durable idempotency belong to the adapter implementing the posting port.

## Included public contracts

### Journal aggregate and lines

- Branded journal, line, and posting-batch identifiers.
- Journal type, status, accounting date, document date, transaction date, optional effective date, memo, reference, and source transaction reference.
- Journal line account, line number, debit/credit side, MajikMoney amount, dimensions, and optional reversal-line link.
- Creation audit and append-only lifecycle events.
- Validation context requiring the corresponding AccountingContext and ChartOfAccountsDefinition.

### Monetary and balance rules

- Every line must contain a MajikMoney instance.
- Amount is a positive magnitude; debit/credit is a separate enum field.
- All lines must use the ledger book's functional currency and matching registered minor-unit definition.
- No implicit conversion, exchange-rate lookup, or foreign-currency line is accepted in Phase 2.
- Debits and credits are summed using MajikMoney.add and compared with exact minor-unit BigInt values.
- No monetary rounding is performed by journal validation.
- A balanced journal must have at least two positive-value lines.

### Lifecycle

- draft → submitted
- submitted → approved
- submitted → rejected (reason required)
- rejected → draft (explicit reopen, reason required)
- approved → posted (only after atomic batch commit)
- posted → reversed (only with a separately posted linked reversal)

Every transition returns a frozen snapshot with incremented version and appended lifecycle event. Posted content is not changed. Reversal is a new journal with same account/amount/dimensions, opposite side, and a reference to each original line. The original journal's reversed status is a separate lifecycle projection, persisted in the same transaction as the reversal journal.

### Posting batch and idempotency

- Batch contains 1–100 approved journals, no more than 5,000 total lines.
- All journals in one batch belong to the same ledger book and accounting period.
- Batch command includes a stable batch ID, 1–128 character idempotency key, actor, source, and RFC 3339 timestamp.
- Every prepared journal receives posting metadata and a posted lifecycle event.
- Reversal batches also include the immutable original journal snapshots transitioned to `reversed`.
- Canonical request fingerprint includes journal data, line values, context versions, chart version, and any original being reversed.
- Fingerprint is canonical JSON, not a cryptographic hash; adapters may hash it for indexing but must compare an equivalently collision-resistant representation.

The posting adapter's mandatory transaction contract is:
1. Enforce unique `(ledgerBookId, idempotencyKey)`.
2. Atomically persist the batch, all posted journals, and all original-journal reversal snapshots, or persist none.
3. Return the original committed result with `outcome: "replayed"` for the same key and same fingerprint.
4. Throw `JournalIdempotencyConflictError` when a key is reused with different content.
5. Protect concurrent requests from duplicate posting and never expose partial batches.

The engine prepares and validates the request and checks adapter result consistency; it does not provide a durable database-backed store.

## Resource bounds

- 1,000 lines per journal.
- 100 dimension assignments per journal line.
- 100 journals per posting batch.
- 5,000 lines per batch.
- Memo 512 characters; journal reference 128; line description 512.
- Lifecycle reason 1,000 characters.
- Idempotency key 1–128 characters.
- Stable IDs are caller-provided; journal number generation is application-owned.

## Failure model

Validation functions return deterministic, frozen path-addressable issues. Invalid factories/transitions throw JournalValidationError. Invalid state transitions throw JournalTransitionError. Reused idempotency key/payload conflicts use JournalIdempotencyConflictError. Malformed adapter outcomes use JournalPostingPortContractError. No implicit coercion or auto-correction is performed.

## Explicit non-goals

- General Ledger persistence, account activity queries, running balances, or Trial Balance.
- Period open/close status, lock/cutoff, late-entry handling, or carry-forward.
- Foreign-currency transactions, conversion, remeasurement, and rate selection.
- Accounting framework or tax interpretation and recognition policy.
- Source invoice, order, payment, payroll, asset, inventory, or bank transaction ownership.
- Database schema, persistence implementation, distributed lock, UI, authentication, authorization, and notification delivery.

## Alternatives considered

1. **Pure journal core plus atomic posting port (selected).** The domain prepares immutable posting snapshots and a deterministic request fingerprint; adapters provide durable uniqueness and transactionality.
2. **Embed a database or in-memory production store.** Rejected because Accounting Engine must remain persistence-independent and a process-local map cannot provide durable, concurrent idempotency.
3. **Allow mixed-currency lines and infer conversion.** Rejected because a functional currency does not define conversion rates, conversion dates, rounding policy, or FX recognition.
4. **Mutate posted journals to reverse them.** Rejected because posted journal content must remain immutable; reversal is a separate accounting event and journal.
5. **Build General Ledger and Trial Balance in the same phase.** Rejected because ledger projections and balance queries are the next roadmap milestone.

## Review and acceptance focus

- Draft may be incomplete; submission/approval/posting must reject an unbalanced journal.
- Header accounts and missing chart accounts cannot receive lines.
- Non-positive amounts and non-functional currencies are rejected.
- Amount totals remain exact above Number.MAX_SAFE_INTEGER.
- Transition functions preserve prior snapshots and append lifecycle events.
- Reversal lines exactly invert the original by account, amount, currency, side, and dimensions.
- A batch is constrained to one ledger book and one period.
- Reversal and original status update are included in the same atomic batch payload.
- Idempotent adapter contract covers identical replay, different-payload conflict, concurrency, and all-or-nothing persistence.

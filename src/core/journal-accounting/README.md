# Journal Accounting

> **Status:** Phases 2 and 4 merged; posting items support optional period-authorization/checklist references enforced by persistence. Package verification evidence remains pending.
> **Roadmap:** Phase 2 — Journal accounting and double-entry posting.

## Purpose and source-of-truth ownership

Journal Accounting owns the accounting journal aggregate: journal identity, classification, accounting dates, line account references, debit/credit sides, MajikMoney amounts, review/approval workflow, posting command preparation, posting batch contracts, and reversal lineage.

The journal is the controlled accounting instruction that becomes a posted accounting fact after an adapter atomically commits it. The domain does not own the source transaction. Invoices, orders, payment events, payroll results, asset movements, bank statements, and other operational records remain authoritative in their owning systems.

## Consumer workflow

1. Resolve the legal entity, ledger book, accounting basis, accounting period, functional currency, and chart version using Accounting Foundations and Chart of Accounts.
2. Create a journal draft using stable journal/line IDs, explicit accounting date, source references, actor/source audit metadata, account IDs, debit/credit sides, and positive MajikMoney amounts.
3. Allow the draft to be revised by the application while it is in draft status. The engine snapshots passed to factories and transitions are immutable.
4. Submit the journal. Submission requires at least two lines and exactly equal debit and credit totals.
5. Approve or reject the submitted journal. Rejected journals may be explicitly reopened as a new draft snapshot; the rejection event remains in the lifecycle history.
6. Prepare an atomic posting batch from approved journals. A batch is limited to one ledger book and one accounting period.
7. Commit through a JournalPostingPort implementation that enforces book-scoped idempotency and transactionally persists all journals or none.
8. For correction, create a separate reversal journal with opposite sides and exact original-line references. Include the original posted journal as `reversesJournal` on the posting item. The prepared batch then carries both the posted reversal and the original's new `reversed` lifecycle snapshot; the adapter must commit both atomically or persist neither.

## Money and balancing rules

Every journal line amount is a MajikMoney instance and represents a positive magnitude in minor units. The debit/credit side is carried separately. Negative or zero amounts are rejected.

This phase supports **functional-currency-only journals**. Every line currency code and minor-unit definition must match the selected ledger book's MajikMoney currency registry definition. No foreign-currency line, implicit conversion, rate selection, or cross-currency balancing is accepted. Foreign Currency Accounting is a later phase.

Debit and credit totals are accumulated with MajikMoney.add and compared using exact minor-unit BigInt values. JavaScript number arithmetic is never used for monetary totals. No rounding is applied by journal balance validation.

QuantiFi provides reusable date and financial calculation primitives. It does not own journal persistence, debit/credit invariants, or journal lifecycle, so this domain implements those accounting-specific contracts while continuing to use QuantiFi and MajikMoney foundations.

## Date and context rules

- `accountingDate` is required and must fall within the selected accounting period's inclusive-start/exclusive-end interval.
- `documentDate`, `transactionDate`, and `effectiveDate` are separate optional date-only fields. The engine does not substitute one for another.
- The selected chart must be effective on the journal accounting date.
- Journal entity, book, accounting basis, period, and chart IDs must match the resolved context.
- Each line must reference an existing `postable` account in the selected chart version. Header accounts cannot receive journal lines.
- Line-level dimensions are explicit. Controlled values are validated when their definitions are supplied, and definitions marked `isRequired` must be assigned on every line.

## Lifecycle and immutability

Supported statuses are `draft`, `submitted`, `approved`, `posted`, `rejected`, and `reversed`.

Allowed transitions:
- draft → submitted, only after exact balance validation;
- submitted → approved, after balance and reference revalidation;
- submitted → rejected, with a required reason;
- rejected → draft, through an explicit reopen event and reason;
- approved → posted, only as part of a committed posting batch;
- posted → reversed, only after a separately posted reversal journal exactly counteracts the original.

Each transition returns a new immutable snapshot with an incremented version and appended lifecycle event. The previously returned snapshot is unchanged. Posted journal content, line amounts, and account references are never edited or deleted. A reversal creates new accounting lines; it does not rewrite the original journal.

## Posting batches and idempotency

A prepared batch contains one or more approved journals, all for the same ledger book and accounting period. It carries a caller-supplied batch identifier, actor, source, request timestamp, and a 1–128 character idempotency key.

The canonical request fingerprint is a stable JSON representation, not a cryptographic digest. An adapter may hash it for indexing, but the adapter must compare the exact canonical payload or an equivalently collision-resistant representation.

A production JournalPostingPort adapter must enforce uniqueness by `(ledgerBookId, idempotencyKey)` and atomically:
- persist the batch, every posted journal, and every original-journal reversed snapshot, or persist none;
- return the original persisted result with outcome `replayed` for the same key and same fingerprint;
- throw `JournalIdempotencyConflictError` when the same key is used with a different fingerprint;
- prevent concurrent requests with the same key from creating duplicates.

The core package defines and validates the port contract but does not embed a database, distributed lock, storage registry, or in-memory production store. Durable idempotency depends on a compliant adapter.

## Failure behavior and bounds

Validation is deterministic and returns path-addressable issues. Factory and workflow boundaries throw `JournalValidationError` on invalid input. Invalid state transitions throw `JournalTransitionError`. Idempotency conflicts and adapter contract violations have dedicated typed errors.

- Up to 1,000 lines per journal.
- Up to 100 dimension assignments per line.
- Up to 100 journals per posting batch.
- Up to 5,000 total lines per posting batch.
- Memo: 512 characters; reference: 128; line description: 512.
- Lifecycle reason: 1,000 characters.
- Idempotency key: 1–128 characters.
- IDs are caller-supplied stable identifiers; this package does not generate global IDs or journal numbers.

## Related domains

- [Accounting Foundations](../accounting-foundations/README.md) supplies the legal entity, book, basis, period, dimensions, and functional currency.
- [Chart of Accounts](../chart-of-accounts/README.md) supplies account types, account hierarchy, postable account controls, and chart versions.
- [General Ledger](../general-ledger/README.md) owns the append-only ledger projections derived from committed journal postings.
- [Accounting Periods and Close](../accounting-periods-and-close/README.md) owns operational period controls, cutoffs, adjustment authorizations, close checklists, and reopen rules (Phase 4 merged in PR #5).
- QuantiFi remains the calculation layer; MajikMoney remains the currency and exact-arithmetic layer.

## Explicit non-goals

- General-ledger balance storage, account activity queries, trial balance, or opening-balance carry-forward.
- Accounting recognition and measurement rules for accruals/deferrals; period-control and cutoff policy belongs to Accounting Periods and Close.
- Foreign-currency journals, exchange-rate retrieval, conversion, or remeasurement.
- Tax calculation, framework interpretation, revenue recognition, or cost allocation policy.
- Operational invoice/order/payment/payroll/asset/inventory source records.
- Database schemas, transactions, message delivery, approval UI, identity authentication, or access control.

## Agent routing guidance

Start here when an accountant or source system must create, review, approve, reject, post, or reverse an accounting journal. Use Chart of Accounts to determine whether a line target is postable. Use Accounting Foundations to resolve the book, basis, period, currency, and dimensions. Include the optional period adjustment authorization or close-checklist identifier on a posting item when required by a registered period control. The persistence adapter enforces that reference atomically; this module does not own the policy or period-control lifecycle.

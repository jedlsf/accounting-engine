# Accounts Receivable

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side customer open items, outstanding balances, receipt allocations, aging, and receivable control-account positions.

## Public API

- `createReceivable` creates an immutable receivable from an external invoice/credit source reference.
- `allocateReceipt` applies a positive settlement amount immutably, with idempotent replay semantics.
- `calculateReceivableAging` groups outstanding balances by currency and due-date bucket.
- `calculateReceivableControlBalances` derives signed control-account balances with original document provenance.

## Boundaries

Customer and invoice master records, invoice issuance, credit decisions, collections, cash custody, and receipt execution remain source-system responsibilities. The module does not create/post journals automatically; callers must provide and retain the posted journal links through their accounting workflow.

## Integrity and non-goals

Amounts use MajikMoney; cross-currency settlement is rejected. Allocation keys are idempotent and conflicting replays fail. Settlement cannot exceed the outstanding balance. Due dates, source provenance, and document references are explicit. No tax, revenue-recognition, or collection policy is inferred.

## Related domains

Shared Subledger Accounting, General Ledger, Journal Accounting, Cash and Bank Accounting, Financial Accounting, and external CRM/billing systems.

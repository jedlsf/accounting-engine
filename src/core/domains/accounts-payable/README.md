# Accounts Payable

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side supplier open items, outstanding balances, payment allocations, aging, and payable control-account positions.

## Public API

- `createPayable` creates an immutable payable from an external supplier document reference.
- `allocatePayment` applies a positive payment allocation immutably, with idempotent replay semantics.
- `calculatePayableAging` groups outstanding balances by currency and due-date bucket.
- `calculatePayableControlBalances` derives credit-positive/credit-normal payable control positions using the shared signed convention.

## Boundaries

Supplier master data, procurement, purchase orders, invoice intake, payment approval, payment execution, and settlement infrastructure remain external. The module does not create/post journals automatically.

## Integrity and non-goals

Amounts use MajikMoney; implicit currency conversion is unsupported. Allocations cannot exceed the open balance. Duplicate settlement keys are idempotent only when payloads match; conflicting replays fail. No procurement, tax, or payment policy is inferred.

## Related domains

Shared Subledger Accounting, General Ledger, Journal Accounting, Cash and Bank Accounting, Expense Accounting, and external procurement/AP systems.

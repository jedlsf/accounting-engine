# Expense Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side prepaid and accrual schedules, expense recognition, explicit control and expense accounts, and posted journal provenance.

## Public API

- `createExpenseSchedule` creates a bounded immutable prepaid/accrual plan from explicit caller-approved amounts and a versioned policy reference.
- `recordExpenseRecognition` records an expense amount only when supported by a posted journal link to the configured expense account.

## Boundaries

Procurement, employee expense claims, payroll, tax computation, invoice lifecycle, cash settlement, and recognition-policy decisions remain external or separately owned. This domain does not automatically calculate accruals or deferrals.

## Integrity and non-goals

Planned amounts must sum exactly to the schedule total. Recognition cannot exceed each period's planned amount. Amounts use MajikMoney; source and journal lineage are retained. No tax or framework treatment is inferred.

## Related domains

Accounts Payable, Journal Accounting, General Ledger, Financial Accounting, and the independent Tax/Payroll/Procurement engines.

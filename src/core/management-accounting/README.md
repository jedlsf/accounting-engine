# Management Accounting

> Status: Implemented in Wave C. Public API: `@thezelijah/accounting-engine/management-accounting`.

## Purpose and ownership

Ledger-derived historical views grouped by explicit cost, profit, or responsibility centers, management dimensions, and caller-defined account classifications.

## Public API

- `calculateManagementAccountingView` projects posted General Ledger lines to defined centers and account categories for a bounded reporting period.
- `ManagementCenter` maps a controlled accounting dimension value to a versioned internal responsibility center.
- `ManagementAccountClassification` declares the category and positive debit/credit side for each account.

## Integrity and non-goals

No account type, normal balance, account name, or dimension value is used to infer presentation. Each row preserves journal ID, journal-line ID, posting batch, accounting date, source fingerprint, account, side, and exact signed minor-unit contribution. Management classifications and dimension mappings are caller-supplied. This is not a budget, forecast, KPI engine, or automated allocation model.

## Related domains

Accounting Foundations, General Ledger, Cost Accounting, Project Accounting, and external Budget Management / Financial Modeling systems.

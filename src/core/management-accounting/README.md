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

## MIS reporting boundary

This module supplies ledger-derived historical financial actuals grouped by explicit management centers and account classifications. It is a foundation for a future MIS Reporting composition layer, not a complete MIS engine. Operational KPIs (sales volumes, headcount, production/service measures and similar inputs) must arrive through explicit source integrations with provenance. Budgets, budget versions, commitments, forecasts, scenarios and budget-versus-actual calculations belong to Budget Engine. Budget Engine depends on Accounting Engine and consumes its public posted actuals/accounting-context contracts; Accounting Engine has no reverse dependency or Budget Engine callback.


This module supplies ledger-derived historical financial actuals grouped by explicit management centers and account classifications. It is a foundation for a future MIS Reporting composition layer, not a complete MIS engine. Operational KPIs (sales volumes, headcount, production/service measures and similar inputs) must arrive through explicit source integrations with provenance. Budgets, budget versions, commitments, forecasts, scenarios and budget-versus-actual calculations belong to Budget Engine. Budget Engine depends on Accounting Engine and consumes its public posted actuals/accounting-context contracts; Accounting Engine has no reverse dependency or Budget Engine callback.

No account type, normal balance, account name, or dimension value is used to infer presentation. Each row preserves journal ID, journal-line ID, posting batch, accounting date, source fingerprint, account, side, and exact signed minor-unit contribution. Management classifications and dimension mappings are caller-supplied. This is not a budget, forecast, KPI engine, or automated allocation model.

## Related domains

Accounting Foundations, General Ledger, Cost Accounting, Project Accounting, and external Budget Management / Financial Modeling systems.

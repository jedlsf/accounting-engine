# Project Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Ledger-derived project actuals for revenue, direct cost, indirect cost, work-in-progress, and project contribution, grouped by a controlled project dimension.

## Public API

- `calculateProjectAccountingView` calculates a project financial view for one entity/book/basis, period, currency, and project dimension value.
- `AccountingProjectReference` binds an external project reference to an explicit versioned accounting dimension mapping.
- `ProjectAccountClassification` assigns each account a project category and positive debit/credit side.

## Integrity and non-goals

Only posted General Ledger facts matching exact book/entity/basis/dimension/date scope contribute. Output preserves journal IDs, line IDs, batch IDs, dates, categories, sides, signed minor-unit amounts, and source fingerprints. Contribution is revenue less direct and indirect costs; WIP is reported separately. No budgets, forecasts, estimates, percentage-of-completion, resource plans, or automatic capitalization/recognition are inferred.

## Related domains

Management Accounting, Cost Accounting, General Ledger, Financial Accounting, and external project-management/budget systems.

# MIS Reporting

> Status: Source-linked composition foundation implemented. It does not calculate financial actuals or external operational/planning series.

## Ownership

MIS Reporting composes one complete, revision-pinned Accounting Actuals snapshot with caller-supplied operational KPI, budget, commitment, forecast, and scenario series. It preserves their different source categories and report period without recalculating or reclassifying values.

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported.

## Public API

- `MISReportInput` and `MISReport`
- `MISExternalSeries`, `MISMetric`, and the money/quantity/boolean value variants
- `createMISReport(input)`
- `validateMISReportInput(input)`
- `MIS_REPORTING_LIMITS` and `MISReportingValidationError`

## Source and classification rules

- Financial actuals must be the frozen, complete, unfiltered, ungrouped snapshot returned by `readAccountingActuals`; the Trial Balance must include zero-balance postable accounts. Validation checks declared scope and internal Trial Balance consistency but does not authenticate the snapshot's origin.
- Every external series names its owner, source revision, exact source record, and kind. Every metric also retains its own source reference and date.
- Money metrics use MajikMoney and must match the actuals functional currency. Quantity metrics use a canonical decimal string and explicit unit.
- Metric dates must fall within the actuals period. No cross-currency conversion, aggregation, projection, or trend calculation occurs.
- Budget, commitment, forecast, and scenario series are external data labels only. Their records, approvals, planning logic, and calculations remain with Budget Engine or their authoritative source systems.
- The result is a composition snapshot, not an assurance opinion, forecast, recommendation, or framework-completeness conclusion.

## Limits and non-goals

Series and metric counts, identifiers, labels, decimal lengths, and source references are bounded. The module does not own operational KPIs, create budgets, calculate commitments/forecasts/scenarios, or connect to external systems. Immutable MIS compositions can be persisted through `store.reporting.misReports`. The default repository is process-local in-memory; consumers needing durable retention must provide a durable `ReportingPersistenceAdapter` implementation.

## Related domains

- Accounting Actuals provides the complete posted financial facts and source/projection revisions.
- Management Accounting provides ledger-derived historical views; it does not calculate budgets or operational KPIs.
- Budget Engine owns budgets, approvals, commitments, forecasts, scenarios, and budget-versus-actual calculations.

# Cost Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side classification and reporting of actual posted costs, plus exact comparison with caller-supplied standard cost.

## Public API

- `calculateCostAccountingReport` classifies posted General Ledger activity using explicit account categories and positive-side conventions, retaining source journal-line references.
- `calculateCostVariance` calculates actual-minus-standard variance in exact minor units, preserving provenance for the standard-cost source.

## Boundaries

Enterprise cost objects, cost pools, allocation drivers, bill-of-materials, overhead absorption, activity-based costing, and full product costing belong in the independent Costing Engine. Accounting Engine records actual ledger facts and compares them with validated external standards or targets.

## Integrity and non-goals

No cost classification or presentation side is inferred from account type/normal balance. All monetary arithmetic uses MajikMoney and BigInt minor units. The module does not create a cost model or allocate indirect costs.

## Related domains

Inventory Accounting, Management Accounting, Project Accounting, General Ledger, QuantiFi, and the independent Costing Engine.

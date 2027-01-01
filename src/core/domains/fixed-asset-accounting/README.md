# Fixed Asset Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side fixed asset snapshots, explicit depreciation schedule inputs, and recognition records linked to posted journal lines.

## Public API

- `createFixedAsset` creates an immutable accounting register record with explicit accounts, gross cost, accumulated depreciation, residual value, useful life, method code, policy version, and source provenance.
- `createDepreciationSchedule` validates an ordered bounded schedule of caller-calculated positive period amounts and the remaining depreciable-base ceiling.
- `recordDepreciation` records a recognized amount only when a matching posted journal link is supplied.

## Boundaries

Physical asset custody, maintenance, asset discovery, valuation appraisal, impairment methodology, useful-life estimation, and formula selection are not owned here. QuantiFi remains the calculation layer where a matching formula exists.

## Integrity and non-goals

Policy ID/version and all dates are explicit. Schedule lines must fit the remaining depreciable base and recognized amounts cannot exceed a planned line. Journal links retain source posting lineage. The engine does not choose straight-line, reducing-balance, units-of-production, tax, or framework treatment.

## Related domains

Accounting Foundations, Journal Accounting, General Ledger, Financial Accounting, Shared Subledger Accounting, and QuantiFi.

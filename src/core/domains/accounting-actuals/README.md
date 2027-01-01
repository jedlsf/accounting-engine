# Accounting Actuals

## Ownership

Accounting Actuals exposes a stable read snapshot of committed posted journals and their General Ledger projection. It is intended for downstream consumers such as Budget Engine; this package has no Budget Engine dependency or callback.

## Public API

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported.

- `AccountingActualsQuery` and `AccountingActualsSnapshot`
- `readAccountingActuals(store, query)`
- `ACCOUNTING_ACTUALS_LIMITS`
- `AccountingActualsValidationError`

## Read and completeness contract

The caller supplies the exact entity/book/basis/period context, chart version, as-of date, and Trial Balance stage. The reader pages through complete journal and ledger histories, checks their revisions before and after the read, rebuilds the expected ledger projection from authoritative posted journal snapshots, and rejects any missing, orphaned, duplicated, or mismatched ledger line. The returned Trial Balance is unfiltered and includes zero-balance postable accounts. The actuals posting list retains reversals, adjustments, dimensions, currencies, journal/line/batch IDs and source fingerprints; it includes only postings dated on or before the explicit as-of date.

`sourceHistoryFingerprint` is a stable canonical representation, not a cryptographic digest. Revisions and the fingerprint make the captured read reproducible; they do not prove provider durability, authorization, tenant isolation, or external source authenticity. Database-specific adapters must still satisfy transaction, concurrency, recovery, and migration guarantees independently.

## Boundaries

No drafts, submitted journals, forecasts, commitments, budgets, or budget workflows are included. No currency conversion, account classification inference, Budget Engine import, or bridge callback is provided. A filtered query is not represented as a complete snapshot.

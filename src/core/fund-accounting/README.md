# Fund Accounting

Fund Accounting provides a bounded, source-linked representation of fund definitions and already-posted fund-balance movements. It is intended for fund-level balance tracking where the caller supplies the restriction classification, policy reference, source evidence and posting context.

## Implemented scope

- Immutable fund definitions scoped to one legal entity, ledger book, accounting basis and control account.
- Explicit unrestricted, donor-restricted, statutory-restricted and board-designated classifications.
- Required source/designation reference for restricted funds.
- Approved, effective-dated fund-accounting policy binding.
- Positive MajikMoney movements with an explicit increase/decrease direction and source provenance.
- Exact posted journal-line matching for entity, book, basis, control account, currency, date, source event and amount.
- Deterministic BigInt minor-unit aggregation into immutable, date-pinned balance projections.
- Duplicate movement and reused journal-line rejection, movement count limits, and non-negative closing-balance enforcement.

## Public API

Import from the package's fund-accounting subpath or the curated package root.

- FundDefinition, FundMovement, FundBalanceProjection
- FundRestrictionKind, FundMovementKind, FundMovementDirection
- FundAccountingValidationError, FUND_ACCOUNTING_LIMITS
- validateFundDefinition(input)
- createFundDefinition(input)
- validateFundMovement(fund, movement)
- createFundMovement(fund, input)
- projectFundBalance(fund, movements, asOfDate)

## Accounting and ownership boundaries

The caller determines whether a fund is unrestricted, donor-restricted, statutory-restricted or board-designated and supplies the supporting reference. The explicit movement direction is caller-attested; it is not inferred from the linked journal debit/credit side. A journal link proves only the exact posted line reference supplied to the SDK; it does not independently query or authenticate the ledger.

The projection includes only posted movements on or before its cut-off date. It uses exact minor-unit arithmetic and preserves the original movement/source/journal lineage. Source fund and General Ledger records are never modified.

This first slice does not decide donor or statutory restriction terms, determine when a restriction is satisfied, approve restriction releases, pair or balance transfers between funds, allocate shared costs, generate or post journals, reconcile the aggregate to a complete General Ledger control-account history, prepare nonprofit statements, implement a jurisdiction-specific fund framework, or provide professional assurance. Those workflows require separately scoped source contracts, accounting policy and qualified review.

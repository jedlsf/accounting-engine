# Fund Accounting

Fund Accounting provides a source-linked representation of fund definitions, posted fund movements, controlled restriction releases, paired inter-fund transfers, and reconciliation against a verified General Ledger control balance.

## Implemented scope

- Immutable fund definitions scoped to one legal entity, ledger book, accounting basis and control account.
- Explicit unrestricted, donor-restricted, statutory-restricted and board-designated classifications.
- Required source/designation reference for restricted funds.
- Approved, effective-dated fund-accounting policy binding.
- Positive MajikMoney movements with an explicit increase/decrease direction and source provenance.
- Exact posted journal-line matching for entity, book, basis, control account, currency, date, source event and amount.
- Deterministic BigInt minor-unit aggregation into immutable, date-pinned balance projections.
- Paired inter-fund transfer validation: same entity/book/basis/currency/date, equal amounts, opposite fund-balance directions, exact posted journal evidence and sufficient source-fund balance.
- Restriction-release evidence: effective-dated caller-supplied terms, declared conditions, source-linked condition evidence, distinct approver attestations and a paired movement into an unrestricted fund.
- Exact fund-to-General-Ledger control-balance comparison against a caller-verified, revision-pinned and fundId-scoped ledger snapshot.
- Duplicate movement/journal-line rejection, bounded histories, exact currency identity and non-negative closing-balance enforcement.

## Public API

Import from the package's fund-accounting subpath or the curated package root.

- FundDefinition, FundMovement, FundBalanceProjection
- FundTransferInput, FundTransferRecord, FundRestrictionTerms
- FundRestrictionConditionEvidence, FundRestrictionReleaseApproval, FundRestrictionReleaseRecord
- FundGeneralLedgerControlBalance, FundGeneralLedgerReconciliation
- FundAccountingValidationError, FUND_ACCOUNTING_LIMITS
- validateFundDefinition(input), createFundDefinition(input)
- validateFundMovement(fund, movement), createFundMovement(fund, input)
- projectFundBalance(fund, movements, asOfDate)
- recordFundTransfer(sourceFund, destinationFund, input)
- validateFundRestrictionTerms(fund, terms)
- recordFundRestrictionRelease(sourceFund, destinationFund, input)
- validateFundGeneralLedgerControlBalance(projection, input)
- reconcileFundBalanceToGeneralLedger(projection, input)

## Accounting and ownership boundaries

The caller determines whether a fund is unrestricted, donor-restricted, statutory-restricted or board-designated and supplies the supporting source reference, restriction terms, declared conditions, condition evidence and approval attestations. The SDK checks structural completeness, scope, effective dates, event identity and separation between requester and approver; it does not interpret donor/statutory terms, authenticate approvers, or decide whether conditions are legally satisfied.

Transfers and releases require both already-posted fund-control journal lines. The SDK never creates or posts a journal and never changes either source fund or the General Ledger. The paired transfer is represented as equal and opposite fund movements in the same entity/book/basis/currency/date scope.

General Ledger reconciliation accepts a caller-verified balance snapshot, not a live ledger repository. The caller must scope that snapshot to the exact fundId (including the appropriate fund dimension when the control account aggregates funds), normalize the control account's natural debit/credit side to a positive fund-equivalent amount, and supply the exact ledger revision and provenance. A mismatch is preserved as an exception; the SDK never forces a balance or posts an adjustment.

This module is not a complete nonprofit, grant-management, donor-compliance, cooperative, public-sector, or jurisdiction-specific fund accounting framework. Qualified accounting/legal review remains separate from software validation.

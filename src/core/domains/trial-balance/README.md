# Trial Balance

> Status: Implemented in Phase 3; full package verification is pending.
> Package import: use the root package or `@thezelijah/accounting-engine/domains`. This domain is not a separate package subpath.

## Purpose and ownership

Trial Balance owns account-level debit/credit aggregation over a selected ledger book and accounting period. It is a deterministic read projection over General Ledger postings; it does not create journals, post entries, close periods, or determine accounting recognition policy.

## Public surface

- `TrialBalanceStage`
- `TrialBalanceQuery` and `TrialBalanceCalculationInput`
- `TrialBalanceDimensionValue`, `TrialBalanceRow`, and `TrialBalance`
- `TrialBalanceValidationError`
- `calculateTrialBalance(input)`

Use `AccountingStore.queryTrialBalance(query)` to read General Ledger history through the configured persistence adapter and calculate the result. Use `calculateTrialBalance` directly when the caller already has a complete General Ledger history.

## Trial Balance stages

| Stage | Included journal classifications |
|---|---|
| `unadjusted` | General, opening, and system activity; excludes adjusting and closing journals |
| `adjusted` | Unadjusted activity plus adjusting journals; excludes closing journals |
| `post-closing` | Adjusted activity plus actual posted closing journals |

A reversal inherits the effective classification of its original journal. This rule also applies through reversal chains. If the original is missing or lineage is cyclic, the calculation fails instead of guessing.

The engine never synthesizes an income-summary or retained-earnings closing journal. A post-closing Trial Balance includes only closing journals that have actually been posted.

## Period and opening-balance rules

- The query requires a resolved `AccountingContext`, a matching chart-of-accounts version, an explicit `asOfDate`, and complete relevant General Ledger history for the book.
- The selected period is half-open: `[startDateInclusive, endDateExclusive)`.
- Opening balances aggregate all posted activity strictly before the selected period start.
- Current-period activity includes postings from the period start through `asOfDate`, inclusive.
- A posting on `endDateExclusive` is outside the period.
- Opening journals remain ordinary posted journal history; they are not a separate balance-seed bypass.

## Row and reconciliation semantics

Each row is keyed by account and optional dimension grouping. It contains:
- opening debit and credit balances;
- period debit and credit movements;
- ending debit and credit balances;
- signed net balance in exact minor units;
- account code/name/type and normal-balance metadata.

Balances are raw debit/credit positions. Normal balance is presented for context and does not silently flip or net the reported side.

The result includes total ending debit and credit balances and `balanced`. If the included ledger facts do not reconcile, the result reports `balanced: false`; it does not silently repair the totals.

## Dimension and account filters

- Every supplied dimension filter must match (AND semantics).
- `groupByDimensionIds` splits accounts into distinct dimension combinations.
- Missing dimension assignments form an explicit unassigned group.
- Zero-balance accounts are omitted by default and included with `includeZeroBalances: true`.
- Account filters must resolve to postable accounts in the selected chart.

## Monetary precision

All currency-bearing row and total values use MajikMoney in the book's functional currency. Aggregation uses BigInt minor units; no JavaScript number conversion, implicit rounding, or exchange-rate selection occurs. One pure calculation is limited to 1,000,000 postings, and reversal lineage traversal is limited to 128 links.

## Related modules

- [General Ledger](../general-ledger/README.md) supplies immutable posted facts.
- [Accounting Foundations](../accounting-foundations/README.md) supplies period, book, basis, currency, and context.
- [Chart of Accounts](../chart-of-accounts/README.md) supplies row identity and account classification.
- [Accounting Periods and Close](../accounting-periods-and-close/README.md) will own future period status, cutoff, and close workflow.

## Explicit non-goals

- Posting or changing journals.
- Creating closing journals or calculating automatic closing entries.
- Period open/close status, posting lock, late-entry policy, or close approvals.
- Financial statement mapping or framework-specific presentation.
- Tax, foreign currency, or regulatory filing.

## Agent routing guidance

Use Trial Balance for unadjusted, adjusted, post-closing, period-end, or dimension-filtered account totals. Use General Ledger for transaction-level account activity. If a closing journal must be created, route that workflow through Journal Accounting and the future Periods and Close domain; do not synthesize it in this calculation.

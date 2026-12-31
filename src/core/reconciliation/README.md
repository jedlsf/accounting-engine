# Reconciliation

> **Status:** Wave E unified reconciliation foundation implemented. The module produces immutable, source-versioned reconciliation snapshots; it does not post adjustments or write to source systems.

## Ownership

Reconciliation compares caller-normalized source-side balances or movements with a complete, revision-pinned Accounting Actuals snapshot. The actuals snapshot must come from `readAccountingActuals`, which verifies posted journal history against the General Ledger projection. Reconciliation owns exact aggregation, explicit one-to-one matching, variance reporting, and exception preservation. Original source systems remain authoritative for their source records.

## Supported first-party normalizers

- Bank statement imports become signed cash movements: inflow increases the bank asset (debit-positive); outflow decreases it (credit-negative). The caller chooses transaction date or value date.
- AR/AP open items become signed outstanding control positions: receivables debit-positive, payables credit-negative.
- Subledger control balances retain their supplied signed minor-unit totals.
- Inventory valuation snapshots map to their explicit inventory control accounts.
- Fixed assets map gross cost and accumulated depreciation to their explicit GL accounts; at most one selected depreciation-schedule version is accepted to avoid double counting.
- Trial Balance snapshots can be converted to account-level ending positions.
- Financial-statement detail lines can be independently recomputed from the exact Trial Balance and mapping set; caller-supplied or externally sourced lines remain explicitly unassessed.

## Matching and status

Only a caller-supplied identical matching reference can form a line-level match. A match is accepted only when the account, currency, signed amount, and accounting date also agree. Duplicate references are ambiguous; missing counterparts and value conflicts remain exceptions.

Account/currency totals are compared using canonical signed minor-unit integers. The run becomes incomplete if the source extraction declares itself incomplete, out-of-balance when any account variance is non-zero, and requires-review when explicit matching references produce unresolved exceptions.

## Invariants and non-goals

- No fuzzy, date-window, narrative, or amount-only matching is inferred.
- No currency conversion, rounding, automatic tolerance, forced balance, or balancing journal is created.
- Reconciliation never mutates journals, General Ledger rows, bank lines, open items, inventory, or asset registers.
- A balanced aggregate is not proof that source records are authentic or complete; the run retains source revisions/fingerprints supplied by the caller.
- Reconciliation consumes verified actuals and retains both journal-history and projection revisions.
- Provider durability and concurrency remain the responsibility of the selected persistence implementation.

## Persistence

Use `store.reporting.reconciliationRuns` for immutable versioned snapshots. The default in-memory adapter is process-local. A durable provider must implement the reporting snapshot repositories and prove its guarantees independently.

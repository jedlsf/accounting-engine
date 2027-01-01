# Intercompany Accounting

> **Status:** Public bounded Wave D domain proposed in PR #33. The module extracts the reciprocal balance prototype and adds explicit ledger scope, source ingestion, counterparty confirmations, partial settlements, and mismatch-preserving reconciliation. Verification and merge remain pending.

## Purpose

Intercompany Accounting records the accounting-side view of amounts due from or due to another legal entity. It retains each entity's own book, accounting basis, accounting period, control account, source evidence, posted journal evidence, confirmations, and settlement history.

Import from the package root or `@thezelijah/accounting-engine/intercompany-accounting` after PR #33 is merged and package verification passes.

## Public contracts and functions

- `IntercompanyBalanceInput` and immutable `IntercompanyBalanceSnapshot`
- `IntercompanyLedgerSnapshot` for one entity/book/basis/functional-currency/period/as-of-date ingestion scope, with append-only successor updates
- `IntercompanySettlementInput` and `IntercompanySettlementResult`
- `IntercompanyConfirmationInput` and `IntercompanyConfirmationResult`
- `IntercompanyBalanceMatch` and `IntercompanyReconciliationException`
- `createIntercompanyBalanceSnapshot(input)`
- `validateIntercompanyBalanceInput(input)`
- `validateIntercompanyBalanceSnapshot(balance)`
- `recordIntercompanySettlement(balance, input)`
- `recordIntercompanyConfirmation(balance, input)`
- `createIntercompanyLedgerSnapshot(input)`
- `recordIntercompanyBalance(ledger, balance)`
- `validateIntercompanyLedgerSnapshot(ledger)`
- `matchIntercompanyBalances(left, right)`
- `INTERCOMPANY_ACCOUNTING_LIMITS`
- `IntercompanyAccountingValidationError`

## Invariants

- A balance identifies both legal entities and carries exact entity, book, accounting-basis, accounting-period, control-account, functional-currency, original transaction-date, and as-of-date context.
- The captured accounting period must belong to the same book and contain the balance as-of date. The original transaction date and retained historical settlements may predate that period, but must not follow the as-of date.
- The original balance and every settlement retain source provenance and exact posted journal-line identity, including scope, account, side, amount, posting batch, actor and request fingerprint.
- A settlement must reduce the original control-account side, fall on or after the original transaction date and on or before the balance as-of date, use the same currency, and not exceed the remaining balance. Historical settlements may predate the period containing the balance as-of date.
- Settlement idempotency keys and source event IDs are unique within a balance. An identical retry returns the current snapshot as `replayed`; reuse with different content is a conflict.
- Counterparty confirmations are append-only and must come from the named counterparty for the same as-of date. Confirmed amounts are not silently substituted for the entity's own books.
- Matching requires reciprocal entities, the same transaction reference, opposite receivable/payable perspective, compatible accounting-period windows, the same as-of date, and the same currency. Exact variance and confirmation differences remain explicit exceptions.
- Ledger ingestion is scoped to one entity/book/basis/functional currency/period/as-of date. Each balance must use the exact period snapshot and as-of date. Identical complete source replays are idempotent; append-only successor snapshots may update the existing balance; altered original balance evidence or rewritten/removed history is rejected.
- Every currency-bearing runtime value uses MajikMoney. Snapshots are detached and immutable.

## Workflow

1. Create each entity's source-side balance from an approved intercompany policy, source provenance, selected period, and exact posted journal link.
2. Import it into the matching entity/book/basis/period/as-of-date ledger snapshot with `recordIntercompanyBalance`.
3. Record a counterparty confirmation or dispute against the same as-of date.
4. Apply zero or more posted partial settlements with `recordIntercompanySettlement`; submit each successor balance back through `recordIntercompanyBalance`, which permits only append-only settlement/confirmation history updates.
5. Compare the two reciprocal balance snapshots with `matchIntercompanyBalances`, retaining amount, currency, period, context, and confirmation exceptions.

The returned snapshots are caller-persisted values. This module does not add a persistence repository, query an external ledger, authenticate external confirmations, or post journals.

## Scope boundaries

- No legal-entity master data, relationship ownership, control determination, group membership, consolidation method, ownership percentage, or non-controlling-interest calculation.
- No currency conversion or foreign-operation translation. The two sides must be in the same currency to match.
- No automatic journal creation, settlement execution, cash movement, elimination generation, or reversal.
- No consolidation worksheet, consolidated financial statements, nested groups, acquisition accounting, goodwill, impairment, or disclosures.
- The caller remains responsible for source completeness, confirmation authority, policy selection, period close state, and transaction classification.
- This is an accounting-record and matching foundation, not a legal opinion, full PFRS/IFRS treatment, or professional assurance.

## Related domains

- [Consolidation Accounting](../specialized-accounting/README.md) remains an internal prototype and will be handled separately.
- [Foreign Currency Accounting](../foreign-currency-accounting/README.md) owns exact FX quote and remeasurement evidence.
- [Lease Accounting](../lease-accounting/README.md) owns lease measurement and recognition evidence.
- [Subledger Accounting](../subledger-accounting/README.md) owns shared source provenance and posted journal links.
- [Reconciliation](../reconciliation/README.md) owns generic source-to-actuals matching.

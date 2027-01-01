# Shared Subledger Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Shared accounting contracts for source provenance, subledger control balances, journal links, and exact reconciliation against the append-only General Ledger. It also provides common open-item mechanics used by Accounts Receivable and Accounts Payable.

## Public API

- `createSubledgerProvenance` and `createSubledgerControlBalance` validate and freeze source snapshots.
- `reconcileSubledgerControlAccounts` compares signed debit-positive/credit-negative subledger balances to complete General Ledger history, returning exact variance and journal-line lineage.
- `SubledgerJournalLink` links a subledger event to the posted journal line and batch that records its accounting effect.
- Shared open-item types and factories support idempotent settlement allocation, aging, and control-balance aggregation.

## Integrity rules

- Monetary amounts use MajikMoney; reconciliation compares canonical minor-unit integer strings with BigInt.
- Every source snapshot retains source system, record/version, event, fingerprint, capture time, actor, and optional correlation ID.
- Reconciliation uses an explicit book, entity, basis, control account, currency, and as-of date. The caller supplies complete ledger history, including opening history.
- An exact match is reported only when both signed minor-unit balances are equal. An out-of-balance result preserves the variance; it is never silently adjusted.
- Duplicate journal-line identities and inconsistent matching context are rejected.
- Inputs are bounded; reconciliation is a calculation contract, not a persistence adapter.

## Reconciliation Framework boundary

The current reconciler is an exact subledger-control-account comparison over caller-supplied complete General Ledger history. It is not yet the unified Reconciliation Framework described in [Reporting and Assurance](../../../docs/architecture/REPORTING_AND_ASSURANCE.md). Bank matching, statement equations and future asset/inventory/intercompany/migration reconciliations have separate contracts and must retain their domain-specific sources and exceptions.

## Non-goals

No generic journal creation, automatic control-account discovery, currency conversion, bank connectivity, collection/payment execution, entity eligibility, accounting-policy interpretation, or database persistence.

## Related domains and routing

Use Accounts Receivable / Accounts Payable for customer and supplier open items; Cash and Bank Accounting for statement matching; fixed asset, inventory, revenue, and expense modules for their schedules; Management, Cost, and Project Accounting for ledger-derived internal views. General Ledger remains the source of posted accounting facts.

## Agent guidance

Start with the owning subledger module. Use this shared package only for provenance contracts, subledger-to-GL comparison, or the shared open-item model. Never build an accounting effect by directly mutating a control balance; use Journal Accounting and retain its posted journal link.

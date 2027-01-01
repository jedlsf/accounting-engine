# Intercompany Accounting

> **Status:** Existing bounded Wave D balance, settlement and confirmation contracts are extended in the Wave K implementation branch with batch reconciliation workflows. Final typecheck, tests, build, packed-consumer verification and qualified review remain pending.

## Purpose

Intercompany Accounting records each legal entity's own reciprocal balance, source evidence, posted journal links, confirmations and settlement history. Wave K adds a date-pinned reconciliation run over a caller-supplied balance population without silently correcting either entity's books.

The public API is exposed through `@thezelijah/accounting-engine/domains` and the root facade. Source lives in `src/core/domains/intercompany-accounting/`.

## Public contracts and functions

The existing contracts include `IntercompanyBalanceSnapshot`, `IntercompanyLedgerSnapshot`, `IntercompanySettlementInput`, `IntercompanyConfirmationInput`, `IntercompanyBalanceMatch` and `IntercompanyReconciliationException`.

Wave K adds:

- `IntercompanyReconciliationRun` — exact cut-off, source and paired-balance counts, reciprocal match records, exceptions, source references, completion status and version.
- `reconcileIntercompanyBalances(input)` — deterministic reconciliation across supplied entity balances, retaining missing/ambiguous counterparties, invalid/duplicate snapshots, unmatched amounts, disputed/pending confirmations and exact variances.
- `IntercompanyReconciliationPair` and `IntercompanyReconciliationRunException` — source-linked paired outcomes and unresolved exceptions.

The existing `matchIntercompanyBalances`, `recordIntercompanySettlement`, `recordIntercompanyConfirmation`, `recordIntercompanyBalance` and ledger snapshot APIs remain available.

## Invariants

- All balances in a reconciliation run use the exact same as-of date.
- Reciprocal matching requires the named counterparty, inverse receivable/payable view and matching transaction reference; ambiguity is an exception, not an auto-match.
- A pair is complete only when amount/currency/context match and required confirmation is recorded. The SDK never synthesizes counterparty confirmation.
- Duplicate IDs, invalid input, unmatched pairs and non-confirmed results remain visible in the run.
- The caller supplies the complete source population; the SDK does not query entity ledgers or persistence.
- The run is a detached immutable result. It does not net or alter entity balances and does not generate postings.

## Workflow

1. Ingest each entity's source balance through its entity/book/basis/period ledger snapshot.
2. Preserve posted journal, source provenance, settlement and confirmation evidence.
3. Run `reconcileIntercompanyBalances` for a single reporting cut-off.
4. Resolve exceptions in the consuming workflow and record any approved counterparty decision explicitly.
5. Supply only reviewed, matched evidence to consolidation when elimination is considered.

## Scope boundaries

Intercompany Accounting owns reciprocal balance and reconciliation mechanics. Consolidation Accounting owns group perimeter, nested ownership, NCI, elimination proposals/reversals and consolidated statement projections. FX translation must be performed with explicit quote and presentation-book evidence before balances expressed in different currencies are compared.

This module does not determine legal control, ownership, transfer pricing, eliminate or net a balance automatically, create journals, or make a claim about PFRS/IFRS consolidation compliance. Source completeness, counterparty authority, group policy and qualified review remain caller responsibilities.

## Related domains

- [Consolidation Accounting](../consolidation-accounting/README.md)
- [Foreign Currency Accounting](../foreign-currency-accounting/README.md)
- [Lease Accounting](../lease-accounting/README.md)
- [Subledger Accounting](../subledger-accounting/README.md)
- [Reconciliation](../reconciliation/README.md)
- [Wave K plan](../../../../docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md)

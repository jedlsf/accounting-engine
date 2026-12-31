# Consolidation Accounting

> **Status:** Public bounded foundation proposed in PR #34. It provides an explicitly scoped, reproducible balance projection from complete caller-supplied entity snapshots, externally applied consolidation methods, independently recomputed FX conversions, and already-posted elimination journal lines. It is not a complete consolidation or financial-reporting solution.

## Purpose

Consolidation Accounting owns the accounting-side perimeter snapshot and the evidence-backed aggregation of entity balances into a consolidation book. It depends on caller-resolved legal/control determinations and source-system snapshots. It does not decide whether an investor controls an investee, select a consolidation method, calculate ownership or non-controlling interests, translate foreign operations without supplied rate evidence, generate elimination journals, or prepare complete consolidated financial statements.

## Public contracts

- `ConsolidationScopeSnapshot` — parent consolidation book/basis, reporting currency, reporting period, cut-off date, effective-dated entity memberships, approved policy, provenance and immutable version.
- `ConsolidationEntityScope` — one caller-resolved entity/book/basis relationship, method, ownership percentage and effective window.
- `ConsolidationBalanceComponent` — one source-account balance mapped to a consolidation account, with explicit method-application evidence and either same-currency equality or recomputable FX translation.
- `ConsolidationBalanceComponentSet` — one caller-attested complete source snapshot for an in-scope entity/book/basis at the exact group cut-off.
- `ConsolidationEliminationEvidence` — one already-posted consolidation-book account effect linked to exact journal-line, account, amount, side, date and source evidence.
- `ConsolidatedBalanceProjection` — deterministic signed account totals and retained source/elimination lineage.

## Public functions

- `validateConsolidationScopeInput(input)`
- `createConsolidationScopeSnapshot(input)`
- `validateConsolidationScopeSnapshot(scope)`
- `validateConsolidationBalanceComponent(scope, component)`
- `createConsolidationBalanceComponent(scope, component)`
- `validateConsolidationBalanceComponentSet(scope, sourceSet)`
- `createConsolidationBalanceComponentSet(scope, sourceSet)`
- `validateConsolidationEliminationEvidence(scope, elimination)`
- `createConsolidationEliminationEvidence(scope, elimination)`
- `projectConsolidatedBalances(scope, completeEntitySnapshots, postedEliminations)`

## Core invariants

1. The parent occurs exactly once and uses the consolidation book/basis, full method and 100% scope share. Every membership is unique, effective at the cut-off and backed by source provenance.
2. The consolidation policy is approved, effective at the cut-off, and bound to the parent entity, consolidation book/basis and `consolidation-accounting` subject. Every member uses the same accounting basis; basis conversion or GAAP adjustment is outside this slice.
3. Every included entity supplies exactly one caller-attested complete component set at the same cut-off. Each component must match that entity's exact book/basis membership.
4. Every component explicitly attests that the caller already applied the selected full, proportionate or equity method. The module records the decision and evidence; it does not calculate or approve the method.
5. Same-currency balances must remain exactly equal. Cross-currency balances require a `closing` FX quote dated at the exact consolidation cut-off, with direction and source-book policy scope matching the component; conversion is recomputed through the public Foreign Currency Accounting API using explicit rounding.
6. All monetary inputs and projection totals use `MajikMoney`; grouping uses exact `BigInt` minor-unit arithmetic. The output is sorted by consolidation account and retains detached immutable source evidence.
7. An elimination is accepted only as an already-posted debit/credit line in the parent consolidation book. Its currency, account, amount, side, date, journal identity and event provenance must match exactly, and each source entity must be in the effective group perimeter on the elimination date. Duplicate elimination IDs or journal lines are rejected.
8. Entity books and source histories are never modified. The projector only returns an immutable read model.

## Period and completeness boundary

This first public slice projects a balance-sheet cut-off, not period activity or an income statement. Each entity snapshot must be stated at the exact same `asOfDate`; the date must fall inside the selected half-open reporting period. The `complete: true` value is a caller attestation backed by source provenance, not an independent proof that the source ledger was complete. The consumer remains responsible for extraction completeness, chart mapping approval, exchange-rate selection, method application and approval of elimination entries.

## Explicit non-goals

- Legal-control, group-membership, consolidation-method, ownership and NCI determinations.
- Automatic proportionate/equity method calculations or scope weighting.
- FX rate retrieval, rate selection, foreign-operation translation schedules or CTA calculations.
- Elimination rule selection, elimination generation, journal posting, reversal or automated intercompany netting.
- Nested groups, acquisition/disposal accounting, ownership changes, held-for-sale/exclusion decisions or period-weighted membership changes.
- Consolidated statement mapping, cash-flow consolidation, disclosures, full IFRS 10 / IAS 28 / PFRS consolidation treatment or professional assurance.

These capabilities require separately reviewed policy and domain work. This module is a source/evidence-preserving accounting foundation, not a compliance certification or qualified professional opinion.

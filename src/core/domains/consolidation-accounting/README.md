# Consolidation Accounting

> **Status:** Existing Wave D consolidation scope/projection contracts are extended in the Wave K implementation branch with nested ownership, NCI, elimination proposals/reversals and consolidated statement projections. Final typecheck, tests, build, packed-consumer verification and qualified review remain pending; no compliance claim is made.

## Purpose

Consolidation Accounting owns the accounting-side group hierarchy and evidence-backed aggregation of entity data into a consolidation book. It accepts caller-resolved legal/control conclusions, method choices, policy, account mappings and source snapshots. It never determines legal control or independently selects an accounting method.

The public APIs are exported through `@thezelijah/accounting-engine/domains` and the package root facade. Source lives in `src/core/domains/consolidation-accounting/`.

## Nested hierarchy and ownership

- `ConsolidationHierarchySnapshot` records an effective-dated root group, consolidation book/basis, reporting currency, approved policy, relationship decisions and source provenance.
- `ConsolidationOwnershipRelationship` retains direct ownership as an exact rational fraction, caller-selected control conclusion/method, effective dates, reason and source evidence.
- `validateConsolidationHierarchy(input)` rejects cycles, multiple direct parents, invalid ratios, unconnected relationships, unsupported classifications and excessive depth.
- `resolveConsolidationOwnership(hierarchy)` multiplies exact direct/indirect fractions and records each path, relationship IDs and source references.
- `recordConsolidationOwnershipChange(snapshot, input)` creates a successor snapshot and append-only event retaining the complete previous relationship and new decision evidence.
- `createConsolidationScopeFromHierarchy(input)` adapts included nested members into the existing consolidation scope contract using caller-provided entity books and accounting basis.

The consuming application supplies control, joint-control, significant-influence or no-control conclusions and the corresponding full, proportionate, equity or excluded method. The SDK validates consistency but does not adjudicate the decision.

## NCI

`calculateNonControllingInterest(input)` calculates an exact signed allocation from a caller-provided attribution amount classified as net assets, profit or loss, or other comprehensive income. It uses the group's effective ownership fraction and caller-selected rounding, retaining source relationship IDs, the exact policy reference and provenance. It does not determine the attribution base or ownership/control conclusion.

## Elimination generation and reversal

- `createConsolidationEliminationProposal(input)` creates an exactly balanced, unposted consolidation journal proposal from caller-selected source entities, accounts, amounts, decision reason and provenance.
- `createIntercompanyEliminationProposal(input)` proposes a reciprocal receivable/payable elimination only for exact matched balances in the reporting currency. The caller must require confirmation or explicitly choose a documented exception.
- `recordConsolidationEliminationLineage(scope, proposal, links)` validates every posted effect against the proposal and emits the existing elimination evidence contract.
- `reverseConsolidationElimination(input)` creates a separate opposite-side proposal linked to the original posted journal-line IDs and original proposal.

This domain generates balanced proposals; the consuming application authorizes and posts journals. Investment, unrealized-profit, tax, acquisition/disposal and other complex eliminations still require caller-computed amounts and qualified accounting review.

## Consolidated financial statements

`projectConsolidatedFinancialStatements(input)` first builds a validated consolidation balance projection from the complete caller-supplied `balanceComponentSets` and posted `eliminationEvidence`, then combines it with posted period activity, cash-flow movements, caller-approved account mappings and NCI results. The existing balance projection validator checks the entity population, scope, source links, method application, FX translations and elimination lineage before statement lines are assembled. It returns statement projections for:

- Statement of Financial Position, including separately presented NCI in equity.
- Profit or Loss, including profit attributable to NCI and owners of the parent.
- Other Comprehensive Income, including OCI attributable to NCI and owners of the parent.
- Changes in Equity.
- Cash Flows, split into operating, investing and financing sections.

The result explicitly reports the statement-of-financial-position reconciliation difference and whether opening cash plus net cash movements equals closing cash. It retains policy and source evidence. A failed reconciliation is returned as a failed state and must not be presented as a reconciled statement.

## Boundaries and standards review

The hierarchy is a caller-approved ownership/control structure, not a legal-control assessment. The statement projector relies on caller-supplied complete balances, already translated and method-weighted source components, approved mappings, period activity and cash-flow classifications. It is a projection/worksheet API, not a statutory consolidation close or complete consolidated reporting package.

Acquisition accounting, goodwill, changes in control, business combinations, investment eliminations, unrealized intragroup profits, tax effects, complex joint arrangements, equity-method roll-forwards, disclosure notes and other specialist areas require separate decision records and qualified review. A foreign-operation translation reserve residual must not be treated as authoritative CTA without full source completeness and IAS 21/PFRS review.

No PFRS/IFRS compliance, assurance or audit opinion is claimed. Obtain qualified accounting review of relevant standards, group policy, control decisions, mappings, translated trial balances, eliminations, NCI and disclosures before production use.

## Related domains

- [Foreign Currency Accounting](../foreign-currency-accounting/README.md)
- [Intercompany Accounting](../intercompany-accounting/README.md)
- [Financial Reporting](../financial-reporting/README.md)
- [Subledger Accounting](../subledger-accounting/README.md)
- [Wave K plan](../../../../docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md)
- [Progress checklist](../../../../CHECKLIST.md)

# Accounting Engine → Budget Engine Integration Boundary

> **Status:** The public `accounting-actuals` read contract and Phase M versioned JSON-safe consumer envelope are implemented. Budget-side mapping/import, durable-provider conformance and application-composition evidence remain downstream work.

## Dependency direction

The dependency is strictly one-way:

`Budget Engine → Accounting Engine`

Budget Engine should depend on Accounting Engine's public package API. Accounting Engine must not depend on Budget Engine, import its types, accept a Budget Engine class/function, invoke budget callbacks, or host a Budget Engine plugin.

This is stronger than merely avoiding an npm dependency. Runtime control and ownership must not flow backward into Accounting Engine.

## Ownership

| Capability | Owner |
|---|---|
| Posted journals, reversals and General Ledger actuals | Accounting Engine |
| Trial Balance, account balances, accounting periods and book context | Accounting Engine |
| Chart of accounts, dimensions and accounting classifications | Accounting Engine |
| Accounting source lineage and actuals reconciliation | Accounting Engine |
| Budget plans, budget versions and budget proposals | Budget Engine |
| Budget approvals, transfers, controls and commitments | Budget Engine |
| Forecasts, scenarios and budget-versus-actual calculations | Budget Engine |
| Combined application dashboards | Consuming application or reporting composition layer |

Budget-related public-sector accounting records (such as an external appropriation or allotment authority) may be captured as source/evidence references or validated accounting effects when an applicable accounting domain requires them. That does not make Accounting Engine the owner of the budget system of record or its planning/execution rules.

## What Accounting Engine should expose

The accounting actuals/read contract provides ready-to-consume, typed and reproducible accounting data:

- Explicit entity, book, accounting basis, fiscal period and as-of date.
- Explicit Trial Balance stage: unadjusted, adjusted or post-closing.
- Posted debit/credit movements and balances with exact MajikMoney values and signed minor-unit representations.
- Chart-of-accounts ID/version and account identifiers.
- Explicit accounting dimension assignments carried by posted journal lines.
- Functional currency; transaction/reporting currency only where the accounting domain has explicit supported conversion evidence.
- Journal ID, journal-line ID, posting-batch ID, reversal lineage and source fingerprint.
- Source history/projection revision, the stable canonical source-history payload, and completeness metadata.
- Reconciliation status, exclusions and unresolved exceptions.
- Stable account classifications and explicit mapping references when configured by the consumer or a reviewed framework pack.

The public contract must not include budget amounts, forecast values, commitment totals, budget status or budget workflow commands. It must never infer budget categories from account names or account normal balance.

## Actuals semantics

1. Only committed posted facts enter posted actuals. Draft, submitted, rejected and merely approved-but-unposted journals are excluded.
2. Reversal and adjustment entries remain visible with their own and original journal lineage; they are not silently netted away.
3. The caller must select a reporting stage and date/period scope. No implicit "current period" or latest-book fallback.
4. Completeness must be explicit. The current reader accepts no account/dimension filters and verifies every posted source line against the ledger projection before marking a snapshot complete.
5. Amounts retain currency and exactness. No native floating-point money arithmetic or implicit exchange-rate selection.
6. Reproducibility requires the captured chart, context, policy, dimension, query and source-history versions.

## Integration pattern

Budget Engine imports Accounting Engine's public APIs and uses them through a Budget-side adapter/provider. A consuming application may construct both engines and pass the Accounting Engine actuals provider into Budget Engine, then pass Budget Engine results to a reporting UI or application workflow.

If a separately maintained bridge package is needed, it should depend on both packages and live outside Accounting Engine. It must not create a dependency from Accounting Engine back to Budget Engine.

Conceptual flow:

`Accounting Engine → posted actuals/read contract → Budget-side adapter → Budget Engine`

`Budget Engine → budget/forecast results → consuming application`

The arrows describe data consumption, not a runtime callback from Accounting Engine into Budget Engine.

## Outbound actuals contract (Phase M)

The data flow is Accounting Engine actuals **outward** to Budget Engine; the package dependency remains Budget Engine importing Accounting Engine. Phase M adds `createAccountingActualsConsumerEnvelope(snapshot)`, a versioned JSON-safe export envelope for a complete, reconciled, unfiltered snapshot. MajikMoney values become exact minor-unit strings; the envelope retains entity/book/basis/period/as-of/stage, chart version, functional currency, Trial Balance rows, posting identifiers, reversals, dimensions, batch references, source fingerprints, and source/projection revisions.

This is an export contract, not a Budget Engine integration runtime. The Accounting Engine does not import the Budget Engine package, accept its types/callbacks, map accounts to budget categories, persist budget imports, or calculate commitments, forecasts or budget variances. A versioned account/dimension mapping, replay/idempotency logic and budget-side import adapter belong in Budget Engine or an application bridge that depends on both packages.

## Non-goals for Accounting Engine

- Creating or versioning budgets.
- Budget proposals, approvals, revisions, transfers or commitments.
- Forecast generation or scenario planning.
- Budget execution and availability calculations.
- Budget-versus-actual calculations or budget reports as accounting-owned features.
- A Budget Engine dependency, class hook, callback, adapter registration or peer-engine plugin API inside the Accounting Engine core.

## Acceptance criteria for the consumer contract

- Consumer supplies the exact entity/book/basis/period/as-of/chart scope and selects unadjusted, adjusted or post-closing actuals explicitly.
- Complete source history and one-to-one journal-to-ledger projection are verified before a complete snapshot is returned.
- Every amount preserves currency, exact minor units and posting/source lineage.
- Repeated reads against the same immutable source/projection revisions return reproducible snapshots.
- Partial, filtered or inconsistent data is explicitly identified or rejected.
- No Budget Engine package or type appears in Accounting Engine runtime dependencies, imports, public APIs or tests.

The current reader enforces completeness by reading all journal and ledger pages under stable revisions, rebuilding the expected General Ledger from posted journal snapshots, and comparing every persisted source line before returning the snapshot. The Phase M envelope converts that verified snapshot into a stable JSON-safe payload; it retains a source-history fingerprint as provenance, not as a cryptographic digest. See [Accounting Actuals Consumer Contract](../integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md) for scope, mapping, failure behavior and downstream acceptance tests. The consumer-side adapter remains downstream-owned; this package does not implement a Budget Engine bridge.

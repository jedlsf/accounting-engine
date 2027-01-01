# Accounting Actuals Consumer Contract

> **Ownership:** Accounting Engine owns posted accounting facts. Budget Engine or a consuming application owns the mapping of those facts into budget actuals, commitments, forecasts, and variance analysis.

## 1. Dependency direction

The supported dependency direction is:

`Budget Engine / consuming application → Accounting Engine`

A bridge that imports both packages belongs in Budget Engine or an application-composition repository. Accounting Engine must not import Budget Engine, accept a Budget Engine callback, or expose budget-specific types.

## 2. Read a complete accounting snapshot

The consumer resolves the entity, book, basis, period, chart version, explicit as-of date, and Trial Balance stage before requesting actuals.

```ts
import {
  createAccountingStore,
  readAccountingActuals,
} from "@thezelijah/accounting-engine";

const actuals = await readAccountingActuals(accountingStore, {
  context: resolvedAccountingContext,
  chart: exactChartOfAccountsVersion,
  asOfDate: reportingAsOfDate,
  stage: "unadjusted", // or "adjusted" / "post-closing"
});
```

The example assumes the consumer already has a valid Accounting Store, resolved context and chart. It deliberately does not choose a current period, chart version, or stage implicitly.

The reader captures:
- Entity, book, basis and accounting-period identifiers.
- Inclusive period start, exclusive period end and explicit as-of date.
- Selected unadjusted, adjusted or post-closing Trial Balance stage.
- Exact chart-of-accounts ID/version and functional currency.
- Complete unfiltered Trial Balance and posted General Ledger facts through the as-of date.
- Journal history revision, projection revision and canonical source-history payload.
- Reconciliation status and completeness declaration established by rebuilding expected postings from journal history and matching the persisted ledger projection.

## 2.1 Export a versioned consumer envelope

Phase M adds a JSON-safe envelope for transport or durable storage outside the Accounting Engine:

```ts
import {
  createAccountingActualsConsumerEnvelope,
  readAccountingActuals,
} from "@thezelijah/accounting-engine";

const actuals = await readAccountingActuals(accountingStore, {
  context: resolvedAccountingContext,
  chart: exactChartOfAccountsVersion,
  asOfDate: reportingAsOfDate,
  stage: "unadjusted",
});

const payload = createAccountingActualsConsumerEnvelope(actuals);
// Serialize or pass payload to a downstream Budget Engine-owned adapter.
```

The envelope contract is `majikah.accounting-actuals` version `1`. Monetary values are exact signed minor-unit strings; no JavaScript floating-point currency conversion occurs. The payload retains chart ID/version, accounting scope, Trial Balance rows, journal/line/batch references, reversal lineage, dimension assignments, source fingerprints and both source-history and projection revisions. The source-history fingerprint remains a canonical payload fingerprint, not a cryptographic hash or signature.

The envelope contains no Budget Engine types, categories, import commands, budget amounts, commitments, forecasts or variance calculations. Consumer-owned account/dimension mapping and idempotent import remain downstream.

## 3. Consumer-side acceptance checks

A downstream adapter must reject or quarantine an actuals snapshot when any of these conditions fail:

1. `complete !== true` or `reconciliationStatus !== "reconciled"`.
2. Entity, book, accounting basis, period ID, period dates, as-of date or chart version do not match the consuming budget's explicitly selected scope.
3. Functional currency does not match the expected budget/actuals currency. Do not perform implicit FX conversion or mix currencies in one amount series.
4. The Trial Balance is filtered, grouped, excludes zero-balance accounts, or otherwise does not represent the complete selected book.
5. Source history/projection revisions or selected stage are not retained in the consumer's import lineage.

A source-history fingerprint is a canonical serialized payload, not a cryptographic digest. Do not describe it as a hash or signature.

## 4. Map, do not reinterpret

The bridge is responsible for an explicit, versioned mapping from Accounting Engine account IDs/chart version and dimensions into Budget Engine account/category/department/project dimensions. Preserve the source accounting account ID and code, chart version, period, currency, signed minor units, debit/credit side, journal and journal-line references, posting batch, reversal lineage, and source fingerprint.

Do not infer a budget category from an account name, normal balance, account number substring, or narrative. Unmapped accounts remain visible as unmapped exceptions; ambiguous mappings require review. A mapping change must create a new mapping version rather than rewrite prior imported actuals.

A typical consumer-side record carries:
- The budget period and source accounting period identity.
- Account and dimension mapping version.
- Currency code and exact signed minor-unit amount.
- Source journal, line and posting-batch IDs.
- Accounting source-history and GL projection revisions.
- Import run ID/version and timestamp.
- Mapping outcome and any explicit exclusion reason.

The bridge may group already accepted accounting facts into budget-specific views. It must not post journals, alter accounting actuals, or change the source ledger.

## 5. Ownership boundary

| Concern | Owner |
|---|---|
| Posted journals, reversals, GL, Trial Balance and accounting context | Accounting Engine |
| Complete actuals source snapshot and accounting source lineage | Accounting Engine |
| Account-to-budget-category mapping | Budget Engine / consuming application |
| Budget plans, versions, proposals, approvals, transfers and commitments | Budget Engine |
| Forecasts, scenarios, budget availability and budget-vs-actual variance | Budget Engine |
| Unified dashboard or consolidated application report | Consuming application / reporting layer |

## 6. Test and operational evidence

The downstream repository should test:
- Exact same-scope import and deterministic replay.
- Rejection of incomplete or unreconciled snapshots.
- Rejection of entity, book, basis, period, as-of, chart-version and currency mismatches.
- Unmapped, duplicate and ambiguous account/dimension mappings.
- Reversal visibility and period/stage behavior.
- Re-import after a new source-history or GL projection revision.
- Isolation between separate books, entities and tenants.
- No mutation of Accounting Engine source records.

The consumer should record the exact Accounting Engine package/API version and selected source revisions for every import run. Production retention, tenant isolation, idempotency and recovery must be verified against the actual downstream persistence provider.

## 7. Explicit non-goals

This contract does not add budget calculations, budget categories, budgets, commitments, planning, forecasts, workflow, Budget Engine imports or budget-specific callbacks to Accounting Engine. The repository contains no downstream bridge implementation; consumers must implement and test the mapping in the correct downstream owner.

# Installation Guide

## Install

After publication:

```bash
npm install @thezelijah/accounting-engine
```

The package declares QuantiFi and MajikMoney as direct dependencies. Consumers do not need to install or wire those packages separately unless they use their APIs directly.

## Requirements

- Node.js versions supported by `package.json`.
- TypeScript projects should use NodeNext module resolution for ESM declarations.

**Version note:** The table below lists the subpaths currently published by the package on `main`. The planned Wave I `./domains`, `./utils`, and `./client` paths are not available until the follow-up implementation PR updates the source tree and package export map. See the [SDK architecture design](docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md).

## Public entrypoints

The package exposes the following entrypoints:

| Import | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated package API |
| `@thezelijah/accounting-engine/accounting-foundations` | Entity, basis, period, dimension, book, and accounting context |
| `@thezelijah/accounting-engine/chart-of-accounts` | Versioned chart of accounts |
| `@thezelijah/accounting-engine/journal-accounting` | Journals, validation, lifecycle, reversals, and posting contracts |
| `@thezelijah/accounting-engine/general-ledger` | Journal-derived ledger postings and account balances |
| `@thezelijah/accounting-engine/trial-balance` | Unadjusted, adjusted, and post-closing Trial Balance calculations |
| `@thezelijah/accounting-engine/persistence` | Provider-neutral persistence contracts and Accounting Store |
| `@thezelijah/accounting-engine/accounting-periods-and-close` | Period controls, cutoff policy, adjustment authorization, close checklists, and recurring schedules |
| `@thezelijah/accounting-engine/financial-accounting` | Effective-dated recognition/measurement policy references and exact-scope resolution |
| `@thezelijah/accounting-engine/financial-reporting` | Explicit statement mappings, four-statement projections, comparative columns, and reconciliation |
| `@thezelijah/accounting-engine/framework-support` | Versioned Philippine/global framework profile metadata and explicit reporting-period selection |
| `@thezelijah/accounting-engine/jurisdiction-and-packs` | Effective-dated jurisdiction registry and exact-version extension-pack manifests |
| `@thezelijah/accounting-engine/accounting-actuals` | Complete posted actuals snapshots for downstream consumers |
| `@thezelijah/accounting-engine/audit-support` | Immutable, source-linked audit-evidence register snapshots |
| `@thezelijah/accounting-engine/mis-reporting` | Composition of complete Accounting Actuals with explicitly sourced external management series |

## Financial accounting and reporting

The financial-accounting domain stores explicit policy references; it does not decide or calculate the accounting treatment. The financial-reporting domain consumes complete Trial Balance snapshots and explicit account/statement mappings.

Import the APIs from the package root or use the financial-accounting and financial-reporting subpaths.

A cash-flow projection additionally requires caller-supplied, source-referenced operating/investing/financing cash movements. Cash-flow classification is not inferred from Trial Balance account totals. Each Financial Reporting period also requires an explicit Framework Support selection so the output retains the chosen framework-profile version and accounting-basis version. The initial profiles are metadata-only and do not implement or certify standards compliance.

## Audit Support

Audit preparation workflows can use the `audit-support` subpath for caller-supplied requests, schedules, working-paper references, findings, proposed-adjustment evidence, management responses, and external auditor opinion references. These records are not authenticated; the module always reports assurance as not assessed.

## MIS Reporting

Use `createMISReport()` from the package root or `@thezelijah/accounting-engine/mis-reporting` to compose a complete Accounting Actuals snapshot with externally sourced operational KPIs, budgets, commitments, forecasts, and scenarios. Each series preserves its owner, source revision, and source references. Money metrics must use MajikMoney in the actuals functional currency; quantity metrics require an explicit unit. The module performs no budget or forecast calculations and does not replace external source systems.

## Create an Accounting Store

When no adapter is supplied, `createAccountingStore()` creates a fresh, isolated in-memory adapter:

```ts
import { createAccountingStore } from "@thezelijah/accounting-engine";

const store = createAccountingStore();

// Journal history is queried through the book-scoped repository.
const journalPage = await store.journals.queryJournals({
  bookId,
  limit: 100,
});

// General Ledger activity is queried from the derived ledger projection.
const activityPage = await store.generalLedger.queryPostings({
  bookId,
  accountingPeriodId,
  accountIds: [cashAccountId],
  limit: 100,
});

// Account balance over one selected accounting period.
const balance = await store.getAccountBalance({
  context,
  accountId: cashAccountId,
  accountingPeriodId: context.accountingPeriod.id,
});

```

The store instance does not share its in-memory records with another call to `createAccountingStore()`. Memory contents are lost when the store/process is discarded. Use this default for tests, examples, prototypes, and ephemeral workflows—not as durable production storage.

## First-party adapter packaging

The package provides the default in-memory adapter and three first-party provider implementations through opt-in subpaths: SQLite (`/persistence/sqlite`), IndexedDB (`/persistence/indexeddb`), and PostgreSQL (`/persistence/postgresql`). They live in this repository/package rather than separate official adapter packages. The package root and provider-neutral `/persistence` entrypoint do not eagerly load provider-specific runtimes or client SDKs. PostgreSQL accepts an application-injected pool and keeps `pg` optional. Consumer-owned custom adapters remain supported.

## Attach a custom persistence provider

A provider implements the public `AccountingPersistenceAdapter` contract and is injected into the factory:

```ts
import { createAccountingStore } from "@thezelijah/accounting-engine";
import type { AccountingPersistenceAdapter } from "@thezelijah/accounting-engine/persistence";

declare const myProviderAdapter: AccountingPersistenceAdapter;

const store = createAccountingStore({
  adapter: myProviderAdapter,
});
```

A provider can be backed by the shipped IndexedDB, SQLite, or PostgreSQL adapter, or by a consumer-owned Supabase, MongoDB, another database, or custom storage service. First-party providers are exported through optional package subpaths; provider SDKs and database connection code are not bundled into the package root. One store uses one composite adapter, and cross-provider distributed transactions are not implied.

The adapter must honor the same accounting contract regardless of provider:
- journal workflow snapshots use optimistic version checks;
- posting batches and reversal updates are atomic;
- ledger projection append is idempotent by source journal batch;
- queries use bounded pages and reject stale/filter-mismatched cursors;
- whole-book ledger rebuilds check source journal and projection revisions;
- posted journals and individual General Ledger postings cannot be overwritten or deleted.

For downstream actuals, `readAccountingActuals(store, query)` checks that complete journal history and the General Ledger projection agree at stable source/projection revisions. A durable provider must still demonstrate its own transaction, concurrency, recovery, and migration guarantees; the core does not claim that an adapter is production-ready merely because it implements the TypeScript interface.

## Project committed journal batches into General Ledger

After a journal batch has been committed through the configured journal repository, pass the returned result to the store projection operation:

```ts
import { commitJournalPostingBatch } from "@thezelijah/accounting-engine";

// preparedBatch was created with prepareJournalPostingBatch(...).
const committed = await commitJournalPostingBatch(preparedBatch, store.journals);
const projection = await store.projectJournalBatch(committed);
```

The projection writes a separate, rebuildable General Ledger read model. Journal history remains the authoritative accounting record. A projection failure can be retried, and a book's ledger projection can be rebuilt from complete committed journal history:

```ts
const rebuild = await store.rebuildGeneralLedger(bookId);
```

The rebuild replaces only derived ledger rows. It never mutates journal history.

## Calculate a Trial Balance

Supply the resolved accounting context and chart version appropriate for the reporting query:

```ts
const trialBalance = await store.queryTrialBalance({
  context,
  chart,
  asOfDate,
  stage: "unadjusted", // "adjusted" or "post-closing" are also supported
});
```

The store reads the ledger history through the configured provider. Opening balances are derived from posted activity before the selected period start; current-period activity is included through the as-of date. Trial Balance totals use MajikMoney and exact minor-unit arithmetic.

## Development setup

```bash
npm install
npm run typecheck
npm test
npm run build
npm run check
```

See `API_REFERENCE.md`, `AGENTS.md`, and `CONTRIBUTING.md` for the complete API and development conventions.

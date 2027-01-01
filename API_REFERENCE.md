# API Reference

This page is the map to the public TypeScript API. Every supported export includes TypeScript declarations and JSDoc. Your editor can show parameter types, return types, and documentation while you write code. The domain guides linked below provide examples and explain each area's responsibilities and limitations.

## Package identity

- Package: `@thezelijah/accounting-engine`
- Version prepared for first public release: `0.1.0`
- Module format: ECMAScript modules (ESM)
- TypeScript declarations: included with the package
- Required runtime foundations: QuantiFi and MajikMoney

## Supported package imports

| Import | Public surface |
|---|---|
| `@thezelijah/accounting-engine` | Curated main API |
| `@thezelijah/accounting-engine/domains` | Accounting domain types and functions |
| `@thezelijah/accounting-engine/utils` | Focused developer utilities |
| `@thezelijah/accounting-engine/client` | AccountingEngineClient and transport-neutral API contracts |
| `@thezelijah/accounting-engine/persistence` | Persistence contracts, repositories, and store factory |
| `@thezelijah/accounting-engine/persistence/sqlite` | SQLite adapter and Node.js SQLite connection helper |
| `@thezelijah/accounting-engine/persistence/indexeddb` | IndexedDB adapter and browser storage helpers |
| `@thezelijah/accounting-engine/persistence/postgresql` | PostgreSQL adapter and database contracts |

Individual accounting-domain package subpaths are not exported. Import domain APIs from the root or from `/domains`.

## Application client

Import `AccountingEngineClient` from `@thezelijah/accounting-engine/client`. Use its asynchronous factory:

~~~ts
import { AccountingEngineClient } from "@thezelijah/accounting-engine/client";

const accounting = await AccountingEngineClient.create();

try {
  // Work with the service groups shown below.
} finally {
  await accounting.dispose();
}
~~~

The client provides:

| Service | Main responsibility |
|---|---|
| `journals` | Draft creation, submission, approval, rejection, reversals, and batch posting |
| `ledger` | General Ledger reads, account balances, Trial Balance, rebuild, and projection recovery |
| `periods` | Period controls, close checklists, adjustment approvals, and recurring schedule dates |
| `reporting` | Statement mapping and comparative statement projection |
| `actuals` | Complete, revision-pinned posted Accounting Actuals |
| `reconciliation` | Source-versioned reconciliation runs |
| `disclosures` | Structured disclosure assembly and requirement coverage |
| `audit` | Immutable audit evidence registers |
| `mis` | Management information built from actuals and caller-supplied external measures |
| `artifacts` | Immutable report artifact manifests |
| `packs` | Exact-version jurisdiction, framework, applicability, and conformance records |

The client lifecycle, workspace, event, extension, and disposal contracts are documented in [the client guide](src/core/engine/README.md).

### Posting and recovery

A successful journal commit is authoritative. If the following General Ledger projection fails, `AccountingEnginePostingProjectionError` retains the exact successful journal commit. Recover by projecting that commit through `accounting.ledger.projectCommittedBatch(...)`. Do not post the same journal batch again to repair a projection.

### Remote API boundary

`AccountingApiClient` accepts an application-supplied transport and optional request authorizer. It validates endpoint and request paths but does not bundle Fetch/Axios, credentials, an authentication provider, retries, caching, or a remote persistence provider. Applications must validate untrusted response data and prevent authorization headers from being forwarded across cross-origin redirects.

## Accounting domains

| Domain | Guide |
|---|---|
| Accounting foundations | [Entity, book, basis, fiscal calendar, and accounting period](src/core/domains/accounting-foundations/README.md) |
| Chart of accounts | [Accounts, hierarchy, and posting controls](src/core/domains/chart-of-accounts/README.md) |
| Journals | [Journal records and posting lifecycle](src/core/domains/journal-accounting/README.md) |
| General Ledger | [Posted ledger history and projections](src/core/domains/general-ledger/README.md) |
| Trial Balance | [Trial Balance calculations](src/core/domains/trial-balance/README.md) |
| Financial accounting | [Policy references and accounting decisions](src/core/domains/financial-accounting/README.md) |
| Financial reporting | [Financial statement projections](src/core/domains/financial-reporting/README.md) |
| Periods and close | [Period controls and close workflows](src/core/domains/accounting-periods-and-close/README.md) |
| Receivables and payables | [AR/AP records](src/core/domains/accounts-receivable/README.md) and [AP](src/core/domains/accounts-payable/README.md) |
| Cash and bank | [Bank statement records and matching](src/core/domains/cash-and-bank-accounting/README.md) |
| Fixed assets and inventory | [Fixed assets](src/core/domains/fixed-asset-accounting/README.md) and [inventory](src/core/domains/inventory-accounting/README.md) |
| Revenue and expenses | [Revenue recognition](src/core/domains/revenue-recognition/README.md) and [expense accounting](src/core/domains/expense-accounting/README.md) |
| Cost and project accounting | [Cost accounting](src/core/domains/cost-accounting/README.md) and [project accounting](src/core/domains/project-accounting/README.md) |
| Foreign currency and leases | [Foreign currency](src/core/domains/foreign-currency-accounting/README.md) and [leases](src/core/domains/lease-accounting/README.md) |
| Intercompany and consolidation | [Intercompany](src/core/domains/intercompany-accounting/README.md) and [consolidation](src/core/domains/consolidation-accounting/README.md) |
| Fund and government accounting | [Fund accounting](src/core/domains/fund-accounting/README.md) and [government accounting](src/core/domains/government-accounting/README.md) |
| Tax evidence and industry measurements | [Tax evidence](src/core/domains/tax-accounting/README.md) and [specialized industry accounting](src/core/domains/specialized-industry-accounting/README.md) |
| Audit, disclosures, reconciliation, and actuals | [Audit support](src/core/domains/audit-support/README.md), [disclosures](src/core/domains/notes-and-disclosures/README.md), [reconciliation](src/core/domains/reconciliation/README.md), and [Accounting Actuals](src/core/domains/accounting-actuals/README.md) |
| Frameworks and jurisdiction packs | [Framework support](src/core/domains/framework-support/README.md) and [jurisdiction and packs](src/core/domains/jurisdiction-and-packs/README.md) |

## Persistence

The default `createAccountingStore()` factory creates an isolated in-memory store. Durable storage is opt-in:

- [Persistence contract and store](src/core/persistence/README.md)
- [SQLite provider](src/core/persistence/providers/sqlite/README.md)
- [IndexedDB provider](src/core/persistence/providers/indexeddb/README.md)
- [PostgreSQL provider](src/core/persistence/providers/postgresql/README.md)

The provider contracts do not by themselves certify durability, cross-process concurrency, tenant isolation, or recovery behavior in a particular deployment. Keep the provider capability settings conservative until the intended environment has passed the relevant tests.

## Shared foundations

- [Architecture](docs/architecture/ARCHITECTURE.md)
- [Accounting domain map](docs/architecture/ACCOUNTING_DOMAIN_MAP.md)
- [Framework support](docs/architecture/FRAMEWORK_SUPPORT.md)
- [Reporting and assurance boundaries](docs/architecture/REPORTING_AND_ASSURANCE.md)
- [Security Policy](SECURITY.md)

The compiled declaration files and JSDoc shipped with the package are the detailed reference for every exported symbol.

# Accounting Engine

**Accounting Engine** is a TypeScript toolkit for building accounting features into business applications. It provides accounting records, journals, posting controls, ledgers, subledgers, financial reporting, evidence records, and storage adapters.

It is published as `@thezelijah/accounting-engine` when the 0.1.0 release is complete. It is designed to work on its own and does not require the wider Majikah Finance Engine suite.

## What it helps you build

- A chart of accounts, journals, double-entry posting, a General Ledger, and Trial Balance.
- Period controls, adjustment approvals, close checklists, and recurring schedule dates.
- Receivable, payable, cash, asset, inventory, revenue, expense, cost, and project accounting records.
- Financial statement projections, notes and disclosures, audit-support evidence, reconciliation, and management information.
- Versioned framework and jurisdiction records with explicit source and review status.
- Applications using in-memory, SQLite, IndexedDB, or PostgreSQL persistence.

The specialist and framework-related modules have carefully stated boundaries. The presence of a data model or calculation does not mean that every requirement in PFRS, IFRS, IPSAS, COA, or a sector-specific standard has been implemented or professionally approved.

## Install

After the public 0.1.0 package is published:

~~~bash
npm install @thezelijah/accounting-engine
~~~

Supported Node.js versions are listed in [package.json](package.json). For a practical setup with copy-and-paste examples, read the [Installation Guide](INSTALLATION_GUIDE.md).

## Quick start

Create an isolated in-memory Accounting Store:

~~~ts
import { createAccountingStore } from "@thezelijah/accounting-engine";

const store = createAccountingStore();

// The store is ready to receive accounting records.
// A new call creates a separate, empty in-memory store.
console.log("Accounting Store created:", Boolean(store));
~~~

For application code, the higher-level client provides managed initialization and disposal:

~~~ts
import { AccountingEngineClient } from "@thezelijah/accounting-engine/client";

const accounting = await AccountingEngineClient.create();

try {
  console.log("Accounting Engine status:", accounting.state.status);
  // Use accounting.journals, accounting.ledger, accounting.periods,
  // accounting.reporting, accounting.actuals, and the other service groups.
} finally {
  await accounting.dispose();
}
~~~

## Public package entrypoints

| Import | What it contains |
|---|---|
| `@thezelijah/accounting-engine` | Curated main API and convenient exports |
| `@thezelijah/accounting-engine/domains` | Accounting domain contracts and functions |
| `@thezelijah/accounting-engine/utils` | Developer utilities |
| `@thezelijah/accounting-engine/client` | AccountingEngineClient and transport-neutral API contracts |
| `@thezelijah/accounting-engine/persistence` | Persistence contracts and Accounting Store |
| `@thezelijah/accounting-engine/persistence/sqlite` | SQLite adapter and Node.js connection helper |
| `@thezelijah/accounting-engine/persistence/indexeddb` | Browser IndexedDB adapter |
| `@thezelijah/accounting-engine/persistence/postgresql` | Pool-injected PostgreSQL adapter |

Individual accounting domains are imported through the root API or `/domains`; they are not published as separate package subpaths.

## Important boundaries

- QuantiFi provides supported mathematical and financial calculations.
- MajikMoney represents currency amounts using exact minor units.
- Accounting Engine owns accounting records, journal and ledger rules, accounting controls, and accounting reporting projections.
- Applications and persistence providers own authentication, access control, user identity, tenant isolation, credentials, network configuration, and physical file/object storage.
- Tax law interpretation, tax calculations, tax returns, and filing are outside this package.
- Framework metadata and conformance fixtures are not a compliance certificate or an audit opinion.

## Documentation

- [Installation Guide](INSTALLATION_GUIDE.md) — installation and complete starter examples.
- [API Reference](API_REFERENCE.md) — public entrypoints, services, and domain navigation.
- [Project Overview](docs/PROJECT_OVERVIEW.md) — product scope, delivery phases, and release status.
- [Documentation Index](docs/README.md) — architecture, domain, integration, and provider documentation.
- [Security Policy](SECURITY.md) — vulnerability reporting and application security responsibilities.
- [Contributing](CONTRIBUTING.md) and [Agent Instructions](AGENTS.md) — repository development guidance.

## License

Apache-2.0. See [LICENSE](LICENSE).

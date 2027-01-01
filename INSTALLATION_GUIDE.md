# Installation Guide

This guide shows how to install Accounting Engine, create a store, and start using it from a TypeScript or JavaScript application.

## 1. Requirements

- Node.js `^22.12.0`, `^24.0.0`, or `>=26.0.0`.
- npm.
- An application using JavaScript modules (ES modules). TypeScript projects should use NodeNext module resolution.

Node.js 22.5 through 22.12 requires the `--experimental-sqlite` flag when using the built-in SQLite provider. Node.js 22.13 and later supported releases do not require that flag.

## 2. Install the package

After Accounting Engine 0.1.0 is published:

~~~bash
npm install @thezelijah/accounting-engine
~~~

QuantiFi and MajikMoney are installed automatically as required dependencies. You do not need to install them separately just to use Accounting Engine.

## 3. Create your first Accounting Store

An Accounting Store brings together the accounting records and storage used by your application. The easiest way to start is with the in-memory store.

Create a file such as `accounting-demo.mjs`:

~~~ts
import { createAccountingStore } from "@thezelijah/accounting-engine";

const store = createAccountingStore();

console.log("Accounting Store is ready:", Boolean(store));
~~~

Run it:

~~~bash
node accounting-demo.mjs
~~~

Each call to `createAccountingStore()` creates a new, separate in-memory store. Its records exist only while the application keeps that store in memory. Use it for learning, tests, prototypes, and temporary work. It is not persistent storage.

## 4. Use the application-facing client

The client creates and manages the Accounting Store and exposes related services in one place. It also provides a clear shutdown step.

~~~ts
import { AccountingEngineClient } from "@thezelijah/accounting-engine/client";

const accounting = await AccountingEngineClient.create();

try {
  console.log("Client status:", accounting.state.status);

  // Service groups include:
  // accounting.journals
  // accounting.ledger
  // accounting.periods
  // accounting.reporting
  // accounting.actuals
  // accounting.reconciliation
  // accounting.disclosures
  // accounting.audit
  // accounting.mis
  // accounting.artifacts
  // accounting.packs
} finally {
  await accounting.dispose();
}
~~~

Always call `dispose()` when the application is finished with the client. The client shuts down extensions and resources it owns. A caller-owned storage adapter is left open for the caller to manage.

## 5. Keep records in a SQLite database

SQLite stores data in a local database file. The package includes an optional Node.js helper and adapter. These are imported only from the SQLite package entrypoint.

~~~ts
import { AccountingEngineClient } from "@thezelijah/accounting-engine/client";
import {
  openNodeSQLiteDatabase,
  SQLiteAdapter,
} from "@thezelijah/accounting-engine/persistence/sqlite";

const database = await openNodeSQLiteDatabase("./accounting.sqlite");
const adapter = new SQLiteAdapter(database, {
  closeDatabaseOnClose: true,
});

const accounting = await AccountingEngineClient.create({
  persistence: {
    adapter,
    ownership: "client",
  },
});

try {
  console.log("SQLite-backed Accounting Engine is ready.");
  // Use accounting.journals, accounting.ledger, accounting.periods, and other services.
} finally {
  await accounting.dispose();
}
~~~

The `ownership: "client"` setting means the client initializes and closes the adapter. Use `ownership: "caller"` when your application will initialize and close the adapter itself.

The example uses the default conservative provider capability settings. Do not declare a provider durable or safe for cross-process concurrency unless those guarantees have been tested for the actual database configuration and deployment.

## 6. Understand money amounts

Currency values use MajikMoney, which keeps amounts in exact minor units rather than binary floating-point numbers. Minor units are the smallest pieces of a currency; for PHP, 12,500 minor units represent ₱125.00.

When your application imports MajikMoney directly, add it as a dependency of that application:

~~~bash
npm install @thezelijah/majik-money
~~~

~~~ts
import { MajikMoney } from "@thezelijah/majik-money";

const amount = MajikMoney.fromMinor("12500", "PHP");

console.log(amount.toMinorBigInt().toString()); // "12500"
~~~

For a currency with two decimal places, 12500 minor units represents PHP 125.00. Use the currency library's methods for monetary operations; do not convert posted amounts to JavaScript `number` values.

## 7. Choose the right package entrypoint

| Import path | Use it for |
|---|---|
| `@thezelijah/accounting-engine` | Main API and convenient exports |
| `@thezelijah/accounting-engine/domains` | Accounting domain functions and types |
| `@thezelijah/accounting-engine/utils` | Developer utilities |
| `@thezelijah/accounting-engine/client` | Managed application client and transport-neutral API contracts |
| `@thezelijah/accounting-engine/persistence` | Storage contracts and Accounting Store |
| `@thezelijah/accounting-engine/persistence/sqlite` | SQLite storage in Node.js |
| `@thezelijah/accounting-engine/persistence/indexeddb` | Browser IndexedDB storage |
| `@thezelijah/accounting-engine/persistence/postgresql` | PostgreSQL storage using an application-provided pool |

Do not import individual domain folders by deep file path. Use the package root, `/domains`, or the documented persistence/client entrypoints.

## 8. Where to go next

Accounting records need a clear entity, ledger book, accounting basis, accounting period, chart of accounts, and source information. The exact information depends on the operation. The domain guides explain what each operation needs and show its input types:

- [Accounting Foundations](src/core/domains/accounting-foundations/README.md)
- [Chart of Accounts](src/core/domains/chart-of-accounts/README.md)
- [Journal Accounting](src/core/domains/journal-accounting/README.md)
- [General Ledger](src/core/domains/general-ledger/README.md)
- [Trial Balance](src/core/domains/trial-balance/README.md)
- [Accounting Engine Client](src/core/engine/README.md)
- [Persistence Providers](src/core/persistence/README.md)

The [API Reference](API_REFERENCE.md) links to the remaining domain guides and describes the public service groups.

## 9. Important limitations

Accounting Engine is a software library. It does not provide a complete bookkeeping application, ERP interface, bank connection, tax filing service, or accounting professional's approval. It does not authenticate your users or set permissions for you. Financial statement presentation, framework selection, rates, policy decisions, source completeness, and legal applicability must be supplied and reviewed by the responsible application and qualified professionals.

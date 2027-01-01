# SDK Architecture Migration Guide

This guide summarizes the supported package structure for consumers updating older imports.

## Public package entrypoints

Use the current curated entrypoints:

| Import | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated root API |
| `@thezelijah/accounting-engine/domains` | Accounting domain APIs |
| `@thezelijah/accounting-engine/utils` | Developer utilities |
| `@thezelijah/accounting-engine/client` | Application-facing client and API contracts |
| `@thezelijah/accounting-engine/persistence` | Persistence contracts and store |
| `@thezelijah/accounting-engine/persistence/sqlite` | SQLite provider |
| `@thezelijah/accounting-engine/persistence/indexeddb` | IndexedDB provider |
| `@thezelijah/accounting-engine/persistence/postgresql` | PostgreSQL provider |

Individual domain package subpaths are not exported. Change imports such as an old `@thezelijah/accounting-engine/journal-accounting` path to the root package or `/domains` entrypoint and import the required named export.

## Client construction

Use the asynchronous factory:

~~~ts
import { AccountingEngineClient } from "@thezelijah/accounting-engine/client";

const accounting = await AccountingEngineClient.create();
~~~

The older `init()` factory name remains as a compatibility alias. Always dispose the client when finished:

~~~ts
await accounting.dispose();
~~~

When supplying a persistence adapter, explicitly choose whether the client or the application owns its lifecycle:

~~~ts
const accounting = await AccountingEngineClient.create({
  persistence: {
    adapter,
    ownership: "caller", // or "client"
  },
});
~~~

Caller-owned adapters are not initialized or closed by the client. Extensions initialize in registration order and are disposed in reverse order. See the [Accounting Engine Client Guide](../../src/core/engine/README.md).

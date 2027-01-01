# Wave I SDK Architecture Migration

- Replace individual domain imports such as `@thezelijah/accounting-engine/journal-accounting` with `@thezelijah/accounting-engine/domains`.
- Existing named imports from the package root remain available.
- `/persistence`, `/persistence/indexeddb`, `/persistence/sqlite`, and `/persistence/postgresql` remain unchanged.
- `/utils` currently exposes versioned exact-minor-unit MajikMoney serialization.
- `/client` exposes the application-facing client and typed lifecycle contracts.
- No deprecated per-domain aliases are provided.

A supplied persistence adapter requires explicit `ownership: "client"` or `ownership: "caller"`. The client initializes and closes only client-owned adapters; an omitted adapter creates isolated in-memory persistence. Extensions initialize in supplied order and dispose in reverse order. Overlay composition requires exact-version references and an explicit reporting-period query. The tax integration only retrieves externally determined assessment facts and already-posted journal evidence; it performs no tax calculation or legal interpretation.

Run `npm run check` to execute typecheck, tests, build and packed-consumer verification.

# Verification and Support Matrix

> **Status as of 2 January 2027:** The verification protocol and harnesses are implemented. The Wave M merge commit has a successful CodeQL run, but no final-main `npm run check`, full runtime matrix or complete real-provider execution record has been established in this documentation. No runtime/version combination is marked verified until the maintainer records an actual passing run against the identified commit. A version appearing in the expected matrix is not evidence that it has passed.

## Verification policy

Verification remains maintainer-run. Waves K–M are merged, so all final-main verification must target the current `main` commit rather than historical feature-branch commits. It does not introduce or modify GitHub Actions build/test workflows. The existing CodeQL workflow and Dependabot configuration remain unchanged.

Record the commit SHA tested, command, runtime/service/browser version, whether the test group executed or skipped, result, and any environment-specific limitations. Do not mark a skipped or partially configured suite as passed.

## Node.js package matrix

| Runtime | Required local check | SQLite runtime note | Execution evidence |
| --- | --- | --- | --- |
| Node.js 22.12.0 | `npm ci` then `npm run check` | Enable `--experimental-sqlite` if required by the installed runtime. | Not yet recorded |
| Node.js 24.x | `npm ci` then `npm run check` | Confirm native `node:sqlite` suite executes. | Not yet recorded |
| Node.js 26.x | `npm ci` then `npm run check` | Confirm native `node:sqlite` suite executes. | Not yet recorded |

The package check includes typecheck, Vitest, TypeScript build and packed-package verification. Use a clean dependency install for each runtime. Record the exact Node.js and npm versions, OS, command, final commit SHA, test counts, skips and result.

### PowerShell (Windows)

For a clean run on the selected Node.js installation:

```powershell
node --version
npm --version
npm ci
npm run check
```

For Node.js 22.12.0 when native SQLite requires its experimental runtime flag, start the test process with that flag and verify that the SQLite suites execute. One option is to configure the supported Node runtime's `NODE_OPTIONS` for the command if that runtime accepts the flag through the environment; otherwise invoke the package check from a Node process started with the flag. Record the exact invocation that worked.

## SQLite native integration

The normal local test suite may skip native SQLite integration when the current Node runtime cannot load `node:sqlite`. To make a required run fail closed, set:

```powershell
$env:ACCOUNTING_ENGINE_REQUIRE_SQLITE = "1"
npm test
```

The required guard is expected to fail if `node:sqlite` cannot be loaded. Verify the real file-backed independent-connection suite, concurrent posting/reversal semantics, migration rollback/retry, exact MajikMoney persistence, General Ledger revision safety, backup checksum, namespace isolation, restore rollback, and close/reopen behavior.

Same-process independent database connections are not independent-process evidence. Controlled exception injection is not proof of power-loss or unexpected process-crash recovery. Record these distinctions explicitly.

## PostgreSQL real-server integration

PostgreSQL integration remains opt-in for ordinary local runs. A required manual run must use a disposable test server and a distinct disposable database for restore verification.

Required environment:

```powershell
$env:ACCOUNTING_ENGINE_REQUIRE_POSTGRES = "1"
$env:ACCOUNTING_ENGINE_POSTGRES_URL = "postgres://<test-user>:<password>@localhost:5432/accounting_engine_test"
$env:ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL = "postgres://<test-user>:<password>@localhost:5432/accounting_engine_restore_test"
npm test
```

Install the optional `pg` peer in the development environment before running the opt-in suite, without changing the package manifest or lockfile:

```powershell
npm install --no-save --no-package-lock pg
```

The test role must have only the privileges needed by the tests, including creating/dropping isolated schemas for migration recovery and creating the isolated database objects/functions used by restore-failure injection. The restore integration verifies that the primary and restore connections identify different server/database endpoints. Never use production connection strings.

The required guard must fail when `pg`, the primary URL, or the separate restore URL is absent, and rejects an identical primary/restore connection string. Record the PostgreSQL server major version, `pg` version, pool size/configuration, transaction settings, test-role privileges, exact suites executed, and outcomes. A generic PostgreSQL test server does not certify managed services, HA/failover, replication or point-in-time recovery.

## IndexedDB browser and worker integration

`fake-indexeddb` is fast unit-test infrastructure; it is not real-browser/worker evidence.

Wave J adds a dependency-free Node.js runner (`npm run test:browser`) that builds the package, serves the built IndexedDB modules, and launches an installed Chrome/Chromium executable with a disposable profile. Set `CHROME_BIN` when automatic browser discovery does not find it. The browser fixture exercises the public IndexedDB adapter lifecycle, real accounting journal workflow snapshots, concurrent same-batch posting and replay across independent adapters, changed-idempotency conflict, General Ledger projection and stale-cursor invalidation, exact MajikMoney snapshot serialization, namespace backup/restore, blocked/version-change upgrades, and a dedicated module worker. Record:

- Chromium version and Node.js/npm versions.
- Operating system and browser launch mode.
- Whether the browser ran headless or headed.
- Browser context/profile isolation and database cleanup.
- Main-thread and dedicated-worker tests executed.
- Native schema/upgrade, blocked/versionchange, concurrent writes, rollback, exact-money serialization, reopen, cursor invalidation and backup/restore outcomes.

Chromium evidence must not be presented as cross-browser compatibility, quota/eviction resistance, persistence against site-data clearing, or unexpected-crash recovery.

## Packed package and optional dependency checks

Run `npm run check:package` after build, or `npm run check` which includes it. The packed archive must be imported from an isolated temporary consumer, and the verifier must exercise every current key in `package.json#exports`:

1. `@thezelijah/accounting-engine`
2. `@thezelijah/accounting-engine/domains`
3. `@thezelijah/accounting-engine/utils`
4. `@thezelijah/accounting-engine/client`
5. `@thezelijah/accounting-engine/persistence`
6. `@thezelijah/accounting-engine/persistence/indexeddb`
7. `@thezelijah/accounting-engine/persistence/sqlite`
8. `@thezelijah/accounting-engine/persistence/postgresql`

Verify the root, generic persistence and non-PostgreSQL provider subpaths import without `pg` installed. The PostgreSQL provider subpath must not eagerly load a client merely because it is imported; client/pool injection is application-owned.

## Capability and certification boundaries

- A passing package test suite is software verification, not provider production certification.
- Native SQLite tests do not alone establish multi-process contention, power-loss durability, or deployment recovery.
- PostgreSQL local-container tests do not establish managed-service failover, WAL/PITR, replication, or operational backup retention.
- Chromium tests do not establish all-browser compatibility, quota/eviction resistance, or persistence after user data clearing.
- Actor/audit fields and tenant namespaces are not authentication, authorization, access control, or an application security boundary.
- Accounting framework metadata and conformance fixtures are not qualified accounting advice or a compliance certificate.

Keep `durable` and `crossProcessConcurrency` capability values conservative unless the specific capability is demonstrated by the relevant real runtime and target deployment evidence.

## Manual run record

Use one entry per environment and final PR head. Record provisional runs with missing commit/runtime identity explicitly; do not treat them as satisfying pinned matrix gates.

| Date | Commit SHA | Runtime / service | Command and suite | Executed / skipped | Result / notes |
| --- | --- | --- | --- | --- | --- |
| 2027-01-02 | Not captured | Windows PowerShell; Node.js/npm versions not captured; Vitest 5.1.2 | `npm run check` | Typecheck; 49/50 test files; 306/317 tests; build; packed-package verifier (8/8 exports); 11 tests skipped | Passed on the supplied local working tree. Six tests in provider conformance and five PostgreSQL adapter tests were skipped. The run is not tied to an identified commit or pinned runtime, and does not replace `npm ci`, browser or real-provider checks. |
| — | — | Node.js 22.12.0 | `npm ci && npm run check` | Not run | Not run |
| — | — | Node.js 24.x | `npm ci && npm run check` | Not run | Not run |
| — | — | Node.js 26.x | `npm ci && npm run check` | Not run | Not run |
| — | — | SQLite | `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1 npm test` | Not run | Not run |
| — | — | PostgreSQL | Required real-server suite | Not run | Not run |
| — | — | Chromium + worker | `npm run test:browser` | Not run | Not run |
| — | — | Packed package | `npm run check:package` | Not run | Not run |

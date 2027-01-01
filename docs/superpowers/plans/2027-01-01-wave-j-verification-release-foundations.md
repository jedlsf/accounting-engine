# Wave J — Verification and Release Foundations

> **Status:** In progress in consolidated draft PR #41. This document is the execution specification for one Wave J delivery. A committed implementation or static check is not evidence that a manual runtime test has passed.

## Objective

Establish a repeatable, manually executed verification baseline after the Wave I SDK architecture consolidation merged in PR #40. All Wave J test runs and results will be supplied by the maintainer; this wave does not add or modify hosted build/test CI. Verify the public package as a packed consumer would use it, and verify first-party persistence behavior against the actual SQLite, PostgreSQL, and browser IndexedDB runtimes.

Wave J consolidates the former PR #41–#45 plan into this single implementation PR. It does not certify a provider for production or replace accounting-professional, source-owner, or deployment review.

## Repository baseline

The implementation must begin with an audit of the current `main` branch and preserve existing work:

- `npm run check` runs typecheck, the Vitest suite, build, and packed-package verification.
- `scripts/verify-packed-package.mjs` packs the package and imports every declared export from a temporary consumer.
- `tests/conformance/persistence-provider-conformance.ts` defines shared provider behavior against two independent provider handles.
- SQLite uses the native `node:sqlite` wrapper and has file-backed connection, rollback, migration recovery, and backup/restore coverage.
- PostgreSQL has an opt-in real-server suite using the optional `pg` peer and `ACCOUNTING_ENGINE_POSTGRES_URL`; cross-database restore additionally uses `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`.
- IndexedDB unit/integration coverage currently uses `fake-indexeddb`; this is not real-browser or worker evidence.
- The repository currently has an existing CodeQL workflow and Dependabot configuration. Wave J does not add, expand, or modify CI workflows; the existing CodeQL workflow is outside this wave's implementation scope.
- The Wave I implementation is merged in PR #40. Documentation that still says Wave I is planned, pending, or unimplemented must be reconciled.

Do not rewrite existing providers or conformance suites without identifying a reproducible defect or a specific unmet requirement.

## Scope A — Wave I closeout and documentation

Reconcile the following files with the merged source tree and package manifest:

- `ROADMAP.md`
- `MASTERPLAN.md`
- `CHECKLIST.md`
- `README.md`
- `CHANGELOG.md`
- `docs/README.md`
- `docs/architecture/ARCHITECTURE.md`
- `docs/architecture/IMPLEMENTATION_ROADMAP.md`
- `docs/architecture/ACCOUNTING_DOMAIN_MAP.md`, where the current source layout requires an update

Required outcomes:

1. Record Wave I as implemented and merged by PR #40.
2. Reflect the current package entrypoints: root, `./domains`, `./utils`, `./client`, generic persistence, and the three opt-in provider entrypoints.
3. Remove stale statements that still describe Wave I source relocation, utilities, client, or public exports as planned work.
4. Preserve outstanding Wave H work, including real PostgreSQL execution, actual-browser IndexedDB evidence, cross-process SQLite behavior, unexpected-crash recovery, deployment-specific recovery, and provider certification.
5. Add Wave J to the roadmap and implementation roadmap, and make the Wave J checklist reflect only work actually completed by this PR.
6. Distinguish implementation status, automated test execution, real-runtime conformance, qualified accounting/source review, and deployment/production certification.

Add `docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md`. It must document:

- Node versions and operating-system/runtime combinations manually tested by the maintainer.
- Exact commands and environment variables for manual local verification.
- SQLite native-runtime requirements, including the Node 22.12 experimental flag.
- PostgreSQL server version, test-role privileges, pool configuration, and restore-database requirements actually used during manual verification.
- Browser engine/version and browser test execution mode.
- Which suites run by default, which require explicit local configuration, and which manual runs were actually completed.
- Provider limitations and claims that remain unverified.

Do not list a version or behavior as supported merely because it appears in a matrix; record actual passing evidence and identify untested combinations.

## Scope B — manual verification protocol

Wave J does not introduce a GitHub Actions build/test workflow or change existing workflow configuration. The maintainer will run the verification commands and integration suites manually, then record exact versions, commands, outcomes, skipped groups and remaining limitations in the support matrix and PR description.

Manually run the standard package verification on:

- Node.js 22.12.0 (minimum supported 22.x runtime).
- Node.js 24.x.
- Node.js 26.x.

For each runtime, perform a clean `npm ci` followed by `npm run check`. Enable `--experimental-sqlite` for Node 22.12.0 so native SQLite suites execute on the declared minimum version. Do not add an experimental flag to newer versions unless their runtime requires it.

Use `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1` and `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1` as opt-in local fail-closed guards for manual runs. When enabled, missing `node:sqlite`, the `pg` client, or required connection strings must fail the relevant suite rather than silently skip. Keep opt-in skipping available for ordinary developer runs where an external integration environment is not configured.

Record clearly which real integration groups were executed. A skipped provider suite is not passing evidence.

## Scope C — SQLite real-runtime conformance

Preserve and strengthen the current native `node:sqlite` tests and the shared provider conformance factory.

Required runtime coverage:

- Open two genuinely independent connections to one temporary file-backed SQLite database.
- Concurrently initialize/migrate the same database and verify the migration ledger remains valid and checksums are enforced.
- Race the same journal posting batch through independent adapters and prove exactly one commit plus one replay; reject a changed request using the same idempotency key.
- Verify atomic posting, reversal-pair and accounting-period authorization behavior.
- Verify transaction callback failures do not leave partial writes.
- Verify General Ledger projection replacement rejects stale journal-history revisions and preserves the committed projection on conflict.
- Verify exact MajikMoney minor-unit strings and currency codes survive storage/reopen without floating-point conversion.
- Verify backup checksums, namespace isolation, restore rollback and successful restore.
- Close and reopen the file-backed database and verify committed journal, General Ledger, period and snapshot state remains present.

Add genuine subprocess contention/reopen tests where the provider contract and test environment make them reliable. Clearly distinguish same-process independent connections from independent-process evidence. Do not claim process-crash or power-loss guarantees from controlled exception tests.

For manual verification, SQLite may remain automatically enabled when the runtime is available. Under `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1`, unavailable native SQLite support must fail, not skip.

## Scope D — PostgreSQL real-server and independent-pool conformance

Keep `pg` as an optional peer dependency; do not add it to mandatory or development dependencies. For a manual real-PostgreSQL run, the maintainer may install it locally with `npm install --no-save --no-package-lock pg`. It must not be eagerly imported by the package root or provider-neutral entrypoints.

Use a dedicated local/test PostgreSQL server and a second, separate test database for cross-database backup/restore. Do not use production databases. For the manual verification run, configure:

- `ACCOUNTING_ENGINE_POSTGRES_URL`
- `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`
- `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1`

The test role must have only the privileges needed by the integration suite, including schema creation/drop for isolated migration-recovery tests and the ability to create the isolated objects/functions required by restore-failure injection. Document these requirements.

Required real-server coverage:

- Checksummed schema migrations, concurrent initialization/migration locking, checksum drift rejection, and interrupted-migration transaction rollback followed by retry using a fresh pool.
- Two independent PostgreSQL pools and checked-out connections accessing the same namespace.
- Concurrent posting/reversal idempotency, uniqueness conflicts, optimistic concurrency, and SERIALIZABLE retry/error behavior.
- Period close authorization in the same transaction as journal commit.
- Journal-to-General-Ledger projection consistency and stale-source rebuild rejection.
- Wave E/F snapshot append/replay/conflict/sequential-version behavior.
- Exact MajikMoney persistence and bounded/canonical query/cursor behavior.
- Logical namespace backup, checksum verification, restore into a separate database, preservation of unrelated namespaces, and atomic rollback after injected restore failure.

When `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1` is set, the required PostgreSQL tests must fail when the test server, client, URL, or restore database is unavailable. They must not be reported as passing merely because a Vitest suite was skipped.

Record the exact PostgreSQL major version and pool configuration exercised. Do not infer Neon, Supabase, RDS, Cloud SQL, failover, replication, or point-in-time recovery certification from a generic PostgreSQL container.

## Scope E — real-browser and dedicated-worker IndexedDB conformance

Keep `fake-indexeddb` coverage as fast unit/conformance coverage. Add a separate real-browser suite against native Chromium IndexedDB. Use the TypeScript build output and a small Node.js HTTP runner with a disposable browser profile; the runner launches an installed Chrome/Chromium executable and accepts its path through `CHROME_BIN`. The browser fixture imports the built provider database, adapter and serialization modules; a dedicated worker imports the same database module. The harness uses Node.js built-ins and adds no browser automation dependency.

Add `npm run test:browser` to build the package and execute the Chromium harness. The maintainer installs Chrome/Chromium separately and runs it locally; set `CHROME_BIN` when automatic executable discovery does not find the browser. Chromium is the required baseline for this wave. Other browser engines may be added only when actually executed and recorded.

Use real browser contexts and a dedicated module worker. Cover:

- Native IndexedDB open, schema creation and migration-ledger validation.
- Two independent connections/contexts operating on the same named database and namespace.
- Concurrent posting from separate contexts; exact-once commit/replay, changed-request conflict, and coherent General Ledger state.
- Main-thread and dedicated-worker access to the same database, with transaction boundaries and observable completion validated.
- Exact MajikMoney minor-unit and currency serialization.
- Native transaction abort/rollback with no partial records.
- Blocked schema upgrade, `versionchange` callback, connection closing and subsequent successful upgrade.
- Close/reopen persistence within the test browser profile.
- Revision-bound cursor invalidation after a concurrent write.
- Namespace-scoped backup/restore, checksum rejection, and rollback on an injected restore failure where the browser API permits deterministic injection.

The browser suite must be explicitly executed as part of manual Wave J verification; an unrun or skipped suite is not accepted as passing evidence. Browser tests should use isolated database names and contexts and reliably close workers, database connections and browser contexts during cleanup.

Do not claim quota/eviction resistance, durability against site-data clearing, crash recovery beyond what was actually tested, or cross-browser support from a Chromium-only result.

## Scope F — packed package and optional-dependency integrity

Preserve `scripts/verify-packed-package.mjs` and ensure the check runs after the TypeScript build. Verify every key in the current `package.json#exports` map using the packed tarball from an isolated temporary consumer, rather than importing source files or the repository root.

Verify the eight current package entrypoints:

1. `@thezelijah/accounting-engine`
2. `@thezelijah/accounting-engine/domains`
3. `@thezelijah/accounting-engine/utils`
4. `@thezelijah/accounting-engine/client`
5. `@thezelijah/accounting-engine/persistence`
6. `@thezelijah/accounting-engine/persistence/indexeddb`
7. `@thezelijah/accounting-engine/persistence/sqlite`
8. `@thezelijah/accounting-engine/persistence/postgresql`

Strengthen optional-dependency isolation: the root, generic persistence, and non-PostgreSQL provider imports must succeed in a clean consumer without `pg` installed. The PostgreSQL subpath must not load a client merely on import; client injection remains application-owned. Retain archive safety checks and ensure tests, scripts, workflows, local environment files, credentials and other development-only artifacts are not packed.

Do not introduce extra public entrypoints or change established APIs as part of verification work unless a concrete defect requires it and the change is separately justified in the PR.

## Engineering constraints

- Keep strict TypeScript, `noImplicitAny`, `exactOptionalPropertyTypes`, and the existing compiler settings.
- Do not introduce inferred `any`.
- Add complete JSDoc to newly introduced public types, interfaces, classes, enums, functions and methods.
- Keep provider conformance logic shared; do not duplicate the same contract for each adapter.
- Keep provider test factories explicit about whether instances share a database, file, pool, process, browser context or worker.
- Tests must be deterministic, isolated, bounded, and clean up their temporary databases, schemas, pools, files, workers and contexts.
- Do not add `pg`, Playwright, browser automation, or bundling tools to runtime or development dependencies for this wave. The Chromium runner uses Node.js built-ins and requires an installed browser executable.
- Preserve the optional `pg` peer dependency.
- Do not modify the Wave I architecture or unrelated accounting domain implementations.
- Do not bump the package version or publish to npm.
- Do not set `durable` or `crossProcessConcurrency` to true solely because a new test passes; capability semantics must match the actual demonstrated guarantee.
- Do not claim production readiness, accounting-framework compliance, physical backup recovery, managed-service compatibility, failover/PITR, browser eviction resistance, or security certification without the distinct evidence required for each claim.

## Expected deliverables

- Updated root roadmap, masterplan, checklist, README/changelog, documentation index, and architecture roadmap.
- `docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md`.
- Explicit opt-in local required-integration guards preventing silent SQLite/PostgreSQL skips.
- Expanded actual SQLite and PostgreSQL integration/conformance tests where gaps remain.
- Dependency-free Chromium real-browser and dedicated-worker IndexedDB suite with fixtures and a manual runner.
- Add the manual `test:browser` package script without adding browser automation dependencies; retain the optional `pg` peer dependency.
- Strengthened packed-consumer/optional-dependency tests.
- Final PR description with exact commands, final-head results, executed integration groups, browser/server/runtime versions, failures corrected, known limitations, and any checks intentionally not run.

## Wave J exit criteria

Wave J is complete only when all of the following have evidence on the final PR head:

- [ ] Wave I documentation is reconciled with merged PR #40.
- [ ] Wave J status and all outstanding Wave H/provider limitations are documented accurately.
- [ ] The maintainer manually runs `npm ci` and `npm run check` on Node.js 22.12.0, 24.x and 26.x and records the exact outcomes.
- [ ] Real SQLite conformance executes on every Node matrix leg without an unintended skip.
- [ ] Real PostgreSQL integration and independent-pool conformance execute against the configured service without an unintended skip.
- [ ] `npm run test:browser` passes against native Chromium IndexedDB and a dedicated worker.
- [ ] All eight packed public entrypoints import from the packed artifact.
- [ ] Core and non-PostgreSQL entrypoints remain importable without `pg` installed.
- [ ] No new hosted build/test workflow or CI configuration change is introduced by Wave J.
- [ ] The support matrix reports exactly what was executed and preserves all unsupported/uncertified claims.
- [ ] No unrelated domain/API changes, package release, or unsupported certification claim is included.

A merge or a passing generic `npm run check` on only one runtime does not establish all Wave J exit criteria. The maintainer must manually run and record each applicable real-runtime suite. Mark each item complete only after the corresponding final-head evidence is available.

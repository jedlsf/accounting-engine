# Wave G persistence adapter architecture

**Date:** 2026-12-31  
**Status:** Proposed implementation design for PR #20

## Intent

Turn Accounting Engine persistence into a reusable, configurable provider-adapter framework. Developers should be able to extend one stable base and connect accounting repositories to in-memory, IndexedDB, SQLite, PostgreSQL, Supabase, AWS, GCP, Firebase, MongoDB, or another supported storage service without changing accounting-domain code or adding provider SDKs to the package root.

## Current state

The existing abstract persistence class only declares Journal, General Ledger, and Period repositories. Provider authors must independently implement provider lifecycle and Wave E/F snapshot repository behavior. The store supplies process-local fallbacks when a custom provider omits Wave E/F repositories. The existing in-memory implementation contains the complete accounting-aware repository behavior and is the reference implementation.

## Approaches considered

1. **Duplicate full adapters per provider.** Each provider reimplements every repository, validation path, snapshot rule, lifecycle and recovery behavior. This duplicates semantics and makes provider divergence likely.
2. **One universal CRUD adapter.** All accounting records are forced through generic get/set/delete operations. This is unsuitable for immutable posted journals, atomic posting/reversal, optimistic transitions, ledger rebuild revisions, and other domain-specific invariants.
3. **Hybrid BaseAdapter plus transactional provider driver (chosen).** A common base owns provider identity/configuration, capability declarations and lifecycle hooks. A transactional storage-driver contract powers shared Wave E/F immutable snapshot repositories. Provider adapters still implement accounting-specific Journal, General Ledger and Period repositories with their native transaction/query primitives.

## Design

### BaseAdapter

- Public `BaseAdapter` is the primary class for new provider adapters.
- It provides a safe descriptor (adapter ID, provider, adapter version, namespace), protected provider configuration, declared capabilities, lifecycle operations, health checks, migrations, backup and restore hooks.
- Credentials and live provider clients remain in provider subclasses, not in descriptors or health metadata.
- Declared capabilities are provider claims only. Production readiness requires provider-specific conformance evidence.
- Existing `AbstractAccountingPersistenceAdapter` remains as a compatibility subclass and is deprecated for new integrations.

### Provider storage driver

- `PersistenceSnapshotStorageDriver` provides an atomic transaction around snapshot `read`, `readLatest` and `insert` operations.
- `BaseSnapshotRepository` centralizes identity/version validation, sequential append, identical replay, conflicting replay rejection, MajikMoney cloning and detached immutable results.
- The same base repository factory creates all Wave E reporting and Wave F jurisdiction/pack snapshot repositories for a provider.
- Each driver must provide an atomic isolation boundary across concurrent writes. A process-local mutex is not sufficient evidence for a distributed database deployment.

### Provider adapters

- `InMemoryAdapter` remains the reference implementation and explicitly declares that it is ephemeral and not cross-process.
- IndexedDB, SQLite and PostgreSQL providers should be concrete opt-in modules built against the same base and driver contracts.
- Supabase, AWS, GCP, Firebase and MongoDB implementations can subclass `BaseAdapter` and/or implement the storage-driver contract while keeping vendor clients isolated from mandatory dependencies and the root import.
- No provider implementation may claim full accounting persistence merely because it implements snapshot storage; Journal, General Ledger and Period repository semantics remain mandatory.
- Provider-specific dependencies belong behind opt-in entrypoints/optional peer dependencies, never in the required root dependency graph.

### Migrations, backup and recovery

- Adapter lifecycle exposes initialize, close, health check, schema migration, backup and restore hooks.
- Each durable provider owns migration serialization/locking, migration IDs/checksums, transactional application, backup consistency, checksum verification and restore validation.
- Destructive downgrade is never an implicit migration behavior.
- A successful in-memory test does not satisfy durable migration/recovery evidence.

### CI, security and package integrity

- GitHub Actions runs clean install, strict typecheck, full tests, build and packed-consumer entrypoint checks on Node 22.12, 24 and 26.
- CodeQL scans the TypeScript repository.
- The package verification script imports every declared package export from an extracted npm tarball and checks the package allowlist.
- Existing Dependabot configuration remains responsible for npm and GitHub Actions dependency updates.

## Goals

- Stable adapter configuration and lifecycle extension points.
- Shared Wave E/F immutable snapshot semantics over provider transactions.
- A concrete BaseAdapter-derived in-memory reference implementation.
- Repeatable CI and package-consumer verification.

## Non-goals

- Claiming IndexedDB, SQLite, PostgreSQL, Supabase, AWS, GCP, Firebase or MongoDB support before complete implementations pass conformance.
- Generic CRUD semantics for posted accounting history.
- Eagerly importing optional provider SDKs from the package root.
- Claiming legal/accounting professional review, durable guarantees or compliance from interface conformance.

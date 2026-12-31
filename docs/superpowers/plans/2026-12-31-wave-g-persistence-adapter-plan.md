# Wave G implementation plan — adapter framework and production gates

## Scope
Implement the reusable hybrid adapter architecture and repository-level production gates. Keep database-specific guarantees in provider implementations and do not advertise providers before their conformance evidence exists.

## File map
- `src/core/persistence/base-adapter.ts`: configurable reusable base, capabilities, lifecycle and snapshot-repository composition.
- `src/core/persistence/snapshot-repository.ts`: transactional storage-driver contract, generic immutable snapshot repository and in-memory driver.
- `src/core/persistence/in-memory-adapter.ts`: concrete BaseAdapter-derived reference provider.
- `src/core/persistence/types.ts`: adapter descriptor, capability, health, migration, backup and lifecycle types.
- `src/core/persistence/adapter.ts`: backwards-compatible abstract class.
- `src/core/persistence/errors.ts`: provider capability error.
- `src/core/persistence/factory.ts`: default to the BaseAdapter-derived in-memory provider.
- `tests/unit/persistence-adapters.test.ts`: lifecycle/configuration, migration capability, immutable snapshot replay/conflict/concurrency and in-memory adapter tests.
- `scripts/verify-packed-package.mjs`: npm tarball and public export import verification.
- `.github/workflows/ci.yml`, `.github/workflows/codeql.yml`: CI matrix and static analysis.
- `package.json`: packed package verification is included in the complete check.
- Persistence architecture, roadmap and checklist docs: document the base, provider extension model and remaining provider conformance gates.

## Tasks
1. Add adapter descriptor/capability/health/migration/backup types and the capability error.
2. Implement BaseSnapshotRepository and transactional in-memory snapshot driver; wire Wave E/F repository factories.
3. Implement BaseAdapter, preserve AbstractAccountingPersistenceAdapter as a compatibility subclass, and add InMemoryAdapter.
4. Add focused tests for configuration, lifecycle idempotence, unsupported capabilities, migration hooks, snapshot versioning, replay, conflict and concurrency.
5. Add tarball consumer verification and integrate it into `npm run check`.
6. Restore Node-matrix CI, CodeQL, adapter documentation, roadmap and checklist updates.
7. Review the final branch diff. Do not describe providers as supported before provider implementations and conformance evidence exist.

## Verification
```bash
npm ci
npm run check
```
The CI matrix repeats this on Node 22.12, 24 and 26. Packed-consumer verification imports every export-map entry from the extracted npm tarball. Durable-provider guarantees require provider-specific contract tests against actual services.

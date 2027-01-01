# Accounting SDK Architecture Simplification Design

**Status:** Approach A accepted; implementation planning  
**Date:** 2027-01-01  
**Baseline:** main at 1f9a95e45904f81955805fe560b23b01f5612fc35c021ec4b46e810261170448  
**Package:** @thezelijah/accounting-engine

## Intent and current state

Restructure the SDK without removing accounting context, implemented domain capability, persistence behavior, or root-level functionality. The target public paths are ./domains for independent accounting domains, ./utils for developer-experience helpers, and ./client for the application-facing AccountingEngineClient. The root entrypoint remains a curated convenience facade.

At baseline, domains are direct children of src/core; common is already a shared kernel; persistence includes provider-neutral contracts and IndexedDB, SQLite, and PostgreSQL implementations; core/index.ts aggregates domain exports; package.json publishes individual domain subpaths; createAccountingStore() already provides useful cross-domain orchestration; and AccountingEngineClient does not yet exist. Some folders are README-only plans or internal prototypes and must remain unexported.

## Goals

1. Physically move all accounting domains under src/core/domains.
2. Keep common, persistence, utils, and engine as separate core concerns.
3. Add one curated domains barrel and one ./domains package subpath.
4. Add src/core/utils/index.ts and ./utils for builders, parsers, inspectors, explicit migrations/upgrades, and supported serialization helpers.
5. Add a contract-backed AccountingEngineClient under src/core/engine and publish ./client.
6. Preserve root named exports wherever practical.
7. Enforce DRY without moving domain rules into generic helpers.
8. Update package exports, tests, examples, README, API Reference, Installation Guide, roadmap, checklist, and migration notes together.

## Non-goals

- No rewrite or weakening of domain behavior.
- No moving common or persistence into domains.
- No domain dependency on engine, persistence, or utils.
- No React/Vue/Svelte or database dependency in the core package.
- No Tax Engine dependency, tax calculation, legal interpretation, rate selection, returns, or filing.
- No implicit framework, jurisdiction, currency, date, or policy selection.
- No generic untyped payload bags, speculative utilities, placeholder implementations, or empty folders.
- No automatic storage mutation or rewriting of posted accounting history by utilities.
- No public export of README-only or prototype modules.
- No deprecated per-domain package aliases.

## Approaches considered

**A. Full physical reorganization and clean export consolidation — selected.** Move domain folders, add utils and engine, publish ./domains, ./utils, and ./client, remove individual domain package subpaths, and preserve the root facade and persistence/provider paths. This best matches the intended ownership boundaries and removes the maintenance burden of a long export map. The trade-off is a breaking import-path change.

**B. Reorganization with deprecated aliases — rejected.** It preserves the export map and ongoing maintenance burden that this change is intended to remove.

**C. Facade-only consolidation — rejected.** It does not deliver the requested physical source separation.

## Target structure

~~~text
src/
  index.ts
  accounting-engine.ts
  core/
    common/
    domains/
      index.ts
      [all existing accounting domain folders]
    engine/
      index.ts
      client.ts
      client.contract.ts
      client.types.ts
      client.state.ts
      client.errors.ts
    utils/
      index.ts
      builders/
      parsers/
      inspectors/
      migrations/
      serialization/
    persistence/
    index.ts
~~~

The list describes the target. No empty directories are added.

### Placement and dependency rules

- domains contains independent accounting capabilities, their contracts, validators, factories, calculations, errors, tests, and READMEs.
- common remains the lowest-level shared kernel and must not import higher layers.
- persistence contains provider-neutral repositories, adapters, lifecycle contracts, and first-party providers. It depends on domain contracts, never on the client.
- utils composes common and public domain APIs. It does not own accounting rules and is never imported by domain implementations.
- engine contains the client, options, lifecycle, state snapshots, subscriptions, and application orchestration.
- core/index.ts is a small internal composition barrel for the root facade; it must not recreate the old per-domain package export surface.

Permitted dependency direction: common is lowest-level; domains may depend on common and public QuantiFi/MajikMoney APIs; persistence depends on common/domain contracts; utils may compose common/domains; engine may compose common/domains/persistence/utils; root composes public barrels. No circular dependencies or imports through the root facade from inside core.

## Package entrypoints

Keep ".", "./persistence", and the provider subpaths "./persistence/indexeddb", "./persistence/sqlite", and "./persistence/postgresql". Add:

- "./domains": types ./dist/core/domains/index.d.ts; import/default ./dist/core/domains/index.js.
- "./utils": types ./dist/core/utils/index.d.ts; import/default ./dist/core/utils/index.js.
- "./client": types ./dist/core/engine/index.d.ts; import/default ./dist/core/engine/index.js.

Remove all individual domain subpaths; do not add forwarding aliases. For example, consumers replace an import from @thezelijah/accounting-engine/journal-accounting with the same named import from @thezelijah/accounting-engine/domains. Root imports remain available. The docs-only PR does not alter the live package export map; the code PR must update the export map, packed-package tests, and migration guidance together.

## AccountingEngineClient

AccountingEngineClient is the application-facing composition and lifecycle object. It exposes the existing AccountingStore, coordinates explicitly configured overlays and typed integration/extension ports, and provides an observable immutable state snapshot. Domains remain independently usable without it.

Proposed contract:

~~~ts
export interface AccountingEngineClientContract {
  readonly store: AccountingStore;
  readonly state: AccountingEngineClientSnapshot;
  getSnapshot(): AccountingEngineClientSnapshot;
  subscribe(listener: AccountingEngineClientListener): () => void;
  dispose(): Promise<void>;
}

export class AccountingEngineClient
  implements AccountingEngineClientContract {
  private constructor(/* resolved dependencies */) {}
  static init(
    options: AccountingEngineClientOptions = {},
  ): Promise<AccountingEngineClient>;
}
~~~

init() is asynchronous for provider initialization and returns only after setup succeeds. Initialization failures reject and clean up resources already acquired.

Typed options cover:
- persistence: existing AccountingPersistenceAdapter and explicit lifecycle ownership (client or caller); absent adapter means a fresh isolated in-memory store.
- tax: optional external assessment-source port supplying externally determined TaxAssessmentResult facts and matching posted-journal evidence. No tax calculation or tax-law decisions occur in this package.
- overlays: immutable AccountingOverlayDefinition records composed only through exact-version references and an explicit reporting-period query using composeAccountingOverlays().
- customizations: typed extension contracts with identity/version and initialize/dispose lifecycle. Extensions cannot override posting invariants, validation, money behavior, close enforcement, or provider transaction semantics.

Client state lifecycle is ready, disposing, disposed. getSnapshot() returns an immutable snapshot stable between revisions; subscribe() returns an unsubscribe function; listener failures must not corrupt internal lifecycle operations; dispose() is idempotent and closes only client-owned resources. State is runtime state, not persisted accounting data. No framework-specific hook is shipped; React consumers may adapt the subscription contract using useSyncExternalStore.

## DRY and pure-function rules

1. Shared cross-domain invariants belong in common or a focused shared core module.
2. Domain-specific accounting rules remain in their owning domain.
3. Use pure functions for validation, normalization, deterministic calculations, mapping, and inspection when side effects are not required.
4. Persistence, clocks, generated identifiers, external providers, and lifecycle operations remain explicit boundary dependencies.
5. Reuse QuantiFi and MajikMoney; do not duplicate formulas or use floating-point posted-money arithmetic.
6. Utilities accept unknown at parsing boundaries and delegate to authoritative domain validators/factories.
7. Inspectors compose existing validation; they do not create alternate accounting validity rules.
8. Migrations/upgrades require explicit source and target versions, return new payloads/reports, and never mutate input or persist changes.
9. Add utility APIs for demonstrated consumer workflows, not as a generic toolbox.
10. Keep strict types, exact optional-property semantics, bounded inputs, and ESM .js imports.

## Delivery workstreams

1. Domain and export consolidation: folder moves, import rewrites, unified domain barrel, clean export map, root compatibility, and migration docs.
2. Utilities layer: demonstrated DX helpers, focused tests, and the ./utils barrel.
3. Client orchestrator: contract/options, persistence lifecycle ownership, overlay registry, external tax evidence port, typed extension lifecycle, state subscriptions, and ./client export.

The code PR may consolidate workstreams if each has its own tests and review gate. Domain moves must preserve history and be behavior-neutral.

## Acceptance criteria

- All domain folders are physically under src/core/domains; common, persistence, utils, and engine remain separate.
- No implemented domain capability, test, accounting invariant, persistence behavior, provider, README, or source lineage contract is lost.
- domains/index.ts exports implemented domains/shared domain primitives only, not planned or prototype modules.
- ./domains, ./utils, and ./client resolve to declaration/runtime targets; individual domain package subpaths are removed; provider paths remain.
- Root named exports remain available unless an explicit conflict is documented.
- AccountingEngineClient implements its contract, initializes deterministically, exposes immutable state, respects ownership, and disposes idempotently.
- No domains depend on the client; all shared code is deduplicated without semantic changes.
- Architecture, unit, provider, and packed-consumer tests pass; full typecheck/test/build/package verification passes on the implementation PR head.
- README, API Reference, Installation Guide, domain map, decisions, checklist, roadmap, and migration guidance match the shipped surface.

## Builder decisions

Inventory repeated logic before extracting it; extract only identical semantics. Update moved relative imports mechanically and verify the complete graph. Confirm the existing Tax Engine public contract before finalizing the external tax evidence port; if none exists, publish only a typed port and do not add a peer dependency. Keep the first client API minimal. Do not weaken existing provider conformance or architecture tests.

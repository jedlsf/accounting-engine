# Accounting Domain and Package Export Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox ([ ]) syntax for tracking.

**Goal:** Move all accounting domains under src/core/domains, publish one ./domains entrypoint, and remove individual domain package subpaths without losing root imports or runtime behavior.

**Architecture:** Make a history-preserving, behavior-neutral folder move. Keep common and persistence outside domains; preserve the root facade and persistence/provider entrypoints.

**Tech Stack:** TypeScript 7, NodeNext ESM, npm, Vitest, package export map, packed-tarball checks.

**Spec:** docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md

## Global Constraints

- All core implementation remains under src/core.
- QuantiFi owns calculations; MajikMoney owns currency representation/arithmetic.
- Keep strict, noImplicitAny, exactOptionalPropertyTypes, and noUncheckedIndexedAccess enabled.
- Use ESM .js relative imports.
- common has no dependencies on higher layers; domains do not import engine, persistence, or utils.
- Do not export README-only domains or prototypes.
- Preserve root exports; remove individual domain package exports without aliases.
- Do not weaken provider contracts or add runtime dependencies.

## Review Focus

- Moved imports still resolve to the former common/persistence paths.
- Planned or prototype modules become public by accident.
- Barrel exports collide or change root import behavior.
- Optional persistence provider subpaths disappear or load from the root.
- Stale paths remain in tests, scripts, docs, or declarations.

---

### Task 1: Capture behavior/export baseline

**Files:** Modify tests/unit/architecture.test.ts and tests/unit/accounting-engine.test.ts; inspect src/core/index.ts, src/accounting-engine.ts, src/index.ts, package.json, scripts/verify-packed-package.mjs.

**Interfaces:** Existing core barrel/export map -> explicit layout, root-surface, domain-subpath, and persistence-path assertions.

- [ ] Add failing tests: keeps_domain_implementations_under_the_domains_directory, domain_barrel_exports_implemented_domains_only, does_not_publish_individual_domain_subpaths, retains_persistence_provider_subpaths.
- [ ] Run npm test -- tests/unit/architecture.test.ts. Expected: FAIL for the old layout/export map.
- [ ] Assert representative root exports from Foundations, Journals, General Ledger, Reporting, Subledgers, Wave D, and Persistence remain public.
- [ ] Commit: test: define unified domain export architecture.

### Task 2: Physically relocate domain folders

**Files:** Move every current domain folder directly under src/core/ into src/core/domains/. Keep src/core/common/, src/core/persistence/, src/core/index.ts, and src/core/README.md outside domains. Update moved imports, tests, scripts, fixtures, and Markdown links.

**Interfaces:** Existing modules -> identical modules at src/core/domains/<domain>/index.ts.

- [ ] Move folders using Git renames. Include implemented modules and README-only planned scopes; preserve all files and status notes.
- [ ] Update moved modules' relative imports to common/persistence for the additional directory depth. Same-level domain imports remain within domains. Do not import the root facade.
- [ ] Update direct test imports, source scanners, fixture paths, scripts, path allow-lists, and domain README links.
- [ ] Run npm run typecheck and npm test -- tests/unit. Expected: no resolution failures or behavior changes.
- [ ] Commit: refactor: group accounting domains under core/domains.

### Task 3: Create unified domain barrel and root composition

**Files:** Create src/core/domains/index.ts; modify src/core/index.ts, src/accounting-engine.ts, and src/index.ts only if needed.

**Interfaces:** Existing domain barrels -> one curated ./domains entrypoint.

- [ ] Export shared domain primitives from ../common/index.js and implemented domain barrels only. Exclude README-only scopes and specialized-accounting prototypes. Resolve duplicate names explicitly.
- [ ] Recompose core/index.ts from domains, engine, and persistence. Keep utils on its own subpath unless root exposure is necessary and collision-free.
- [ ] Run npm test -- tests/unit/accounting-engine.test.ts. Expected: root exports remain intact.
- [ ] Commit: refactor: add unified accounting domains barrel.

### Task 4: Consolidate package exports

**Files:** Modify package.json, scripts/verify-packed-package.mjs, tests/unit/architecture.test.ts, README.md, API_REFERENCE.md, INSTALLATION_GUIDE.md, CHANGELOG.md, and migration guidance.

**Interfaces:** Add ./domains, ./utils, ./client; remove individual domain subpaths; retain root and persistence/provider paths.

- [ ] Assert ./domains maps to dist/core/domains/index, ./utils to dist/core/utils/index, and ./client to dist/core/engine/index for types/import/default.
- [ ] Remove all individual domain package entries. Do not add aliases.
- [ ] Add packed-consumer imports for root, domains, client, utils, and each persistence provider; prove optional SDKs are not eagerly loaded.
- [ ] Document the breaking import migration from individual domain subpaths to /domains.
- [ ] Run npm run check. Expected: typecheck, full tests, build, and packed package verification pass.
- [ ] Commit: feat!: consolidate accounting package entrypoints.

### Task 5: Final architecture/path audit

**Files:** Modify tests/unit/architecture.test.ts, src/core/README.md, docs/README.md, and architecture docs.

**Interfaces:** Final tree/export map -> machine-checked architecture and current docs.

- [ ] Assert domains do not import engine, persistence, or utils; common does not import higher layers; no relative dependency cycles exist.
- [ ] Scan source, tests, scripts, docs, examples, package exports, and packed checks for old direct-domain paths. Historical references are permitted only in migration docs.
- [ ] Run npm run check and git diff --check. Expected: no type, test, build, packed-consumer, architecture, or whitespace failures.
- [ ] Commit: docs: align unified accounting domain structure.

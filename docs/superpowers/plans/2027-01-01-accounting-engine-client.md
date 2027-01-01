# AccountingEngineClient Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox ([ ]) syntax for tracking.

**Goal:** Add a framework-neutral, contract-backed AccountingEngineClient composing the existing Accounting Store, persistence lifecycle, explicit overlay registry, external tax-evidence source, typed extensions, and observable client state.

**Architecture:** The client is an application-facing orchestrator under src/core/engine. Domains remain independently importable and own accounting rules. Initialization is asynchronous; state snapshots are immutable; subscriptions are framework-neutral; disposal respects explicit persistence ownership.

**Tech Stack:** TypeScript 7, NodeNext ESM, Vitest, existing Accounting Store/persistence APIs and overlay composition.

**Spec:** docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md

## Global Constraints

- AccountingEngineClient implements AccountingEngineClientContract.
- AccountingEngineClient.init(options = {}) returns a Promise.
- Domains never depend on engine/client.
- Reuse createAccountingStore(), AccountingStore, and AccountingPersistenceAdapter.
- Persistence ownership is explicit: client or caller.
- Tax integrations supply externally determined evidence only; no calculations or legal interpretation.
- Overlay selection uses exact versions and explicit reporting-period scope.
- Extensions cannot override accounting invariants or provider transaction boundaries.
- No framework dependency or framework hook is shipped.
- State snapshots expose no secrets/live clients/mutable internals.
- Disposal is idempotent and never closes caller-owned adapters.

## Review Focus

- Failed initialization leaves a client-owned provider or extension open.
- Concurrent disposal closes an adapter more than once.
- Listener errors interrupt internal cleanup.
- Borrowed persistence is initialized or closed by the client.
- Overlay selection falls back to latest or tax integration calculates internally.

---

### Task 1: Define contracts and options

**Files:** Create src/core/engine/client.contract.ts, client.types.ts, client.state.ts, client.errors.ts, index.ts; test tests/unit/engine/accounting-engine-client-contract.test.ts.

**Interfaces:** AccountingStore, AccountingPersistenceAdapter, overlay and tax evidence types -> AccountingEngineClientContract, options, snapshot, listener, extension contracts, typed errors.

- [ ] Add compile-time tests for public names, lifecycle statuses, read-only snapshot fields, and typed options; reject any/untyped bags.
- [ ] Run npm run typecheck. Expected: FAIL until the contracts exist.
- [ ] Define contract with store, state, getSnapshot(), subscribe(listener), and dispose().
- [ ] Type persistence adapter + ownership; external tax source returns TaxAssessmentResult and TaxAssessmentEvent; overlays are exact-version definitions; extensions have identity/version and initialize/dispose lifecycle.
- [ ] Commit: feat: define AccountingEngineClient contracts.

### Task 2: Implement async initialization

**Files:** Create src/core/engine/client.ts; modify client.state.ts; test tests/unit/engine/accounting-engine-client-init.test.ts.

**Interfaces:** Task 1 contracts + existing adapter/store APIs -> AccountingEngineClient.init(options).

- [ ] Test fresh isolated in-memory defaults, custom adapter, owned/borrowed modes, concurrent init, extension order, safe descriptor exposure.
- [ ] Run focused tests. Expected: FAIL.
- [ ] Keep constructor private. Initialize only client-owned adapters; borrowed adapters remain caller-managed. Create store through createAccountingStore({ adapter }).
- [ ] On failure, close acquired client-owned resources in reverse order and reject.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: initialize AccountingEngineClient with persistence.

### Task 3: State and subscriptions

**Files:** Modify src/core/engine/client.ts and client.state.ts; test tests/unit/engine/accounting-engine-client-state.test.ts.

**Interfaces:** Immutable snapshot + listener subscription + idempotent dispose.

- [ ] Test ready → disposing → disposed, immutable snapshots, stable identity per revision, subscribe/unsubscribe, listener errors, and concurrent/repeated disposal.
- [ ] Implement single snapshot per revision and notify after publication; listener errors cannot interrupt lifecycle operations.
- [ ] Dispose extensions in reverse order and close only client-owned adapters; concurrent calls share one completion Promise.
- [ ] Reject client operations after disposal with a typed error.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: add observable accounting client lifecycle.

### Task 4: Overlay and tax-evidence integrations

**Files:** Modify client.ts/client.types.ts; add client.integrations.ts only if justified; test tests/unit/engine/accounting-engine-client-integrations.test.ts.

**Interfaces:** composeAccountingOverlays(), AccountingOverlayDefinition, TaxAssessmentResult/Event -> read-only overlay registry and external evidence-source reference.

- [ ] Test exact overlay versions, missing/duplicate versions, invalid periods, jurisdiction mismatch, explicit country scope; no latest/locale fallback.
- [ ] Test tax source supplies external assessment facts plus matching posted-journal evidence; assert no tax calculation/classification/journal posting by the client.
- [ ] Delegate overlay composition to the existing pure function. Validate tax evidence through recordTaxAssessmentResult() when caller records it.
- [ ] Do not create a tax persistence repository without a separately approved storage contract.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: compose accounting overlays and external tax evidence.

### Task 5: Typed extensions/customizations

**Files:** Modify client.contract.ts, client.types.ts, client.ts; test tests/unit/engine/accounting-engine-client-extensions.test.ts.

**Interfaces:** customizations.extensions -> typed extension lifecycle.

- [ ] Test unique IDs, duplicate rejection, deterministic initialization, rollback after failure, reverse disposal, and read-only extension context.
- [ ] Expose only the typed integration context needed. Preserve posting, money, validation, close, and persistence invariants.
- [ ] Do not add arbitrary bags, monkey-patching, or runtime method replacement.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: add typed accounting client extensions.

### Task 6: Publish client path and verify

**Files:** Modify engine/index.ts, core/index.ts, accounting-engine.ts, package.json, packed-package script/tests, README.md, API_REFERENCE.md, INSTALLATION_GUIDE.md.

**Interfaces:** @thezelijah/accounting-engine/client and root-accessible client exports.

- [ ] Add packed tests for client imports; assert no React/Vue/Svelte dependency and no eager optional provider load.
- [ ] Export client, contract, types, state, and errors only; keep internal integration helpers unexported.
- [ ] Map types/import/default to dist/core/engine/index; preserve root and persistence paths.
- [ ] Document init, ownership, state subscriptions, overlay exact-version behavior, tax evidence boundary, extension limits, and disposal. React useSyncExternalStore stays consumer-side.
- [ ] Run npm run check and git diff --check. Expected: typecheck, tests, build, architecture, packed, and whitespace checks pass.
- [ ] Commit: feat: publish AccountingEngineClient.

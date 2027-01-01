# Accounting Engine Client and Remote Service Implementation Plan

> **Execution:** Native, task-by-task implementation with test-first commits and GitHub Actions verification.
> **Design:** [Approved client and remote service design](../specs/2027-01-02-accounting-engine-client-and-remote-service-design.md)
> **Target:** `feat/accounting-engine-client-runtime` → `main`

**Goal:** Deliver a namespaced application-facing `AccountingEngineClient`, retain its established lifecycle/store contracts, and make it safely subclassable so consumer applications can compose typed service API clients configured for independent online endpoints.

## Implementation progress

The active implementation branch has added the following code and focused tests:

- [x] Task 1 foundation: inherited async factory, compatibility `init()`, subclass hooks, cleanup rollback, immutable workspace, typed events, and in-flight operation draining.
- [x] Task 2 foundation: injected transport/authorizer endpoint client, HTTPS/loopback policy, relative-path confinement, deterministic header precedence, and safe typed errors.
- [x] Task 3: journal and ledger namespaces, versioned lifecycle persistence, atomic posting delegation, and projection-only recovery after a successful journal commit.
- [x] Task 4: period controls, close checklist, adjustment authorization/cutoff and recurring schedule namespaces using existing pure domain transitions and optimistic repository writes.
- [x] Task 5: reporting and immutable snapshot namespaces (mapping/projection, actuals, reconciliation, disclosures, audit, MIS, artifact manifests and exact-version packs).
- [x] Task 6: engine/client guide, API reference, root README backlink and implementation-plan progress updates. Final full public API diff review remains part of PR review.
- [ ] Task 7: executable local verification and GitHub Actions evidence.

Focused tests have been added for the implemented areas, but they have **not yet been executed** in the connector environment. Do not treat authored tests as passing evidence. Run the full package gate from a clean checkout before merging. Task 7 is intentionally pending.

## Global constraints

- Domain modules remain independent of the engine client; all service methods delegate to existing domain factories, lifecycle operations, and persistence repositories.
- Preserve `AccountingEngineClient.init()` and `client.store`; add `create()` as the preferred async factory.
- Preserve concrete subclass types and allow subclass-specific constructor options through the inherited static factory.
- Initialize subclass services only after the accounting store and registered extensions are ready; always run base cleanup even if a subclass hook fails.
- Remote API clients are not accounting persistence adapters and cannot commit journals or rewrite accounting history.
- No Axios, Supabase, Tauri, Fetch implementation, authentication vendor, UI framework, service-specific endpoint, or new required runtime dependency.
- Do not add implicit persistence for caller-owned charts, entities, ledger books, or workspace context.
- Maintain strict TypeScript, exact optional-property semantics, no explicit or inferred `any`, and JSDoc for every new public API.
- CI workflow definitions and unrelated domains remain unchanged.

## Task 1 — Subclass-safe lifecycle, events, and workspace

**Files:** Modify `src/core/engine/index.ts`; extend `tests/unit/engine/accounting-engine-client.test.ts`; add focused subclass and workspace tests under `tests/unit/engine/`.

**Contracts:** Existing `AccountingEngineClientOptions`, `AccountingEngineExtensionContext`, snapshot and `JournalValidationContext`; new `AccountingEngineWorkspace`, workspace identity projection, event map/listeners, and protected `onInitialize` / `onDispose` hooks.

**Tests first**
- Inherited `create()` and compatibility `init()` return the concrete subclass and accept subtype-specific options.
- The store and registered extensions initialize before `onInitialize`.
- Partial subclass initialization is rolled back; `onDispose`, extension cleanup, and client-owned adapter cleanup all run even if one cleanup step fails.
- Workspace set/get/clear, immutable selected value, safe identity in snapshots, typed missing-workspace error, and explicit overrides for multi-book operations.
- Event listener failures are isolated; failed operations emit a typed error event and still reject their Promise.

**Implementation**
- Replace the private construction-only lifecycle with a protected subclass constructor plus one non-overridable internal initialization path.
- Add `create()` and retain `init()` as an alias through the same path.
- Publish the ready snapshot only after persistence, store, extensions, and subclass initialization succeed.
- Keep snapshot subscriptions separate from typed domain events.

## Task 2 — Transport-neutral endpoint API client

**Files:** Add `src/core/engine/api/{types,errors,client,index}.ts` and `tests/unit/engine/accounting-api-client.test.ts`.

**Contracts:** `AccountingApiHttpMethod`, request/response, transport, request-authorizer, client options, `AccountingApiClient`, and safe typed API errors.

**Tests first**
- Require absolute HTTPS endpoints by default; allow HTTP only for loopback when an explicit development option is set.
- Reject URL userinfo, query, fragment, malformed endpoints, absolute route URLs, cross-origin routes, and base-path escapes including encoded traversal.
- Verify endpoint-relative resolution and deterministic header precedence: default, request, authorizer.
- Invoke the authorizer for each request and forward AbortSignal.
- Convert non-success HTTP responses into safe typed errors; preserve transport causes without exposing headers, tokens, or request content.
- Disposal is idempotent and prevents later requests.

**Implementation**
- Require injected transport, accept optional authorizer, use standard `URL`, and do not access browser globals.
- Do not persist credentials, log sensitive data, follow implicit retry rules, or forward authorization across origins.
- API-specific subclasses own route constants, DTO runtime validation, response envelopes, caches, retries, and principal/session invalidation.

## Task 3 — Journal and ledger service namespaces

**Files:** Add `services/journals.ts`, `services/ledger.ts`, and focused unit tests; expose readonly service namespaces from `AccountingEngineClient`.

**Contracts and methods**
- Journals reuse `JournalEntryInput`, `JournalValidationContext`, `JournalLifecycleCommand`, `CreateReversalJournalInput`, `JournalPostingBatchInput`, `JournalPostingCommitResult`, `JournalQueryFilter`, and current repository interfaces.
- `journals`: `createDraft`, `get`, `query`, `submit`, `approve`, `reject`, `reopenRejected`, `createReversal`, `postBatch`.
- `ledger`: `getPosting`, `queryPostings`, `getAccountBalance`, `queryTrialBalance`, `rebuild`, `projectCommittedBatch`.

**Tests first**
- Journal methods delegate validation/state changes to existing functions and append versioned snapshots with expected-version guards.
- Explicit operation context wins over selected workspace.
- Posting orders prepare → atomic journal commit → GL projection.
- A projection failure retains the successful journal commit result and `journalCommitted: true`; recovery reprojects the original commit without committing journals again.
- Ledger balances, Trial Balance, posting queries, and rebuild delegate to existing store/repository methods.

## Task 4 — Accounting period service namespace

**Files:** Add `services/periods.ts` and focused period-service unit tests.

**Contracts and methods**
- Reuse `AccountingPeriodControl`, `PeriodCloseChecklist`, `PeriodAdjustmentAuthorization`, `RecurringJournalSchedule`, all current command/input types, existing pure transition functions, and `AccountingPeriodRepository`.
- Expose create/get and existing soft-close, hard-close, reopen, checklist complete/waive/submit/approve/reject, adjustment approval/rejection, schedule pause/resume/complete, and bounded occurrence listing.

**Tests first**
- Every transition reads the current snapshot, calls the existing pure transition, then appends with optimistic version protection.
- Missing records return a stable typed not-found error.
- Stale concurrent writes propagate; do not silently retry or bypass close/posting policy.

## Task 5 — Reporting and immutable snapshot service namespaces

**Files:** Add `services/reporting.ts`, `actuals.ts`, `reconciliation.ts`, `disclosures.ts`, `audit.ts`, `mis.ts`, `artifacts.ts`, and `packs.ts`, each with focused tests.

**Contracts and methods**
- Reporting delegates mapping-set creation and financial statement projection to existing functions.
- Actuals exposes the existing read and consumer-export compositions; it is not a new repository.
- Reconciliation creates runs and persists/reads exact and latest snapshots through `store.reporting.reconciliationRuns`.
- Disclosures creates assemblies, assesses coverage against an explicit caller-supplied requirement set, and persists assembly/assessment snapshots through their existing repositories.
- Audit creates and persists immutable evidence-register snapshots; it does not add authenticity or assurance judgments.
- MIS composes Accounting Actuals with caller-supplied external series and persists snapshots; it does not calculate budgets/forecasts/KPIs.
- Artifacts creates and reads manifests; render/store flows are exposed only where the existing renderer/storage adapter contract proves bytes were actually created.
- Packs exposes exact-version registry/manifest/authority/applicability/conformance snapshots through `store.jurisdictionPacks`; it never infers jurisdiction or silently selects latest rules.

**Tests first**
- Use existing factories and exact snapshot repository methods; do not duplicate domain calculations or fabricate CRUD.
- Preserve source revisions, completeness, provenance, and exact versions.
- Coverage uses only the explicit requirement set.
- Artifact metadata never implies an unexecuted render/storage step.
- Pack lookups do not infer jurisdictions or auto-select latest frameworks.

## Task 6 — Public exports and documentation

**Files:** Modify engine/core barrels and relevant README/API docs; add `src/core/engine/README.md` if consistent with existing docs layout.

**Tests first**
- Existing root, `./client`, and persistence imports remain compatible.
- New client/API contracts are available from the curated client and deliberate root exports.
- Generated declaration output preserves a derived client's subtype-specific API properties.
- No UI framework or optional provider is eagerly imported.

**Implementation**
- Preserve package export paths unless a concrete new subpath is required.
- Document service namespaces, workspace semantics, posting recovery, subclass lifecycle hooks, endpoint validation, transport/authorizer composition, and responsibility for remote caching/session invalidation.
- Add public JSDoc; do not change package dependencies or CI.

## Task 7 — Final verification

From a clean checkout, run:
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run check:package`
- `npm run check`
- `git diff --check`

Inspect the full PR diff, verify every accepted requirement against the design, inspect actual GitHub Actions run status and job logs, and report any unavailable local check honestly.

## Review focus

- Static factory type safety: concrete subclass and subclass-only options must remain typed without explicit `any`.
- Failed subclass initialization must release partial API resources and client-owned persistence.
- Cleanup failures must not mask original errors.
- Endpoint route validation must reject origin changes and parent path escapes, including encoded traversal.
- Authorizer headers override request/default headers and are refreshed per request.
- Journal commit is never repeated to recover a failed GL projection.
- Snapshot operations use exact repository identities/versions.
- Event listener exceptions cannot interrupt operations/disposal.
- Existing `init()` and `store` consumers remain source-compatible.

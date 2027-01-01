# Accounting Engine Client and Remote Service Extension Design

**Status:** Proposed; awaiting approval  
**Date:** 2027-01-02  
**Baseline:** `main` at `be8184ecc87a528fad3f6ecab34671c0f5003aeb862d4a3b7ddcfbf65bff531f`  
**Package:** `@thezelijah/accounting-engine`

## 1. Intent

Turn the existing lifecycle-only `AccountingEngineClient` into the application-facing orchestration layer for the implemented accounting domains. The client should offer a coherent, namespaced API that lets an accounting application perform common workflows without manually composing factories, lifecycle functions, persistence repositories, and projection steps for every operation.

The client must also be extensible in the same broad way as the Majik Signature client stack: an application or integration package can derive a specialized client, attach typed service API clients, configure each API client for its own online endpoint, and add authenticated remote operations without modifying the accounting domain or introducing a network dependency into the base engine.

The result has two distinct extension surfaces:

1. **Accounting domain services** — stable, first-party namespaces that orchestrate the existing local accounting domain functions and `AccountingStore`.
2. **Remote service APIs** — application- or integration-owned, endpoint-specific API clients that can be composed into a subclass of `AccountingEngineClient`.

These surfaces must remain separate. A remote HTTP API is not an accounting persistence adapter, and remote service availability must not change the correctness of local journal, ledger, or period rules.

## 2. Current repository facts

- `src/core/engine/index.ts` currently provides a lifecycle/composition shell. It already supports an `AccountingStore`, explicit adapter ownership, overlay composition, external tax evidence, typed lifecycle extensions, immutable snapshots, subscriptions, and idempotent disposal.
- `AccountingStore` already exposes journal, General Ledger, period, reporting-snapshot, and jurisdiction-pack repositories, plus journal-to-ledger projection, ledger rebuild, balance, and Trial Balance operations.
- The existing `./client` package export already targets `src/core/engine/index.ts`; no new package subpath is needed for the client itself.
- The current constructor is private and static `init()` constructs the base client directly. That prevents an application from deriving a client and reliably using the same initialization/cleanup path.
- The domain source already owns the accounting behavior: journal validation/lifecycle/posting, period controls and close, statement mappings/projections, actuals, reconciliation, disclosures, audit evidence, MIS compositions, artifacts, and jurisdiction packs.
- There is no general persistence repository for caller-owned chart definitions, accounting entities, books, or complete `AccountingContext` records. The client must not invent CRUD persistence for those objects.
- The engine's architecture rules require core logic to remain free of mandatory database, network, UI, cloud, and web-framework dependencies. Provider SDKs and remote API transports must be injected and optional.

## 3. Reference implementation findings

Only the supplied reference repositories were used for architectural context:

- [Majik Signature Client](https://github.com/Majikah/majik-signature-client)
- [Majik Key Client](https://github.com/Majikah/majik-key-client)
- [Majik BuWiz Client](https://github.com/Majikah/majik-buwiz-client)
- [Majik BuWiz Desktop](https://github.com/Majikah/majik-buwiz-desktop)
- [Majik Signature Desktop](https://github.com/Majikah/majik-signature-desktop)

Relevant patterns to reuse:

- `MajikSignatureClient` builds on its base client and adds typed managers, optional manager/adapter injection, a static asynchronous `create()` factory, explicit hydration, and domain events.
- `MajikSignatureClientDatabase` extends the Tauri-facing client rather than changing the crypto/domain SDK. It composes an endpoint-specific HTTP client, request authentication/signing, typed response contracts, remote service methods, and bounded in-memory caches. Its user/session changes invalidate user-scoped initialization and cached data.
- The desktop wrapper opens the database client before exposing it to the application and cleans up a partially initialized client on failure. UI context, loading state, and framework hooks remain in the desktop application.
- `MajikBuwizClient` demonstrates high-level business workflows over injected domain managers and repositories, rather than requiring each UI feature to construct its own storage plumbing.

Adaptation for Accounting Engine:

- Use namespaced accounting services rather than copying the very large flat method surface of `MajikSignatureClient`.
- Make the engine client safely subclassable and preserve one async factory/lifecycle path.
- Let specialized clients compose their own typed API service objects and endpoint configuration, following the `MajikSignatureClientDatabase` inheritance/composition pattern.
- Expose a small transport-neutral API request contract so service packages may use Fetch, Axios, Tauri, a signed native bridge, or another supported transport without the core package depending on any of them.
- Do not copy Supabase, Tauri, browser globals, Axios, Majik-specific credentials, or desktop-specific user models into Accounting Engine.

## 4. Goals

1. Provide a single `AccountingEngineClient` with discoverable, strongly typed domain service namespaces.
2. Orchestrate existing domain functions and persistence contracts; do not reproduce accounting calculations or validation rules in the client.
3. Provide a first-class immutable workspace selection to reduce repetitive context plumbing while preserving explicit multi-book and multi-entity overrides.
4. Preserve recoverability and truthfulness around multi-step workflows, especially journal commit followed by General Ledger projection.
5. Support derived client classes with their own typed properties, remote API clients, endpoint configuration, initialization, and cleanup.
6. Provide a reusable typed endpoint/transport/authentication contract without selecting an HTTP library or authentication vendor.
7. Preserve the existing `store`, lifecycle snapshot subscription, adapter ownership, overlay, tax-evidence, and extension contracts where possible.
8. Keep `./client` and root exports deliberate, and document both local accounting and remote API composition.

## 5. Non-goals

- No actual Majikah cloud, tax, payroll, billing, identity, or other third-party API integration is included in this client architecture change. No online endpoint was specified.
- No required Fetch, Axios, Supabase, Tauri, React, Vue, Svelte, ORM, database driver, or cloud SDK dependency.
- No authentication, login, token refresh, tenant model, user model, or credential storage is owned by the base Accounting Engine client.
- No remote API is represented as an `AccountingPersistenceAdapter`; remote APIs do not silently become the source of truth for local accounting records.
- No automatic sync, background retry, offline queue, conflict-resolution system, or cross-server transaction guarantee.
- No domain rule, validation, framework selection, tax interpretation, accounting policy, journal creation, or posting behavior is duplicated in the client.
- No implicit persistence is added for chart definitions, workspace definitions, entity records, or other caller-owned reference data.
- No React context/provider or application UI wrapper is shipped by the core SDK.

## 6. Approaches considered

### Accounting client shape

**A. One large flat client class — rejected.**  
Every domain operation would become another method on `AccountingEngineClient`. This initially looks convenient, but creates a large, difficult-to-navigate public surface and tightly couples unrelated domain areas.

**B. One client with namespaced domain services — selected.**  
The client exposes stable groups such as `client.journals`, `client.ledger`, and `client.periods`. Each group is a typed orchestration facade over the existing domain functions and store repositories. This keeps the app-facing experience coherent while keeping domain ownership distinct.

**C. Keep the current thin lifecycle wrapper — rejected.**  
Callers would continue to manually sequence domain operations, repositories, and projection steps. That does not meet the application-facing workflow goal.

### Remote API extension shape

**A. Put remote endpoints and auth directly into the base accounting client — rejected.**  
This would make the universal accounting client depend on service-specific identity, endpoints, credentials, response envelopes, and network availability. It conflicts with the repository's dependency boundaries.

**B. Subclass the client and compose typed endpoint-specific API clients — selected.**  
An application can derive a client such as `AccountingEngineClientDatabase` or `MajikahAccountingClient`, expose typed properties such as `client.cloud` or `client.payroll`, and compose one API client per endpoint. The base client offers protected lifecycle hooks and shared endpoint/transport/auth contracts. This mirrors the useful separation in `MajikSignatureClientDatabase` while keeping service details outside the core accounting domains.

**C. Add only a dynamic string-keyed API registry — rejected as the primary model.**  
A dynamic registry can be useful for runtime plugin discovery, but it weakens discoverability and compile-time access to concrete service methods. Typed subclasses and properties are the primary extension model. Existing typed lifecycle extensions remain available for add-on behaviors that do not need a new public client subclass.

## 7. First-party AccountingEngineClient API

### 7.1 Construction and lifecycle

The client should provide an asynchronous factory that returns a ready instance. The implementation must support derived constructors and return the concrete derived type. Preserve `AccountingEngineClient.init(options)` as a compatibility alias to the same initialization path; introduce `create(options)` as the preferred name, matching the reference client pattern.

The base constructor becomes subclass-accessible rather than private. Core initialization must be controlled by a non-overridable internal path which:

1. validates options and extension identities;
2. initializes only client-owned persistence;
3. composes the `AccountingStore`;
4. initializes registered lifecycle extensions in order;
5. runs a protected subclass hook for additional services;
6. publishes the ready state only after all required initialization succeeds.

A protected `onInitialize(context)` hook allows a derived client to initialize endpoint-specific API services after the accounting store is ready. A protected `onDispose(context)` hook releases those services before the base client closes client-owned persistence. Hooks must be guarded so partial initialization is cleaned up and disposal remains idempotent. A subclass must not need to override the public factory or reproduce the base cleanup logic.

If subclass initialization fails, the factory must dispose every acquired resource and rethrow the original failure. Cleanup failures must be retained using the existing lifecycle-error pattern without silently replacing the original error.

The base client retains:
- `store` as a low-level escape hatch;
- immutable `state`, `getSnapshot()`, and `subscribe()`;
- explicit persistence ownership;
- overlay composition and the external tax evidence source;
- ordered typed lifecycle extensions;
- idempotent `dispose()`.

Add typed `on()` / `off()` domain events, following the client references. Initial event categories should cover workspace changes, completed domain operations, API service lifecycle changes where applicable, and errors. Listener failures must be isolated. An operation that fails emits an error event with a stable operation name and then rethrows; an event is not a replacement for the operation's Promise result.

### 7.2 Workspace context

Expose a typed workspace controller:

```ts
export type AccountingEngineWorkspace = JournalValidationContext;
```

The workspace reuses the existing `JournalValidationContext` contract rather than defining a parallel context shape. The workspace controller supports `get()`, `set(workspace)`, and `clear()`. Its selected value is immutable and appears in the client snapshot only as a safe identity projection (entity, ledger book, accounting basis, and period IDs), not as an unbounded copy of definitions.

The workspace is runtime selection state. It is not silently persisted by the engine. Applications may persist their chosen workspace through their own settings or storage layer and restore it explicitly.

Operations that require an `AccountingContext`, chart, or dimension catalogue use the active workspace when no explicit override is supplied. A missing required workspace produces a stable typed `workspace-required` error. An explicit context/workspace override is supported for cross-book and multi-entity workflows; the active workspace must never silently override an explicit value.

The workspace does not authenticate a user, grant permissions, or prove ownership of an entity/book.

### 7.3 Domain service namespaces

The selected service surface is:

| Namespace | Responsibilities and first-party operations |
|---|---|
| `workspace` | Read, set, and clear the selected immutable accounting workspace. |
| `journals` | `createDraft`, `get`, `query`, `submit`, `approve`, `reject`, `reopenRejected`, `createReversal`, and `postBatch`. Use journal factories, lifecycle functions, validation, and `store.journals`. |
| `ledger` | `getPosting`, `queryPostings`, `getAccountBalance`, `queryTrialBalance`, `rebuild`, and `projectCommittedBatch`. Use `store.generalLedger` and existing store methods. |
| `periods` | Create/read period controls, close checklists, adjustment authorizations, recurring schedules; execute supported soft-close, close, reopen, checklist, authorization, and schedule transitions through existing functions and `store.periods`. |
| `reporting` | Build explicit statement mapping sets and project financial statements using caller-supplied mappings, selected workspace context, and Trial Balance input. |
| `actuals` | Read revision-pinned Accounting Actuals and create the existing downstream consumer export. This is a read/composition facade, not a new actuals repository. |
| `reconciliation` | Create and persist reconciliation run snapshots, retrieve exact/latest versions, and expose existing source normalizers. |
| `disclosures` | Create and persist disclosure assemblies, assess coverage against an explicit caller-maintained requirement set, and retrieve snapshots. |
| `audit` | Create and persist immutable audit evidence register snapshots and retrieve versions. No authenticity or assurance judgment is added. |
| `mis` | Compose and persist MIS report snapshots using Accounting Actuals and caller-supplied external series; do not calculate budgets, forecasts, or operational KPIs. |
| `artifacts` | Create/read report-artifact manifests and coordinate existing render/store adapter workflows only when the required renderer/storage adapter is explicitly configured. |
| `packs` | Read and persist the existing jurisdiction registry, pack, authority-source, applicability, and conformance snapshots using exact versions; never infer a jurisdiction or choose a latest framework automatically. |

Each namespace must expose public methods backed by existing domain functions and repositories. The implementation plan will bind every method to the exact current exported input/result types and tests. Where the current repository has no persistence method or provider operation, the namespace may expose a pure operation or read-only composition, but it must not fabricate storage behavior.

Specialist domains that are not currently represented by `AccountingStore` repositories remain directly importable from `./domains`. They may be incorporated through caller-owned typed extensions or a specialized subclass; this first client change must not invent generalized CRUD or storage for them.

### 7.4 Journal-to-ledger posting boundary

`journals.postBatch(input)` is a convenience workflow over the existing posting contract:

1. prepare/validate the batch using the existing journal posting function;
2. atomically commit the prepared journal batch through `store.journals`;
3. project the committed result through `store.projectJournalBatch()`;
4. return both the authoritative journal commit result and the General Ledger projection result.

Journal history is authoritative. The journal commit and its derived General Ledger projection are two distinct operations. If the journal commit succeeds but ledger projection fails, the client must not report that the journal post itself failed or discard the committed result.

Introduce a typed projection failure such as `AccountingEnginePostingProjectionError` carrying the successful `JournalPostingCommitResult`, the projection cause, and an explicit `journalCommitted: true` marker. Recovery is performed through `ledger.projectCommittedBatch(commitResult)`, which delegates to the existing idempotent projection boundary. Do not issue a second journal commit to recover a projection failure.

### 7.5 State and events

The immutable client snapshot continues to represent runtime state, not accounting records. It should include lifecycle status and revision, initialized lifecycle extension identities, and the selected workspace identity when configured. Do not put live API clients, raw persistence adapters, credentials, user sessions, or mutable repository internals in snapshots.

Keep the lifecycle `subscribe(listener)` contract separate from typed domain events. A UI can subscribe to lifecycle/workspace updates and use the domain event stream for operation notifications without requiring a UI framework in the package.

## 8. Remote API extension architecture

### 8.1 Subclass composition

A specialized client owns the shape of its remote API and exposes it as a typed property. For example:

```ts
class PayrollApiClient extends AccountingApiClient {
  async getPayrollActuals(query: PayrollActualsQuery): Promise<PayrollActuals> {
    return this.request({
      method: "GET",
      path: "v1/payroll/actuals",
      query,
    });
  }
}

class CompanyAccountingClient extends AccountingEngineClient {
  readonly payroll: PayrollApiClient;

  constructor(options: CompanyAccountingClientOptions) {
    super(options);
    this.payroll = new PayrollApiClient({
      endpoint: options.payroll.endpoint,
      transport: options.payroll.transport,
      authorizer: options.payroll.authorizer,
    });
  }

  protected override async onInitialize(): Promise<void> {
    await this.payroll.initialize();
  }

  protected override async onDispose(): Promise<void> {
    await this.payroll.dispose();
  }
}

const client = await CompanyAccountingClient.create(options);
const actuals = await client.payroll.getPayrollActuals(query);
```

The example is illustrative. The core package does not ship a payroll API, endpoint, or credential implementation. Subclasses may compose multiple APIs, each with a distinct base endpoint, transport, authorizer, and cache/lifecycle policy.

### 8.2 Transport-neutral endpoint client

Provide a small reusable endpoint client contract and base implementation in the engine layer:

```ts
export type AccountingApiHttpMethod =
  | "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface AccountingApiRequest {
  readonly method: AccountingApiHttpMethod;
  readonly url: URL;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
}

export interface AccountingApiResponse<TData> {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly data: TData;
}

export interface AccountingApiTransport {
  send<TData>(request: AccountingApiRequest):
    Promise<AccountingApiResponse<TData>>;
}

export interface AccountingApiRequestAuthorizer {
  authorize(request: Omit<AccountingApiRequest, "headers">):
    Promise<Readonly<Record<string, string>>>;
}

export interface AccountingApiClientOptions {
  readonly endpoint: string | URL;
  readonly transport: AccountingApiTransport;
  readonly authorizer?: AccountingApiRequestAuthorizer;
  readonly defaultHeaders?: Readonly<Record<string, string>>;
}
```

`AccountingApiClient` resolves relative endpoint paths, composes headers in this fixed precedence order — default headers, request headers, then authorizer headers (authorizer values win) — delegates the request to the injected transport, and returns typed response data. API-specific subclasses own route names, DTO validation, response-envelope interpretation, service error mapping, retries (when appropriate), and caches.

The base API client must not perform implicit login, persist credentials, or assume bearer tokens. The authorizer is invoked for each request so it can resolve a current session or produce request signatures without storing secrets in the client. It can represent a bearer-token provider, API-key signer, request-signing bridge, or another caller-owned authorization mechanism.

### 8.3 Endpoint and transport safety

- Each API client has its own explicit absolute endpoint. No implicit global API URL or production endpoint is supplied.
- Require HTTPS by default. Permit insecure HTTP only for loopback development/test endpoints through an explicit option.
- Reject endpoint URLs containing embedded username/password, query, or fragment components.
- API methods supply relative paths only. The base client resolves paths against the configured endpoint and rejects attempts to change the endpoint origin or escape the configured base path.
- Do not forward authorization headers across cross-origin redirects. The transport contract must document redirect behavior and caller control.
- The API client passes an abort signal through when supplied and does not invent retry semantics for non-idempotent writes.
- Do not log authorization headers, API keys, request-signing material, raw session objects, full sensitive request bodies, or provider credentials. Error metadata and snapshots must be safe.
- Remote response bodies are untrusted. Typed TypeScript generics do not replace runtime validation at service boundaries.
- API-specific caches must be bounded, scoped by the relevant principal/tenant and service inputs, and invalidated when identity or authorization context changes. Cache ownership remains with the service API client, not the accounting store.
- The remote API layer must not claim transactional atomicity with local persistence or alter the posting commit boundary.

### 8.4 Relationship to persistence and lifecycle extensions

Keep three concepts distinct:

1. `AccountingPersistenceAdapter` provides the local accounting store's transactional, immutable, revisioned persistence contract.
2. `AccountingApiTransport` sends requests to a remote service endpoint. It has no authority to commit local journals or rewrite local accounting history.
3. `AccountingEngineExtension` remains the ordered typed extension lifecycle for add-on accounting integrations that need the store/context but do not need a specialized client subclass.

A specialized client can use both a local persistence adapter and multiple remote API clients. A remote service must not silently replace a required local repository or be treated as a conforming persistence provider.

### 8.5 User/session changes

The base client does not own authentication. A specialized client can expose a typed session/user setter or update its request authorizer. When the authenticated principal changes or is cleared, the specialized service layer must:
- stop using the previous principal's credentials for new requests;
- invalidate user/tenant-scoped remote caches and cached identity/bootstrap data;
- ensure in-flight request handling does not publish data into the new principal's cache;
- preserve local accounting data unless an explicit application policy says otherwise.

This follows the session/cache separation observed in `MajikSignatureClientDatabase`, without importing its Supabase or MajikUser assumptions.

## 9. Dependency and ownership rules

- Keep the core package transport-neutral and dependency-free beyond its current runtime dependencies. Do not add Axios, Supabase, Tauri, or a provider SDK.
- Place endpoint contracts and the optional endpoint helper under `src/core/engine`; the domain modules never import them.
- A service-specific API subclass may live in the consuming application or a separately scoped integration module. It imports the engine API contracts and its own DTO definitions.
- The client owns only the lifecycle resources it was explicitly configured to own. Caller-owned persistence remains open after client disposal.
- A subclass owns its API instances and must dispose them exactly once. Base cleanup must still execute if a subclass cleanup hook fails.
- Keep secrets out of `AccountingEngineClientSnapshot`, API response metadata, adapter descriptors, health checks, and logs.
- No remote service or authentication provider is implied to be secure or authoritative merely because it is connected.

## 10. Testing requirements

### Domain client tests

- Type-level tests verify every namespace, public method, input/result contract, event name, workspace type, and concrete subclass return type.
- Workspace selection is immutable, emits the correct event, rejects missing required context, and permits explicit multi-book overrides.
- Journal draft/lifecycle methods call the expected domain functions and repository operations without duplicating validation.
- Posting tests prove commit-before-project ordering, successful results, projection failure carrying the committed result, and idempotent recovery without a second commit.
- Ledger tests cover account balances, Trial Balance, posting queries, and rebuild delegation.
- Period/reporting/actuals/reconciliation/disclosure/audit/MIS/artifact/pack services test delegation and repository version behavior.
- Listener exceptions do not interrupt operations; errors emit typed context and are rethrown.
- Lifecycle tests retain ownership, ordered initialization, reverse cleanup, rollback, and concurrent/idempotent disposal guarantees.
- Existing callers using `AccountingEngineClient.init()` and `client.store` continue to work.

### Remote extension tests

- A derived client is constructed through the base async factory and is returned with its concrete subtype and typed API properties intact.
- Base store initialization completes before subclass API initialization; failed subclass initialization triggers cleanup of partially initialized APIs and client-owned persistence.
- Multiple API instances can use separate endpoint origins, transports, and authorizers.
- Each request obtains fresh authorization headers; tokens/credentials never appear in snapshots or safe errors.
- Endpoint validation rejects malformed URLs, unsupported insecure endpoints, absolute request paths, cross-origin resolution, and base-path escape.
- HTTP failure responses become stable API errors without exposing secrets; transport/network failures preserve causes.
- Disposal releases each API client once and still closes client-owned persistence when API cleanup fails.
- Session/principal change invalidates scoped caches in a test service subclass.
- No browser, desktop, server, or HTTP-library dependency is introduced by the core package.

### Package verification

- Preserve `./client`, root named exports, and the existing persistence/provider entrypoints.
- Add API endpoint contracts to the `./client` and root curated exports only where intentional.
- Verify packed imports, declaration output, typecheck, unit suite, build, package verification, architecture checks, and whitespace checks.
- Do not alter CI workflows unless specifically needed and separately approved.

## 11. Acceptance criteria

- `AccountingEngineClient` exposes the agreed namespaced application API and retains its low-level store/lifecycle contracts.
- A derived client can be constructed by the shared async factory, add typed service API properties, and reliably initialize/dispose them through protected hooks.
- A downstream service API can bind to a specific endpoint and provide transport and live request authorization without adding a network library to Accounting Engine.
- Local accounting rules and posting truth remain independent from remote API availability.
- Posting projection failures are recoverable from the original successful journal commit.
- No service-specific authentication vendor, endpoint, DTO, or online integration is hardcoded into the universal client.
- Tests prove the lifecycle, API endpoint safety, typed subclass surface, namespaced workflows, and backward compatibility.
- Public APIs are fully JSDoc-documented and all repository strict TypeScript/no-`any` rules remain enabled.

## 12. Decisions left to implementation planning

The implementation plan must map each namespace operation to the exact current exports and repository methods, use small test-first tasks, and keep the work split into independently verifiable service groups. It must decide the concrete file layout under `src/core/engine`, the exact generic static-factory signature that preserves derived constructor options under strict TypeScript, the event-map typing strategy, and whether the endpoint helper lives in one module or a focused `engine/api` subfolder. These are implementation details, not reasons to weaken the approved architecture.

**Approval gate:** No product code, API implementation, scaffolding, or dependency change is authorized by this design document alone. Implementation planning and code changes begin only after this document is approved.

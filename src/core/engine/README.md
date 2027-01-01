# Accounting Engine Client

The engine client is the application-facing composition layer over the accounting domains and AccountingStore. It owns client lifecycle orchestration and runtime workspace selection; it does not own accounting calculations, authentication, remote service identity, or a network implementation.

## Construction and lifecycle

Use the inherited asynchronous factory. It creates the concrete subclass, initializes client-owned persistence, composes the store, initializes extensions in registration order, and then invokes the subclass hook.

~~~ts
const client = await AccountingEngineClient.create({
  persistence: {
    adapter,
    ownership: "caller",
  },
});

try {
  // Use client.journals, client.ledger, client.periods, and reporting/evidence namespaces.
} finally {
  await client.dispose();
}
~~~

AccountingEngineClient.init(options) remains available as a compatibility alias. Subclasses should accept their typed options in their constructor, call super(options), acquire asynchronous resources in onInitialize(context), and release them in onDispose(context). Do not acquire resources in a constructor: the inherited factory cannot roll back resources from a constructor that throws before returning an instance.

If subclass initialization fails, the client calls the subclass cleanup hook, disposes initialized extensions in reverse order, closes client-owned persistence, and rethrows the original error. Cleanup failures are retained in AccountingEngineClientLifecycleError.

The store property remains available as a low-level escape hatch after the factory resolves. A caller-owned adapter is not initialized or closed by the client.

## Workspace selection

client.workspace reuses the JournalValidationContext contract and exposes:

- get() — current immutable workspace or undefined.
- set(workspace) — select a detached, frozen runtime workspace.
- clear() — remove the current selection.
- require() — return the selection or throw AccountingEngineClientError with code workspace-required.

The client snapshot contains only the selected entity, ledger book, accounting basis, and period identifiers. It does not copy the full context into the lifecycle snapshot. Workspace selection is never persisted automatically and does not authenticate a user or grant permissions. Operations must continue to accept explicit contexts for multi-entity and multi-book work.

## Lifecycle subscriptions and events

subscribe(listener) observes immutable client lifecycle snapshots and remains separate from the typed event API.

on(event, listener) and off(event, listener) provide typed in-process events for workspace changes, completed/failed operations, and composed API-service lifecycle. Listeners attached after the factory resolves observe subsequent lifecycle changes; successful initial service setup is signalled by the factory resolving. Listener exceptions are isolated from engine operations. Events supplement operation promises; they do not replace their results or failures.

## First-party service namespaces

The client exposes readonly `journals`, `ledger`, `periods`, `reporting`, `actuals`, `reconciliation`, `disclosures`, `audit`, `mis`, `artifacts`, and `packs` service namespaces. They use the initialized Accounting Store and delegate accounting decisions to the existing domain functions and persistence contracts.

### Journals

- `createDraft(input, validationContext?)` validates and persists a version-one draft. When the context is omitted, the selected workspace is used.
- `get(bookId, journalId)` and `query(filter)` read immutable journal snapshots.
- `submit`, `approve`, `reject`, and `reopenRejected` load the current snapshot, apply the existing domain transition, and append with the expected version.
- `createReversal` creates a reversal draft from an existing posted journal; it does not mutate the original journal.
- `postBatch(input)` prepares the batch, atomically commits journals, then projects the committed result into the General Ledger.

A successful journal commit is authoritative even when General Ledger projection fails. In that case, `AccountingEnginePostingProjectionError` includes `journalCommitted: true` and the exact `journalCommit`. Recover with `client.ledger.projectCommittedBatch(error.journalCommit)`; do not submit a second journal posting command to repair the projection.

### Ledger

- `getPosting` and `queryPostings` expose bounded General Ledger reads.
- `getAccountBalance` delegates to the store's revision-checked account balance calculation.
- `queryTrialBalance` delegates to the store's complete-history Trial Balance calculation. Context/chart may be explicit or supplied by the active workspace.
- `rebuild(bookId)` regenerates the derived ledger projection from immutable journal history.
- `projectCommittedBatch(journalCommit)` recovers a failed post-commit projection without repeating the journal commit.

### Periods

- `createControl` and `getControl` create/read operational controls for immutable foundation periods. Missing controls remain `undefined` for legacy ungoverned periods.
- `softClose`, `close`, and `reopen` use the existing chronological, reasoned control transitions. Hard close reloads the referenced checklist from the same book/period repository before applying the close.
- `createChecklist`, `completeChecklistItem`, `waiveChecklistItem`, `submitChecklist`, `approveChecklist`, and `rejectChecklist` delegate to the existing evidence and approval workflow and append with expected-version checks.
- `createAdjustmentAuthorization`, `approveAdjustmentAuthorization`, and `rejectAdjustmentAuthorization` delegate to the existing authorization workflow. Approval uses the adjustment cutoff from the persisted period control when one exists.
- `createRecurringSchedule`, `pauseSchedule`, `resumeSchedule`, `completeSchedule`, and `listOccurrences` manage versioned schedules and deterministic bounded candidate dates. Occurrence generation never creates or posts journals.

These are orchestration facades, not a background scheduler or automatic journal generator. Applications remain responsible for obtaining templates, deciding when to materialize occurrences, submitting journals, and enforcing actor authorization.

These are domain-backed service facades, not an ERP scheduler or remote service integration. Applications remain responsible for authentication/authorization, selecting source adapters, and external storage/network operations.

All service operations emit typed `operation.completed` or `operation.error` events. The operation Promise remains authoritative. A service reference retained after client disposal rejects further operations.

### Reporting and statements

- `reporting.createMappingSet(input)` validates and freezes an explicit chart/book/basis mapping-set version. Mapping sets are caller-owned configuration; the current reporting snapshot repositories do not persist them.
- `reporting.projectStatements(input)` delegates comparative financial statement projection to the existing domain function. It requires complete, explicit period inputs and does not invent missing mappings, cash-flow movements or framework decisions.

### Accounting Actuals

- `actuals.read(query)` reads complete, reconciled, revision-pinned posted actuals for the explicit context, chart, as-of date and stage.
- `actuals.exportConsumerEnvelope(snapshot)` creates the versioned JSON-safe downstream contract with exact minor-unit and source-history information.

### Reconciliation

- `reconciliation.create(input)` uses the existing source-versioned reconciliation factory and persists the result.
- `get(id, version)` and `getLatest(id)` read exact immutable snapshots. Reconciliation records variances and exceptions; it never posts balancing journals or edits the source.

### Disclosures

- `disclosures.createAssembly(input)` assembles explicit note sections against one exact statement projection column.
- `disclosures.assessCoverage(input)` assesses only the caller-supplied exact requirement set and persists the assessment.
- Exact-version and latest snapshot getters are provided for assemblies and assessments.

Assembly workflow status and caller-maintained requirement coverage are not an independent opinion, standards interpretation or compliance certification.

### Audit and MIS

- `audit.createRegister(input)` validates and persists caller-maintained requests, schedules, working papers, findings, responses and external opinion references. It does not authenticate evidence or assess audit assurance.
- `mis.createReport(input)` combines a complete Accounting Actuals snapshot with caller-sourced external series, preserving each source and revision. It does not calculate budgets, forecasts or operational KPIs.
- Both namespaces provide exact and latest snapshot reads.

### Report artifacts

- `artifacts.createManifest(input)` records an immutable artifact manifest after an external renderer and storage provider have actually produced and stored the bytes.
- Exact and latest manifest reads are available.
- The service does not render, upload, store, authorize, enforce retention or independently read back bytes.

### Jurisdiction and packs

- `packs.createJurisdictionRegistry`, `createManifest`, `createAuthoritySourceRegistry`, and `createApplicabilityRuleSet` validate and persist exact versioned snapshots.
- `resolveJurisdictionPath`, `resolveJurisdictionRelationships`, and `select` require explicit snapshot inputs and exact versions.
- `assessApplicability`, `createConformanceSuite`, and `assessConformance` persist explicit caller-scoped results. Conformance assessment compares observations; it does not execute test fixtures.
- Exact-version reads are explicit. Latest getters are discovery conveniences and are never used implicitly to resolve a requested pack or rule version.



## Remote API extension

Applications can subclass AccountingEngineClient and compose one AccountingApiClient per remote service endpoint. Each API client has its own explicit endpoint, injected transport, optional per-request authorizer, and lifecycle.

~~~ts
class OrganizationClient extends AccountingEngineClient {
  public readonly payroll: AccountingApiClient;

  public constructor(options: OrganizationClientOptions) {
    super(options);
    this.payroll = new AccountingApiClient({
      endpoint: options.payrollEndpoint,
      transport: options.payrollTransport,
      authorizer: options.payrollAuthorizer,
    });
  }

  protected override async onInitialize(): Promise<void> {
    await this.payroll.initialize();
    // Successful client.create() resolution confirms initial service readiness.
  }

  protected override async onDispose(): Promise<void> {
    await this.payroll.dispose();
    this.emitApiServiceLifecycle("payroll", "disposed");
  }
}
~~~

The transport is injected by the application; the core package does not ship Fetch, Axios, Tauri, or another network adapter. HTTPS is required by default. Plain HTTP is allowed only for loopback endpoints when allowInsecureLoopback: true is explicitly configured. Endpoint-relative paths cannot change origin or escape the configured base path. Authorization is obtained for each request and is never stored in snapshots.

The transport must not forward authorization headers across cross-origin redirects. API response data is untrusted: service-specific clients must validate DTOs at runtime. Caching, retries, session invalidation, endpoint-specific request/response contracts, and remote service error mapping remain owned by the specialized API client.

A remote API client is not an AccountingPersistenceAdapter. It cannot replace local journal commits, General Ledger projection, or accounting-period enforcement. No remote API integration, authentication vendor, endpoint, or service-specific credential model is bundled here.

## Architecture boundaries

- Domain modules must not import the engine client.
- The engine delegates accounting behavior to existing domain functions and repositories; it must not duplicate accounting validation or calculations.
- No persistence is invented for caller-owned charts, entities, books, or workspace definitions.
- No credentials, raw adapters, mutable repositories, or live API clients are included in client snapshots.
- No UI framework, database driver, cloud SDK, or mandatory network dependency is introduced.

import { composeAccountingOverlays } from "../domains/accounting-overlays/composition.js";
import type {
  AccountingOverlayCompositionQuery,
  AccountingOverlayCompositionSnapshot,
  AccountingOverlayDefinition,
} from "../domains/accounting-overlays/types.js";
import type {
  TaxAssessmentEvent,
  TaxAssessmentResult,
} from "../domains/tax-accounting/types.js";
import type { JournalValidationContext } from "../domains/journal-accounting/types.js";
import { createAccountingStore } from "../persistence/factory.js";
import { InMemoryAdapter } from "../persistence/in-memory-adapter.js";
import type {
  AccountingPersistenceAdapter,
  AccountingStore,
} from "../persistence/types.js";
import { AccountingEngineJournalsService } from "./services/journals.js";
import { AccountingEngineLedgerService } from "./services/ledger.js";
import { AccountingEnginePeriodsService } from "./services/periods.js";
import { AccountingEngineReportingService } from "./services/reporting.js";
import { AccountingEngineActualsService } from "./services/actuals.js";
import { AccountingEngineReconciliationService } from "./services/reconciliation.js";
import { AccountingEngineDisclosuresService } from "./services/disclosures.js";
import { AccountingEngineAuditService } from "./services/audit.js";
import { AccountingEngineMISService } from "./services/mis.js";
import { AccountingEngineArtifactsService } from "./services/artifacts.js";
import { AccountingEnginePacksService } from "./services/packs.js";
import type { AccountingEngineServiceContext } from "./services/shared.js";

/** Supported client lifecycle states. */
export type AccountingEngineClientStatus =
  | "initializing"
  | "ready"
  | "disposing"
  | "disposed";

/** Reusable, immutable workspace selection based on the journal validation contract. */
export type AccountingEngineWorkspace = JournalValidationContext;

/** Safe identity projection of a selected workspace; definitions and audit data are omitted. */
export interface AccountingEngineWorkspaceIdentity {
  /** Selected legal entity identifier. */
  readonly entityId: JournalValidationContext["context"]["entity"]["id"];
  /** Selected ledger book identifier. */
  readonly ledgerBookId: JournalValidationContext["context"]["ledgerBook"]["id"];
  /** Selected accounting basis identifier. */
  readonly accountingBasisId: JournalValidationContext["context"]["accountingBasis"]["id"];
  /** Selected accounting period identifier. */
  readonly accountingPeriodId: JournalValidationContext["context"]["accountingPeriod"]["id"];
}

/** Immutable runtime lifecycle snapshot, separate from persisted accounting data. */
export interface AccountingEngineClientSnapshot {
  /** Current lifecycle state. */
  readonly status: AccountingEngineClientStatus;
  /** Monotonic client-local revision. */
  readonly revision: number;
  /** Initialized extension IDs in initialization order. */
  readonly extensionIds: readonly string[];
  /** Safe identity of the selected workspace, omitted when no workspace is selected. */
  readonly workspace?: AccountingEngineWorkspaceIdentity;
}

/** Callback for immutable lifecycle snapshots. */
export type AccountingEngineClientListener = (
  snapshot: AccountingEngineClientSnapshot,
) => void;

/** Strongly typed in-process client events. */
export interface AccountingEngineClientEventMap {
  /** Emitted when the selected accounting workspace changes or is cleared. */
  "workspace.changed": {
    readonly workspace: AccountingEngineWorkspaceIdentity | undefined;
  };
  /** Emitted after a namespaced client operation completes successfully. */
  "operation.completed": {
    readonly operation: string;
  };
  /** Emitted when a namespaced client operation fails before its promise rejects. */
  "operation.error": {
    readonly operation: string;
    readonly error: unknown;
  };
  /** Emitted by specialized clients when a composed remote API service changes lifecycle state. */
  "api-service.lifecycle": {
    readonly serviceId: string;
    readonly status: "initialized" | "disposed";
  };
}

/** Typed listener for one client event. */
export type AccountingEngineClientEventListener<
  TKey extends keyof AccountingEngineClientEventMap,
> = (event: AccountingEngineClientEventMap[TKey]) => void;

/** Public controller for runtime workspace selection. */
export interface AccountingEngineWorkspaceController {
  /** Returns the selected immutable workspace, if one has been set. */
  get(): AccountingEngineWorkspace | undefined;
  /** Selects an immutable workspace for operations that do not supply an explicit context. */
  set(workspace: AccountingEngineWorkspace): void;
  /** Clears the current workspace selection. */
  clear(): void;
  /** Returns the selected workspace or throws a typed workspace-required error. */
  require(): AccountingEngineWorkspace;
}

/** Explicit external tax evidence request. */
export interface TaxAssessmentEvidenceQuery {
  /** Entity identifier. */
  readonly entityId: string;
  /** Ledger book identifier. */
  readonly bookId: string;
  /** Inclusive period start. */
  readonly periodStartDateInclusive: string;
  /** Exclusive period end. */
  readonly periodEndDateExclusive: string;
}

/** External assessment facts and already-posted journal evidence. */
export interface TaxAssessmentEvidence {
  /** Externally calculated assessment facts. */
  readonly assessment: TaxAssessmentResult;
  /** Matching journal evidence already posted by the caller. */
  readonly event: TaxAssessmentEvent;
  /** Explicit accounting date when the evidence is recorded. */
  readonly recordedAt: string;
}

/** Caller-owned port for externally determined tax assessment evidence. */
export interface TaxAssessmentEvidenceSource {
  /** Stable source identity. */
  readonly id: string;
  /** Explicit source contract version. */
  readonly version: string;
  /** Retrieves existing externally determined assessment facts and posted evidence. */
  getEvidence(
    query: TaxAssessmentEvidenceQuery,
  ): Promise<TaxAssessmentEvidence | undefined>;
}

/** Typed context supplied to extension and subclass initialization. */
export interface AccountingEngineExtensionContext {
  /** Provider-neutral store. */
  readonly store: AccountingStore;
  /** Exact-version overlay result, or undefined when not configured. */
  readonly overlayComposition: AccountingOverlayCompositionSnapshot | undefined;
  /** Caller-owned external evidence source, or undefined when not configured. */
  readonly taxAssessmentSource: TaxAssessmentEvidenceSource | undefined;
}

/** Typed extension lifecycle. */
export interface AccountingEngineExtension {
  /** Unique extension identity. */
  readonly id: string;
  /** Explicit extension version. */
  readonly version: string;
  /** Initialize using the supplied integration context. */
  initialize(context: AccountingEngineExtensionContext): void | Promise<void>;
  /** Release resources acquired during initialization. */
  dispose?(): void | Promise<void>;
}

/** Persistence adapter with mandatory lifecycle ownership. */
export interface AccountingEngineClientPersistenceOptions {
  /** Existing provider-neutral adapter. */
  readonly adapter: AccountingPersistenceAdapter;
  /** Adapter lifecycle owner. */
  readonly ownership: "client" | "caller";
}

/** Exact-version overlay configuration for one reporting period. */
export interface AccountingEngineClientOverlayOptions {
  /** Available immutable definitions. */
  readonly definitions: readonly AccountingOverlayDefinition[];
  /** Explicit period and exact overlay references. */
  readonly query: AccountingOverlayCompositionQuery;
}

/** Options for asynchronous client initialization. */
export interface AccountingEngineClientOptions {
  /** Explicit persistence adapter ownership; omitted means isolated client-owned memory. */
  readonly persistence?: AccountingEngineClientPersistenceOptions;
  /** Optional exact-version overlay composition. */
  readonly overlays?: AccountingEngineClientOverlayOptions;
  /** Caller-owned external tax assessment evidence source. */
  readonly taxAssessmentSource?: TaxAssessmentEvidenceSource;
  /** Extensions initialized in order and disposed in reverse order. */
  readonly extensions?: readonly AccountingEngineExtension[];
}

/** Stable client configuration/lifecycle error. */
export class AccountingEngineClientError extends Error {
  /** Machine-readable failure code. */
  public readonly code:
    | "invalid-options"
    | "duplicate-extension"
    | "disposed"
    | "not-initialized"
    | "workspace-required";

  /** Create a typed client error. */
  public constructor(
    code: AccountingEngineClientError["code"],
    message: string,
  ) {
    super(message);
    this.name = "AccountingEngineClientError";
    this.code = code;
  }
}

/** Lifecycle error retaining the original failure followed by cleanup failures. */
export class AccountingEngineClientLifecycleError extends Error {
  /** Ordered failures; the first item is the original lifecycle failure. */
  public readonly failures: readonly unknown[];

  /** Create a lifecycle error. */
  public constructor(message: string, failures: readonly unknown[]) {
    super(message);
    this.name = "AccountingEngineClientLifecycleError";
    this.failures = Object.freeze([...failures]);
  }
}

/** Public lifecycle contract for the application-facing SDK client. */
export interface AccountingEngineClientContract {
  /** Provider-neutral store. Available after the asynchronous factory resolves. */
  readonly store: AccountingStore;
  /** Current immutable runtime state. */
  readonly state: AccountingEngineClientSnapshot;
  /** Runtime workspace selection controller. */
  readonly workspace: AccountingEngineWorkspaceController;
  /** Journal draft, lifecycle, reversal and atomic posting workflows. */
  readonly journals: AccountingEngineJournalsService;
  /** General Ledger and Trial Balance read-model workflows. */
  readonly ledger: AccountingEngineLedgerService;
  /** Period controls, close checklists, adjustment authorizations and recurring schedules. */
  readonly periods: AccountingEnginePeriodsService;
  /** Financial statement mapping and comparative projection workflows. */
  readonly reporting: AccountingEngineReportingService;
  /** Complete, revision-pinned posted Accounting Actuals and consumer export workflows. */
  readonly actuals: AccountingEngineActualsService;
  /** Source-versioned reconciliation run workflows. */
  readonly reconciliation: AccountingEngineReconciliationService;
  /** Structured disclosure assembly and explicit requirement coverage workflows. */
  readonly disclosures: AccountingEngineDisclosuresService;
  /** Immutable audit evidence register workflows. */
  readonly audit: AccountingEngineAuditService;
  /** Management information compositions over actuals and external series. */
  readonly mis: AccountingEngineMISService;
  /** Immutable externally rendered report artifact manifests. */
  readonly artifacts: AccountingEngineArtifactsService;
  /** Exact-version jurisdiction, framework-pack, applicability and conformance workflows. */
  readonly packs: AccountingEnginePacksService;
  /** Return the stable snapshot for this revision. */
  getSnapshot(): AccountingEngineClientSnapshot;
  /** Subscribe to immutable lifecycle snapshots. */
  subscribe(listener: AccountingEngineClientListener): () => void;
  /** Register a typed in-process event listener. */
  on<TKey extends keyof AccountingEngineClientEventMap>(
    event: TKey,
    listener: AccountingEngineClientEventListener<TKey>,
  ): this;
  /** Remove one typed event listener or all listeners for an event. */
  off<TKey extends keyof AccountingEngineClientEventMap>(
    event: TKey,
    listener?: AccountingEngineClientEventListener<TKey>,
  ): this;
  /** Remove all typed in-process event listeners. */
  offAll(): this;
  /** Dispose subclass services, extensions and client-owned persistence. */
  dispose(): Promise<void>;
}

type EventListener = (event: unknown) => void;

/**
 * Copies and freezes JSON-like accounting context data without freezing objects
 * supplied by the caller. Workspace contracts intentionally contain plain data.
 */
function cloneAndFreeze<TValue>(value: TValue): TValue {
  if (Array.isArray(value)) {
    return Object.freeze(
      value.map((item: unknown) => cloneAndFreeze(item)),
    ) as unknown as TValue;
  }
  if (value !== null && typeof value === "object") {
    const copy: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>,
    )) {
      copy[key] = cloneAndFreeze(child);
    }
    return Object.freeze(copy) as unknown as TValue;
  }
  return value;
}

/** Application-facing lifecycle and composition facade over the Accounting Store. */
export class AccountingEngineClient implements AccountingEngineClientContract {
  private storeValue: AccountingStore | undefined;
  private adapterValue: AccountingPersistenceAdapter | undefined;
  private ownsAdapter = false;
  private extensions: AccountingEngineExtension[] = [];
  private overlayCompositionValue:
    | AccountingOverlayCompositionSnapshot
    | undefined;
  private taxAssessmentSourceValue: TaxAssessmentEvidenceSource | undefined;
  private extensionContext: AccountingEngineExtensionContext | undefined;
  private subclassInitializationStarted = false;
  private workspaceValue: AccountingEngineWorkspace | undefined;
  private readonly listeners = new Set<AccountingEngineClientListener>();
  private readonly eventListeners = new Map<
    keyof AccountingEngineClientEventMap,
    Set<EventListener>
  >();
  private snapshot: AccountingEngineClientSnapshot;
  private disposal: Promise<void> | undefined;
  private activeOperations = 0;
  private readonly operationDrainResolvers = new Set<() => void>();
  private journalsServiceValue: AccountingEngineJournalsService | undefined;
  private ledgerServiceValue: AccountingEngineLedgerService | undefined;
  private periodsServiceValue: AccountingEnginePeriodsService | undefined;
  private reportingServiceValue: AccountingEngineReportingService | undefined;
  private actualsServiceValue: AccountingEngineActualsService | undefined;
  private reconciliationServiceValue:
    | AccountingEngineReconciliationService
    | undefined;
  private disclosuresServiceValue:
    | AccountingEngineDisclosuresService
    | undefined;
  private auditServiceValue: AccountingEngineAuditService | undefined;
  private misServiceValue: AccountingEngineMISService | undefined;
  private artifactsServiceValue: AccountingEngineArtifactsService | undefined;
  private packsServiceValue: AccountingEnginePacksService | undefined;

  /** Runtime workspace selection controller. */
  public readonly workspace: AccountingEngineWorkspaceController;

  /**
   * Subclass constructor. Do not acquire asynchronous resources here; acquire them
   * in onInitialize so the inherited factory can always roll them back on failure.
   */
  protected constructor(_options: AccountingEngineClientOptions = {}) {
    this.snapshot = Object.freeze({
      status: "initializing",
      revision: 0,
      extensionIds: Object.freeze([]),
    });
    this.workspace = Object.freeze({
      get: () => this.workspaceValue,
      set: (workspace: AccountingEngineWorkspace) =>
        this.setWorkspace(workspace),
      clear: () => this.clearWorkspace(),
      require: () => this.requireWorkspace(),
    });
  }

  /** Provider-neutral store composed during initialization. */
  public get store(): AccountingStore {
    if (this.storeValue === undefined) {
      throw new AccountingEngineClientError(
        "not-initialized",
        "The accounting client has not completed initialization.",
      );
    }
    return this.storeValue;
  }

  /** Exact-version overlay composition, when configured. */
  public get overlayComposition():
    | AccountingOverlayCompositionSnapshot
    | undefined {
    return this.overlayCompositionValue;
  }

  /** Caller-owned external tax evidence source, when configured. */
  public get taxAssessmentSource(): TaxAssessmentEvidenceSource | undefined {
    return this.taxAssessmentSourceValue;
  }

  /** First-party journal workflow namespace. */
  public get journals(): AccountingEngineJournalsService {
    this.assertReady();
    this.journalsServiceValue ??= new AccountingEngineJournalsService(
      this.createServiceContext(),
    );
    return this.journalsServiceValue;
  }

  /** First-party General Ledger and Trial Balance namespace. */
  public get ledger(): AccountingEngineLedgerService {
    this.assertReady();
    this.ledgerServiceValue ??= new AccountingEngineLedgerService(
      this.createServiceContext(),
    );
    return this.ledgerServiceValue;
  }

  /** First-party accounting period, close and recurrence namespace. */
  public get periods(): AccountingEnginePeriodsService {
    this.assertReady();
    this.periodsServiceValue ??= new AccountingEnginePeriodsService(
      this.createServiceContext(),
    );
    return this.periodsServiceValue;
  }

  /** First-party financial statement mapping and projection namespace. */
  public get reporting(): AccountingEngineReportingService {
    this.assertReady();
    this.reportingServiceValue ??= new AccountingEngineReportingService(
      this.createServiceContext(),
    );
    return this.reportingServiceValue;
  }

  /** Complete, revision-pinned Accounting Actuals namespace. */
  public get actuals(): AccountingEngineActualsService {
    this.assertReady();
    this.actualsServiceValue ??= new AccountingEngineActualsService(
      this.createServiceContext(),
    );
    return this.actualsServiceValue;
  }

  /** Source-versioned reconciliation namespace. */
  public get reconciliation(): AccountingEngineReconciliationService {
    this.assertReady();
    this.reconciliationServiceValue ??=
      new AccountingEngineReconciliationService(this.createServiceContext());
    return this.reconciliationServiceValue;
  }

  /** Notes and Disclosures assembly and coverage namespace. */
  public get disclosures(): AccountingEngineDisclosuresService {
    this.assertReady();
    this.disclosuresServiceValue ??= new AccountingEngineDisclosuresService(
      this.createServiceContext(),
    );
    return this.disclosuresServiceValue;
  }

  /** Immutable audit evidence register namespace. */
  public get audit(): AccountingEngineAuditService {
    this.assertReady();
    this.auditServiceValue ??= new AccountingEngineAuditService(
      this.createServiceContext(),
    );
    return this.auditServiceValue;
  }

  /** Management information composition namespace. */
  public get mis(): AccountingEngineMISService {
    this.assertReady();
    this.misServiceValue ??= new AccountingEngineMISService(
      this.createServiceContext(),
    );
    return this.misServiceValue;
  }

  /** Immutable externally rendered report artifact manifest namespace. */
  public get artifacts(): AccountingEngineArtifactsService {
    this.assertReady();
    this.artifactsServiceValue ??= new AccountingEngineArtifactsService(
      this.createServiceContext(),
    );
    return this.artifactsServiceValue;
  }

  /** Exact-version jurisdiction, accounting-pack, applicability and conformance namespace. */
  public get packs(): AccountingEnginePacksService {
    this.assertReady();
    this.packsServiceValue ??= new AccountingEnginePacksService(
      this.createServiceContext(),
    );
    return this.packsServiceValue;
  }

  /** Current immutable lifecycle snapshot. */
  public get state(): AccountingEngineClientSnapshot {
    return this.snapshot;
  }

  /**
   * Construct and initialize the concrete class on which this inherited factory is called.
   * Subclass option types are preserved by the generic options parameter.
   */
  public static async create<
    TClient extends AccountingEngineClient,
    TOptions extends AccountingEngineClientOptions =
      AccountingEngineClientOptions,
  >(
    this: Function & { readonly prototype: TClient },
    options?: TOptions,
  ): Promise<TClient> {
    const normalizedOptions = options ?? ({} as TOptions);
    return AccountingEngineClient.createConcrete<TClient, TOptions>(
      this,
      normalizedOptions,
    );
  }

  /**
   * Compatibility alias for create(). Retains the concrete derived client type.
   */
  public static async init<
    TClient extends AccountingEngineClient,
    TOptions extends AccountingEngineClientOptions =
      AccountingEngineClientOptions,
  >(
    this: Function & { readonly prototype: TClient },
    options?: TOptions,
  ): Promise<TClient> {
    const normalizedOptions = options ?? ({} as TOptions);
    return AccountingEngineClient.createConcrete<TClient, TOptions>(
      this,
      normalizedOptions,
    );
  }

  private static async createConcrete<
    TClient extends AccountingEngineClient,
    TOptions extends AccountingEngineClientOptions,
  >(
    constructor: Function & { readonly prototype: TClient },
    options: TOptions,
  ): Promise<TClient> {
    const client = Reflect.construct(constructor, [options]) as TClient;
    await client.initializeInternal(options);
    return client;
  }

  /** Return the stable snapshot for this revision. */
  public getSnapshot(): AccountingEngineClientSnapshot {
    return this.snapshot;
  }

  /** Subscribe to snapshots; listener errors cannot interrupt lifecycle operations. */
  public subscribe(listener: AccountingEngineClientListener): () => void {
    if (this.snapshot.status === "disposed") return () => undefined;
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Register a typed event listener. Listener failures are isolated from engine operations. */
  public on<TKey extends keyof AccountingEngineClientEventMap>(
    event: TKey,
    listener: AccountingEngineClientEventListener<TKey>,
  ): this {
    let listeners = this.eventListeners.get(event);
    if (listeners === undefined) {
      listeners = new Set<EventListener>();
      this.eventListeners.set(event, listeners);
    }
    let wrappers = this.listenerWrappers.get(event);
    if (wrappers === undefined) {
      wrappers = new Map<unknown, EventListener>();
      this.listenerWrappers.set(event, wrappers);
    }
    const previous = wrappers.get(listener);
    if (previous !== undefined) listeners.delete(previous);
    const wrapped: EventListener = (payload: unknown) =>
      listener(payload as AccountingEngineClientEventMap[TKey]);
    wrappers.set(listener, wrapped);
    listeners.add(wrapped);
    return this;
  }

  /** Remove listeners for one event. Passing no listener removes every listener for that event. */
  public off<TKey extends keyof AccountingEngineClientEventMap>(
    event: TKey,
    listener?: AccountingEngineClientEventListener<TKey>,
  ): this {
    if (listener === undefined) {
      this.eventListeners.delete(event);
      this.listenerWrappers.delete(event);
      return this;
    }
    const listeners = this.eventListeners.get(event);
    if (listeners !== undefined) {
      const wrappers = this.listenerWrappers.get(event);
      const wrapped = wrappers?.get(listener);
      if (wrapped !== undefined) {
        listeners.delete(wrapped);
        wrappers?.delete(listener);
      }
      if (listeners.size === 0) this.eventListeners.delete(event);
      if (wrappers?.size === 0) this.listenerWrappers.delete(event);
    }
    return this;
  }

  private readonly listenerWrappers = new Map<
    keyof AccountingEngineClientEventMap,
    Map<unknown, EventListener>
  >();

  /** Remove every typed event listener and release event subscriptions. */
  public offAll(): this {
    this.eventListeners.clear();
    this.listenerWrappers.clear();
    return this;
  }

  /** Dispose subclass services, extensions in reverse order, and client-owned persistence once. */
  public dispose(): Promise<void> {
    if (this.disposal !== undefined) return this.disposal;
    if (this.snapshot.status === "disposed") return Promise.resolve();
    this.disposal = Promise.resolve().then(async () => {
      this.publish("disposing");
      await this.waitForActiveOperations();
      const failures: unknown[] = [];
      if (this.extensionContext !== undefined) {
        try {
          await this.onDispose(this.extensionContext);
        } catch (error: unknown) {
          failures.push(error);
        }
      }
      for (const extension of [...this.extensions].reverse()) {
        try {
          await extension.dispose?.();
        } catch (error: unknown) {
          failures.push(error);
        }
      }
      if (this.ownsAdapter && this.adapterValue !== undefined) {
        try {
          await this.adapterValue.close?.();
        } catch (error: unknown) {
          failures.push(error);
        }
      }
      this.workspaceValue = undefined;
      this.publish("disposed");
      this.listeners.clear();
      this.eventListeners.clear();
      this.listenerWrappers.clear();
      if (failures.length > 0) {
        throw new AccountingEngineClientLifecycleError(
          "Client disposal was incomplete.",
          failures,
        );
      }
    });
    return this.disposal;
  }

  /** Hook for subclasses to initialize their composed services after the store and extensions are ready. */
  protected async onInitialize(
    _context: AccountingEngineExtensionContext,
  ): Promise<void> {
    // Subclasses override this to initialize injected services and API clients.
  }

  /** Hook for subclasses to release their composed services before extensions and owned persistence. */
  protected async onDispose(
    _context: AccountingEngineExtensionContext,
  ): Promise<void> {
    // Subclasses override this to dispose resources acquired by onInitialize.
  }

  /** Emit successful operation telemetry from a first-party service namespace. */
  protected emitOperationCompleted(operation: string): void {
    this.emit("operation.completed", { operation });
  }

  /** Emit a failed operation before the service method rethrows the original error. */
  protected emitOperationError(operation: string, error: unknown): void {
    this.emit("operation.error", { operation, error });
  }

  /** Emit the lifecycle of an application-composed endpoint service. */
  protected emitApiServiceLifecycle(
    serviceId: string,
    status: "initialized" | "disposed",
  ): void {
    this.emit("api-service.lifecycle", { serviceId, status });
  }

  private async initializeInternal(
    options: AccountingEngineClientOptions,
  ): Promise<void> {
    if (
      options === null ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new AccountingEngineClientError(
        "invalid-options",
        "Client options must be an object.",
      );
    }
    const persistence = options.persistence;
    if (
      persistence !== undefined &&
      (persistence === null ||
        typeof persistence !== "object" ||
        persistence.adapter === undefined ||
        (persistence.ownership !== "client" &&
          persistence.ownership !== "caller"))
    ) {
      throw new AccountingEngineClientError(
        "invalid-options",
        "A supplied adapter requires explicit client or caller ownership.",
      );
    }
    const adapter = persistence?.adapter ?? new InMemoryAdapter();
    this.ownsAdapter =
      persistence === undefined || persistence.ownership === "client";
    this.adapterValue = adapter;

    const extensions = options.extensions ?? [];
    if (
      options.extensions !== undefined &&
      !Array.isArray(options.extensions)
    ) {
      throw new AccountingEngineClientError(
        "invalid-options",
        "Extensions must be an array.",
      );
    }
    const extensionIds = new Set<string>();
    for (const extension of extensions) {
      if (
        extension === null ||
        typeof extension !== "object" ||
        typeof extension.id !== "string" ||
        extension.id.length === 0 ||
        extension.id.length > 128 ||
        typeof extension.version !== "string" ||
        extension.version.length === 0 ||
        extension.version.length > 64 ||
        typeof extension.initialize !== "function"
      ) {
        throw new AccountingEngineClientError(
          "invalid-options",
          "Each extension requires a bounded ID, version and initialize function.",
        );
      }
      if (extensionIds.has(extension.id)) {
        throw new AccountingEngineClientError(
          "duplicate-extension",
          `Duplicate extension: ${extension.id}`,
        );
      }
      extensionIds.add(extension.id);
    }
    if (options.taxAssessmentSource !== undefined) {
      const source = options.taxAssessmentSource;
      if (
        source === null ||
        typeof source !== "object" ||
        typeof source.id !== "string" ||
        source.id.length === 0 ||
        source.id.length > 256 ||
        typeof source.version !== "string" ||
        source.version.length === 0 ||
        source.version.length > 64 ||
        typeof source.getEvidence !== "function"
      ) {
        throw new AccountingEngineClientError(
          "invalid-options",
          "Tax evidence source requires a bounded identity, version and getEvidence function.",
        );
      }
    }
    if (
      options.overlays !== undefined &&
      (options.overlays === null ||
        typeof options.overlays !== "object" ||
        !Array.isArray(options.overlays.definitions) ||
        options.overlays.query === undefined)
    ) {
      throw new AccountingEngineClientError(
        "invalid-options",
        "Overlay definitions and an exact query are both required.",
      );
    }

    this.overlayCompositionValue =
      options.overlays === undefined
        ? undefined
        : composeAccountingOverlays(
            options.overlays.definitions,
            options.overlays.query,
          );
    this.taxAssessmentSourceValue = options.taxAssessmentSource;

    const initialized: AccountingEngineExtension[] = [];
    let context: AccountingEngineExtensionContext | undefined;
    try {
      if (this.ownsAdapter) await adapter.initialize?.();
      const store = createAccountingStore({ adapter });
      this.storeValue = store;
      context = Object.freeze({
        store,
        overlayComposition: this.overlayCompositionValue,
        taxAssessmentSource: this.taxAssessmentSourceValue,
      });
      this.extensionContext = context;
      for (const extension of extensions) {
        initialized.push(extension);
        this.extensions = [...initialized];
        await extension.initialize(context);
      }
      this.subclassInitializationStarted = true;
      await this.onInitialize(context);
      this.publish("ready");
    } catch (error: unknown) {
      const failures: unknown[] = [error];
      if (this.subclassInitializationStarted && context !== undefined) {
        try {
          await this.onDispose(context);
        } catch (cleanupError: unknown) {
          failures.push(cleanupError);
        }
      }
      for (const extension of initialized.reverse()) {
        try {
          await extension.dispose?.();
        } catch (cleanupError: unknown) {
          failures.push(cleanupError);
        }
      }
      if (this.ownsAdapter) {
        try {
          await adapter.close?.();
        } catch (cleanupError: unknown) {
          failures.push(cleanupError);
        }
      }
      this.extensions = [];
      this.workspaceValue = undefined;
      this.publish("disposed");
      if (failures.length > 1) {
        throw new AccountingEngineClientLifecycleError(
          "Client initialization failed and cleanup was incomplete.",
          failures,
        );
      }
      throw error;
    }
  }

  private setWorkspace(workspace: AccountingEngineWorkspace): void {
    this.assertReady();
    if (
      workspace === null ||
      typeof workspace !== "object" ||
      workspace.context === null ||
      typeof workspace.context !== "object" ||
      workspace.chart === null ||
      typeof workspace.chart !== "object" ||
      typeof workspace.context.entity?.id !== "string" ||
      workspace.context.entity.id.length === 0 ||
      typeof workspace.context.ledgerBook?.id !== "string" ||
      workspace.context.ledgerBook.id.length === 0 ||
      typeof workspace.context.accountingBasis?.id !== "string" ||
      workspace.context.accountingBasis.id.length === 0 ||
      typeof workspace.context.accountingPeriod?.id !== "string" ||
      workspace.context.accountingPeriod.id.length === 0 ||
      workspace.chart.bookId !== workspace.context.ledgerBook.id
    ) {
      throw new AccountingEngineClientError(
        "invalid-options",
        "A workspace requires an accounting context and chart definition.",
      );
    }
    this.workspaceValue = cloneAndFreeze(workspace);
    this.publish("ready");
    this.emit("workspace.changed", { workspace: this.workspaceIdentity() });
  }

  private clearWorkspace(): void {
    this.assertReady();
    if (this.workspaceValue === undefined) return;
    this.workspaceValue = undefined;
    this.publish("ready");
    this.emit("workspace.changed", { workspace: undefined });
  }

  private requireWorkspace(): AccountingEngineWorkspace {
    this.assertReady();
    if (this.workspaceValue === undefined) {
      throw new AccountingEngineClientError(
        "workspace-required",
        "Select an accounting workspace or provide an explicit operation context.",
      );
    }
    return this.workspaceValue;
  }

  private createServiceContext(): AccountingEngineServiceContext {
    return Object.freeze({
      store: this.store,
      beginOperation: () => this.beginOperation(),
      requireWorkspace: () => this.requireWorkspace(),
      operationCompleted: (operation: string) =>
        this.emitOperationCompleted(operation),
      operationFailed: (operation: string, error: unknown) =>
        this.emitOperationError(operation, error),
    });
  }

  private beginOperation(): () => void {
    this.assertReady();
    this.activeOperations += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeOperations -= 1;
      if (this.activeOperations === 0) {
        for (const resolve of this.operationDrainResolvers) resolve();
        this.operationDrainResolvers.clear();
      }
    };
  }

  private waitForActiveOperations(): Promise<void> {
    if (this.activeOperations === 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.operationDrainResolvers.add(resolve);
    });
  }

  private assertReady(): void {
    if (
      this.snapshot.status === "disposed" ||
      this.snapshot.status === "disposing"
    ) {
      throw new AccountingEngineClientError(
        "disposed",
        "The accounting client has been disposed.",
      );
    }
    if (this.snapshot.status !== "ready") {
      throw new AccountingEngineClientError(
        "not-initialized",
        "The accounting client has not completed initialization.",
      );
    }
  }

  private workspaceIdentity(): AccountingEngineWorkspaceIdentity | undefined {
    const workspace = this.workspaceValue;
    if (workspace === undefined) return undefined;
    return Object.freeze({
      entityId: workspace.context.entity.id,
      ledgerBookId: workspace.context.ledgerBook.id,
      accountingBasisId: workspace.context.accountingBasis.id,
      accountingPeriodId: workspace.context.accountingPeriod.id,
    });
  }

  private emit<TKey extends keyof AccountingEngineClientEventMap>(
    event: TKey,
    payload: AccountingEngineClientEventMap[TKey],
  ): void {
    for (const listener of this.eventListeners.get(event) ?? []) {
      try {
        listener(payload);
      } catch {
        // Consumer event listeners are isolated from accounting operations.
      }
    }
  }

  private publish(status: AccountingEngineClientStatus): void {
    const workspace = this.workspaceIdentity();
    this.snapshot = Object.freeze({
      status,
      revision: this.snapshot.revision + 1,
      extensionIds: Object.freeze(
        this.extensions.map((extension) => extension.id),
      ),
      ...(workspace === undefined ? {} : { workspace }),
    });
    for (const listener of this.listeners) {
      try {
        listener(this.snapshot);
      } catch {
        // Lifecycle listener failures are isolated.
      }
    }
  }
}

import { composeAccountingOverlays } from "../domains/accounting-overlays/composition.js";
import type { AccountingOverlayCompositionQuery, AccountingOverlayCompositionSnapshot, AccountingOverlayDefinition } from "../domains/accounting-overlays/types.js";
import type { TaxAssessmentEvent, TaxAssessmentResult } from "../domains/tax-accounting/types.js";
import { createAccountingStore } from "../persistence/factory.js";
import { InMemoryAdapter } from "../persistence/in-memory-adapter.js";
import type { AccountingPersistenceAdapter, AccountingStore } from "../persistence/types.js";

/** Supported client lifecycle states. */
export type AccountingEngineClientStatus = "ready" | "disposing" | "disposed";
/** Immutable runtime lifecycle snapshot, separate from persisted accounting data. */
export interface AccountingEngineClientSnapshot {
  /** Current lifecycle state. */
  readonly status: AccountingEngineClientStatus;
  /** Monotonic client-local revision. */
  readonly revision: number;
  /** Initialized extension IDs in initialization order. */
  readonly extensionIds: readonly string[];
}
/** Callback for immutable lifecycle snapshots. */
export type AccountingEngineClientListener = (snapshot: AccountingEngineClientSnapshot) => void;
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
  getEvidence(query: TaxAssessmentEvidenceQuery): Promise<TaxAssessmentEvidence | undefined>;
}
/** Typed context supplied to extension initialization. */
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
  public readonly code: "invalid-options" | "duplicate-extension" | "disposed";
  /** Create a typed client error. */
  public constructor(code: "invalid-options" | "duplicate-extension" | "disposed", message: string) {
    super(message);
    this.name = "AccountingEngineClientError";
    this.code = code;
  }
}
/** Lifecycle error retaining each initialization or cleanup failure. */
export class AccountingEngineClientLifecycleError extends Error {
  /** Ordered failures. */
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
  /** Provider-neutral accounting store. */
  readonly store: AccountingStore;
  /** Current immutable runtime state. */
  readonly state: AccountingEngineClientSnapshot;
  /** Return the stable current snapshot. */
  getSnapshot(): AccountingEngineClientSnapshot;
  /** Subscribe to snapshots. */
  subscribe(listener: AccountingEngineClientListener): () => void;
  /** Dispose initialized extensions and client-owned persistence. */
  dispose(): Promise<void>;
}

/** Application-facing lifecycle and composition facade over the Accounting Store. */
export class AccountingEngineClient implements AccountingEngineClientContract {
  /** Provider-neutral store composed during initialization. */
  public readonly store: AccountingStore;
  /** Exact-version overlay composition, when configured. */
  public readonly overlayComposition: AccountingOverlayCompositionSnapshot | undefined;
  /** Caller-owned external tax evidence source, when configured. */
  public readonly taxAssessmentSource: TaxAssessmentEvidenceSource | undefined;
  private readonly adapter: AccountingPersistenceAdapter;
  private readonly ownsAdapter: boolean;
  private readonly extensions: readonly AccountingEngineExtension[];
  private readonly listeners = new Set<AccountingEngineClientListener>();
  private snapshot: AccountingEngineClientSnapshot;
  private disposal: Promise<void> | undefined;

  private constructor(input: {
    readonly store: AccountingStore;
    readonly adapter: AccountingPersistenceAdapter;
    readonly ownsAdapter: boolean;
    readonly extensions: readonly AccountingEngineExtension[];
    readonly overlayComposition: AccountingOverlayCompositionSnapshot | undefined;
    readonly taxAssessmentSource: TaxAssessmentEvidenceSource | undefined;
  }) {
    this.store = input.store;
    this.adapter = input.adapter;
    this.ownsAdapter = input.ownsAdapter;
    this.extensions = Object.freeze([...input.extensions]);
    this.overlayComposition = input.overlayComposition;
    this.taxAssessmentSource = input.taxAssessmentSource;
    this.snapshot = Object.freeze({
      status: "ready",
      revision: 0,
      extensionIds: Object.freeze(this.extensions.map(extension => extension.id)),
    });
  }

  /** Current immutable lifecycle snapshot. */
  public get state(): AccountingEngineClientSnapshot {
    return this.snapshot;
  }

  /**
   * Initialize the store, optional exact-version overlays and typed extensions.
   * Supplied adapters require explicit ownership. Caller-owned adapters are neither
   * initialized nor closed by the client. Partial initialization is rolled back.
   */
  public static async init(options: AccountingEngineClientOptions = {}): Promise<AccountingEngineClient> {
    const persistence = options.persistence;
    if (persistence !== undefined &&
        (persistence.adapter === undefined ||
         (persistence.ownership !== "client" && persistence.ownership !== "caller"))) {
      throw new AccountingEngineClientError("invalid-options", "A supplied adapter requires explicit client or caller ownership.");
    }
    const adapter = persistence?.adapter ?? new InMemoryAdapter();
    const ownsAdapter = persistence === undefined || persistence.ownership === "client";
    const extensions = options.extensions ?? [];
    if (!Array.isArray(extensions)) throw new AccountingEngineClientError("invalid-options", "Extensions must be an array.");
    const extensionIds = new Set<string>();
    for (const extension of extensions) {
      if (extension === null || typeof extension !== "object" ||
          typeof extension.id !== "string" || extension.id.length === 0 || extension.id.length > 128 ||
          typeof extension.version !== "string" || extension.version.length === 0 || extension.version.length > 64 ||
          typeof extension.initialize !== "function") {
        throw new AccountingEngineClientError("invalid-options", "Each extension requires a bounded ID, version and initialize function.");
      }
      if (extensionIds.has(extension.id)) throw new AccountingEngineClientError("duplicate-extension", `Duplicate extension: ${extension.id}`);
      extensionIds.add(extension.id);
    }
    if (options.taxAssessmentSource !== undefined) {
      const source = options.taxAssessmentSource;
      if (source === null || typeof source !== "object" ||
          typeof source.id !== "string" || source.id.length === 0 || source.id.length > 256 ||
          typeof source.version !== "string" || source.version.length === 0 || source.version.length > 64 ||
          typeof source.getEvidence !== "function") {
        throw new AccountingEngineClientError("invalid-options", "Tax evidence source requires a bounded identity, version and getEvidence function.");
      }
    }
    let overlayComposition: AccountingOverlayCompositionSnapshot | undefined;
    if (options.overlays !== undefined) {
      if (!Array.isArray(options.overlays.definitions) || options.overlays.query === undefined) {
        throw new AccountingEngineClientError("invalid-options", "Overlay definitions and an exact query are both required.");
      }
      overlayComposition = composeAccountingOverlays(options.overlays.definitions, options.overlays.query);
    }

    const initialized: AccountingEngineExtension[] = [];
    try {
      if (ownsAdapter) await adapter.initialize?.();
      const store = createAccountingStore({ adapter });
      const context: AccountingEngineExtensionContext = Object.freeze({
        store,
        overlayComposition,
        taxAssessmentSource: options.taxAssessmentSource,
      });
      for (const extension of extensions) {
        initialized.push(extension);
        await extension.initialize(context);
      }
      return new AccountingEngineClient({
        store, adapter, ownsAdapter, extensions: initialized, overlayComposition,
        taxAssessmentSource: options.taxAssessmentSource,
      });
    } catch (error: unknown) {
      const failures: unknown[] = [error];
      for (const extension of initialized.reverse()) {
        try { await extension.dispose?.(); } catch (cleanupError: unknown) { failures.push(cleanupError); }
      }
      if (ownsAdapter) {
        try { await adapter.close?.(); } catch (cleanupError: unknown) { failures.push(cleanupError); }
      }
      if (failures.length > 1) throw new AccountingEngineClientLifecycleError("Client initialization failed and cleanup was incomplete.", failures);
      throw error;
    }
  }

  /** Return the stable snapshot for this revision. */
  public getSnapshot(): AccountingEngineClientSnapshot {
    return this.snapshot;
  }

  /** Subscribe to snapshots; listener errors cannot interrupt lifecycle operations. */
  public subscribe(listener: AccountingEngineClientListener): () => void {
    if (this.snapshot.status === "disposed") return () => undefined;
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Dispose extensions in reverse order and close only client-owned persistence once. */
  public dispose(): Promise<void> {
    if (this.disposal !== undefined) return this.disposal;
    if (this.snapshot.status === "disposed") return Promise.resolve();
    // Schedule lifecycle work after storing the shared promise so listeners may safely re-enter.
    this.disposal = Promise.resolve().then(async () => {
      this.publish("disposing");
      const failures: unknown[] = [];
      for (const extension of [...this.extensions].reverse()) {
        try { await extension.dispose?.(); } catch (error: unknown) { failures.push(error); }
      }
      if (this.ownsAdapter) {
        try { await this.adapter.close?.(); } catch (error: unknown) { failures.push(error); }
      }
      this.publish("disposed");
      this.listeners.clear();
      if (failures.length > 0) throw new AccountingEngineClientLifecycleError("Client disposal was incomplete.", failures);
    });
    return this.disposal;
  }

  private publish(status: "ready" | "disposing" | "disposed"): void {
    this.snapshot = Object.freeze({
      status,
      revision: this.snapshot.revision + 1,
      extensionIds: Object.freeze(this.extensions.map(extension => extension.id)),
    });
    for (const listener of this.listeners) {
      try { listener(this.snapshot); } catch { /* Listener failures are isolated. */ }
    }
  }
}

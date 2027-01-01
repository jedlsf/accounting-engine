import {
  AccountingPersistenceCapabilityError,
  AccountingPersistenceValidationError,
} from "./errors.js";
import type {
  AccountingPersistenceAdapter,
  AccountingPeriodRepository,
  GeneralLedgerRepository,
  JournalRepository,
  PersistenceAdapterCapabilities,
  PersistenceAdapterDescriptor,
  PersistenceAdapterHealth,
  PersistenceAdapterLifecycle,
  PersistenceBackup,
  PersistenceMigrationResult,
  ReportingPersistenceAdapter,
} from "./types.js";
import type { JurisdictionPackPersistenceAdapter } from "../domains/jurisdiction-and-packs/wave-f-types.js";
import {
  createBaseJurisdictionPackPersistenceAdapter,
  createBaseReportingPersistenceAdapter,
} from "./snapshot-repository.js";
import type { PersistenceSnapshotStorageDriver } from "./snapshot-repository.js";

/** Configuration and provider hooks shared by every provider-specific adapter. */
export interface BaseAdapterOptions<TConfiguration extends object = Record<string, unknown>> {
  /** Safe identity for this adapter instance or deployment. */
  readonly descriptor?: Partial<PersistenceAdapterDescriptor>;
  /** Provider-specific configuration; credentials and live clients should be held privately by the subclass. */
  readonly configuration?: TConfiguration;
  /** Provider-declared capabilities. These are claims, not conformance evidence. */
  readonly capabilities?: Partial<PersistenceAdapterCapabilities>;
  /** Provider-owned lifecycle, migration, backup, and recovery operations. */
  readonly lifecycle?: PersistenceAdapterLifecycle;
  /** Optional atomic storage driver used to construct shared Wave E and Wave F snapshot repositories. */
  readonly snapshotStorageDriver?: PersistenceSnapshotStorageDriver;
  /** Provider-owned reporting repositories override the shared snapshot implementation. */
  readonly reporting?: ReportingPersistenceAdapter;
  /** Provider-owned jurisdiction and pack repositories override the shared snapshot implementation. */
  readonly jurisdictionPacks?: JurisdictionPackPersistenceAdapter;
}

/**
 * Reusable base for provider-specific Accounting Engine adapters.
 *
 * Subclasses supply the accounting-specific journal, General Ledger, and period
 * repositories. The base standardizes provider identity/configuration, declared
 * capabilities, lifecycle hooks, and optional Wave E/F snapshot repositories.
 * It does not replace accounting-specific transaction semantics with generic CRUD.
 */
export abstract class BaseAdapter<TConfiguration extends object = Record<string, unknown>>
implements AccountingPersistenceAdapter {
  public abstract readonly journals: JournalRepository;
  public abstract readonly generalLedger: GeneralLedgerRepository;
  public abstract readonly periods: AccountingPeriodRepository;

  /** Safe provider identity; credentials and connection objects are not included. */
  public readonly descriptor: PersistenceAdapterDescriptor;
  /** Declared provider capabilities; conformance evidence is separate. */
  public readonly capabilities: PersistenceAdapterCapabilities;
  /** Optional provider-owned or base-created Wave E repositories. */
  public readonly reporting?: ReportingPersistenceAdapter;
  /** Optional provider-owned or base-created Wave F repositories. */
  public readonly jurisdictionPacks?: JurisdictionPackPersistenceAdapter;
  /** Provider configuration for subclasses; never emitted through descriptor or health output. */
  protected readonly configuration: Readonly<TConfiguration>;

  private readonly lifecycle: PersistenceAdapterLifecycle;
  private initialization: Promise<void> | undefined;
  private state: "new" | "initializing" | "ready" | "closed" = "new";

  protected constructor(options: BaseAdapterOptions<TConfiguration> = {}) {
    const descriptor = options.descriptor ?? {};
    const normalized: PersistenceAdapterDescriptor = {
      id: descriptor.id ?? "custom",
      provider: descriptor.provider ?? "custom",
      version: descriptor.version ?? "1",
      namespace: descriptor.namespace ?? "default",
    };
    validateDescriptor(normalized);
    this.descriptor = Object.freeze(normalized);
    this.configuration = Object.freeze({ ...(options.configuration ?? {}) }) as Readonly<TConfiguration>;
    this.capabilities = Object.freeze({
      durable: false,
      atomicTransactions: false,
      crossProcessConcurrency: false,
      schemaMigrations: false,
      backupRestore: false,
      ...options.capabilities,
    });
    this.lifecycle = options.lifecycle ?? {};

    const driver = options.snapshotStorageDriver;
    if (options.reporting !== undefined) this.reporting = options.reporting;
    else if (driver !== undefined) this.reporting = createBaseReportingPersistenceAdapter(driver);

    if (options.jurisdictionPacks !== undefined) this.jurisdictionPacks = options.jurisdictionPacks;
    else if (driver !== undefined) this.jurisdictionPacks = createBaseJurisdictionPackPersistenceAdapter(driver);

    if (this.capabilities.schemaMigrations && this.lifecycle.migrate === undefined) {
      throw new TypeError("schemaMigrations requires a lifecycle.migrate implementation.");
    }
    if (this.capabilities.backupRestore &&
        (this.lifecycle.createBackup === undefined || this.lifecycle.restoreBackup === undefined)) {
      throw new TypeError("backupRestore requires lifecycle.createBackup and lifecycle.restoreBackup implementations.");
    }
  }

  /** Initializes provider resources once; concurrent callers share the same initialization. */
  public initialize(): Promise<void> {
    if (this.state === "closed") return Promise.reject(new Error("A closed persistence adapter cannot be initialized again."));
    if (this.state === "ready") return Promise.resolve();
    if (this.initialization !== undefined) return this.initialization;

    this.state = "initializing";
    const pending = this.lifecycle.initialize?.() ?? Promise.resolve();
    this.initialization = pending.then(() => {
      this.state = "ready";
    }).catch((error: unknown) => {
      this.state = "new";
      this.initialization = undefined;
      throw error;
    });
    return this.initialization;
  }

  /** Closes provider resources. Repeated calls are safe. */
  public async close(): Promise<void> {
    if (this.state === "closed") return;
    if (this.initialization !== undefined) await this.initialization.catch(() => undefined);
    await this.lifecycle.close?.();
    this.state = "closed";
  }

  /** Returns provider health without exposing connection strings, credentials, or raw client objects. */
  public async healthCheck(): Promise<PersistenceAdapterHealth> {
    if (this.state === "closed") {
      return {
        status: "unavailable",
        checkedAt: new Date().toISOString(),
        message: "The adapter has been closed.",
        metadata: { adapterId: this.descriptor.id, provider: this.descriptor.provider },
      };
    }
    if (this.lifecycle.healthCheck !== undefined) return this.lifecycle.healthCheck();
    return {
      status: "unknown",
      checkedAt: new Date().toISOString(),
      message: "This adapter does not expose a provider health check.",
      metadata: { adapterId: this.descriptor.id, provider: this.descriptor.provider },
    };
  }

  /** Runs provider-specific, versioned schema migrations when the adapter advertises support. */
  public async migrate(): Promise<PersistenceMigrationResult> {
    if (!this.capabilities.schemaMigrations || this.lifecycle.migrate === undefined) {
      throw new AccountingPersistenceCapabilityError("migrate", this.descriptor.provider);
    }
    return this.lifecycle.migrate();
  }

  /** Creates a provider backup. The provider is responsible for a consistent snapshot and checksum. */
  public async createBackup(): Promise<PersistenceBackup> {
    if (!this.capabilities.backupRestore || this.lifecycle.createBackup === undefined) {
      throw new AccountingPersistenceCapabilityError("createBackup", this.descriptor.provider);
    }
    return this.lifecycle.createBackup();
  }

  /** Restores a validated backup through the provider's recovery implementation. */
  public async restoreBackup(backup: PersistenceBackup): Promise<void> {
    if (!this.capabilities.backupRestore || this.lifecycle.restoreBackup === undefined) {
      throw new AccountingPersistenceCapabilityError("restoreBackup", this.descriptor.provider);
    }
    if (backup === null || typeof backup !== "object" ||
        backup.format !== "majikah-accounting-backup" || backup.formatVersion !== 1 ||
        typeof backup.sourceProvider !== "string" || backup.sourceProvider.length === 0 ||
        typeof backup.sourceAdapterId !== "string" || backup.sourceAdapterId.length === 0 ||
        typeof backup.namespace !== "string" || backup.namespace.length === 0 ||
        !Number.isSafeInteger(backup.schemaVersion) || backup.schemaVersion < 0 ||
        typeof backup.createdAt !== "string" || Number.isNaN(Date.parse(backup.createdAt)) ||
        !/^[a-f0-9]{64}$/i.test(backup.sha256)) {
      throw new AccountingPersistenceValidationError([{
        code: "invalid-value",
        path: "backup",
        message: "Backup metadata, schema version, creation timestamp, format, and SHA-256 checksum must be valid.",
      }]);
    }
    return this.lifecycle.restoreBackup(backup);
  }
}

function validateDescriptor(descriptor: PersistenceAdapterDescriptor): void {
  const values = [
    ["id", descriptor.id],
    ["provider", descriptor.provider],
    ["version", descriptor.version],
    ["namespace", descriptor.namespace],
  ] as const;
  const issues = values.flatMap(([path, value]) =>
    typeof value !== "string" || value.trim().length === 0 || value.length > 128
      ? [{ code: "invalid-value" as const, path: `descriptor.${path}`, message: "Adapter descriptor values must be non-empty strings of at most 128 characters." }]
      : []);
  if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
}

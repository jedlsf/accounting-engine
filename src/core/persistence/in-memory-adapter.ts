import { BaseAdapter } from "./base-adapter.js";
import { createInMemoryAccountingPersistenceAdapter } from "./in-memory.js";
import { createInMemoryJurisdictionPackPersistenceAdapter } from "./jurisdiction-pack-snapshots.js";
import type {
  AccountingPeriodRepository,
  GeneralLedgerRepository,
  JournalRepository,
} from "./types.js";

/** Options for the built-in in-memory provider adapter. */
export interface InMemoryAdapterOptions {
  /** Stable adapter instance identity. */
  readonly id?: string;
  /** Namespace label for diagnostics and adapter composition. */
  readonly namespace?: string;
}

/** Reference adapter for tests, prototypes, and short-lived processes; not durable storage. */
export class InMemoryAdapter extends BaseAdapter {
  public readonly journals: JournalRepository;
  public readonly generalLedger: GeneralLedgerRepository;
  public readonly periods: AccountingPeriodRepository;

  /** Creates a fresh isolated in-memory repository set. */
  public constructor(options: InMemoryAdapterOptions = {}) {
    const repositories = createInMemoryAccountingPersistenceAdapter();
    const jurisdictionPacks = createInMemoryJurisdictionPackPersistenceAdapter();
    super({
      descriptor: {
        id: options.id ?? "in-memory",
        provider: "memory",
        version: "1",
        namespace: options.namespace ?? "default",
      },
      capabilities: {
        durable: false,
        atomicTransactions: true,
        crossProcessConcurrency: false,
        schemaMigrations: false,
        backupRestore: false,
      },
      ...(repositories.reporting === undefined ? {} : { reporting: repositories.reporting }),
      jurisdictionPacks,
    });
    this.journals = repositories.journals;
    this.generalLedger = repositories.generalLedger;
    this.periods = repositories.periods;
  }
}

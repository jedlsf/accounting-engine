import type {
  AccountingPeriodRepository,
  AccountingPersistenceAdapter,
  GeneralLedgerRepository,
  JournalRepository,
  ReportingPersistenceAdapter,
} from "./types.js";
import type { JurisdictionPackPersistenceAdapter } from "../jurisdiction-and-packs/wave-f-types.js";

/**
 * Extend this base class when implementing a provider-specific adapter.
 *
 * Subclasses supply the repositories for their backend. This class provides no
 * transaction, durability, tenant-isolation, or recovery guarantees; each
 * provider package must demonstrate those behaviors independently.
 */
export abstract class AbstractAccountingPersistenceAdapter implements AccountingPersistenceAdapter {
  /** Journal-history repository for the selected provider. */
  public abstract readonly journals: JournalRepository;
  /** General Ledger projection repository for the selected provider. */
  public abstract readonly generalLedger: GeneralLedgerRepository;
  /** Accounting-period workflow repository for the selected provider. */
  public abstract readonly periods: AccountingPeriodRepository;
  /** Optional Wave E repositories; omitted providers receive an in-memory store-level fallback. */
  public readonly reporting?: ReportingPersistenceAdapter;
  /** Optional Wave F repositories; omitted providers receive an isolated in-memory store-level fallback. */
  public readonly jurisdictionPacks?: JurisdictionPackPersistenceAdapter;
}

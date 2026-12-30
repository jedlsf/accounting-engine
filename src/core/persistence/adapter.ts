import type {
  AccountingPeriodRepository,
  AccountingPersistenceAdapter,
  GeneralLedgerRepository,
  JournalRepository,
} from "./types.js";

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
}

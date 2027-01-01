import type {
  AccountingBasisDefinition,
  AccountingBasisId,
  AccountingContext,
  AccountingDimensionDefinition,
  AccountingDimensionId,
  AccountingEntityId,
  AccountingPeriodId,
  AccountingPeriodReference,
  FiscalCalendarDefinition,
  FiscalCalendarId,
  LegalEntityReference,
  LedgerBookDefinition,
  LedgerBookId,
} from "./types.js";

/**
 * Read-only port for resolving authoritative accounting-foundation references.
 *
 * Implementations may use a database, remote service, in-memory catalog, or
 * application-owned aggregate. The core package defines no persistence strategy.
 */
export interface AccountingFoundationsReader {
  /** Resolves a legal entity by its stable identifier. */
  findLegalEntity(id: AccountingEntityId): Promise<LegalEntityReference | undefined>;
  /** Resolves a versioned accounting basis by its identifier. */
  findAccountingBasis(id: AccountingBasisId): Promise<AccountingBasisDefinition | undefined>;
  /** Resolves a ledger book by its stable identifier. */
  findLedgerBook(id: LedgerBookId): Promise<LedgerBookDefinition | undefined>;
  /** Resolves a fiscal calendar version by its identifier. */
  findFiscalCalendar(id: FiscalCalendarId): Promise<FiscalCalendarDefinition | undefined>;
  /** Resolves an accounting period by its stable identifier. */
  findAccountingPeriod(id: AccountingPeriodId): Promise<AccountingPeriodReference | undefined>;
  /** Resolves a dimension definition by its identifier. */
  findAccountingDimension(id: AccountingDimensionId): Promise<AccountingDimensionDefinition | undefined>;
  /** Returns a resolved context snapshot, if the adapter maintains snapshots. */
  findAccountingContext?(id: AccountingContext["id"]): Promise<AccountingContext | undefined>;
}

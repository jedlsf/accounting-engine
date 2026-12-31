import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type {
  AccountingBasisId,
  AccountingEntityId,
  AccountingPeriodReference,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Direction of an entity's intercompany open balance. */
export type IntercompanyBalanceKind = "receivable" | "payable";

/** Original posted side of the balance's intercompany control-account effect. */
export type IntercompanyBalanceSide = "debit" | "credit";

/** Source-linked posted partial settlement applied to an intercompany balance. */
export interface IntercompanySettlement {
  /** Stable accounting-side settlement identifier. */
  readonly id: string;
  /** Caller-owned key used to make retries idempotent within one balance. */
  readonly idempotencyKey: string;
  /** External settlement or remittance reference. */
  readonly settlementReference: string;
  /** Settlement accounting date, on or after the original transaction date and on or before the balance as-of date; historical settlements may predate the selected balance period. */
  readonly settlementDate: AccountingDate;
  /** Positive settlement magnitude in the balance currency. */
  readonly amount: MajikMoney;
  /** Posted control-account journal effect that reduces the original balance. */
  readonly journalLink: SubledgerJournalLink;
  /** Source-system settlement event evidence. */
  readonly provenance: SubledgerProvenance;
}

/** Counterparty statement about the balance at the exact captured as-of date. */
export interface IntercompanyBalanceConfirmation {
  /** Stable confirmation identifier. */
  readonly id: string;
  /** The counterparty entity that supplied the confirmation. */
  readonly confirmedByEntityId: AccountingEntityId;
  /** Counterparty-reported outstanding amount; differences are preserved as exceptions. */
  readonly confirmedAmount: MajikMoney;
  /** Must equal the balance snapshot's accounting date. */
  readonly asOfDate: AccountingDate;
  /** Whether the counterparty confirms or disputes the reported balance. */
  readonly status: "confirmed" | "disputed";
  /** Source evidence for the confirmation. */
  readonly provenance: SubledgerProvenance;
}

/** Source-side intercompany balance with explicit accounting and period scope. */
export interface IntercompanyBalanceSnapshot {
  /** Stable accounting-side balance identifier. */
  readonly id: string;
  /** Shared external transaction/document reference used to match reciprocal sides. */
  readonly transactionReference: string;
  /** Legal entity owning this balance. */
  readonly entityId: AccountingEntityId;
  /** Reciprocal legal entity expected to carry the opposite balance. */
  readonly counterpartyEntityId: AccountingEntityId;
  /** Ledger book containing the balance. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Immutable period definition containing the balance as-of date; the original posting and settlements may come from earlier periods. */
  readonly accountingPeriod: AccountingPeriodReference;
  /** Intercompany control account assigned in this entity's chart. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Receivable or payable perspective of the owning entity. */
  readonly kind: IntercompanyBalanceKind;
  /** Original debit/credit side retained to validate settlement direction. */
  readonly balanceSide: IntercompanyBalanceSide;
  /** Functional currency of this balance's book. */
  readonly currencyCode: string;
  /** Original transaction accounting date represented by the opening journal link. */
  readonly accountingDate: AccountingDate;
  /** Period-end or reconciliation date through which retained settlements are included. */
  readonly asOfDate: AccountingDate;
  /** Original positive posted amount before subsequent settlements. */
  readonly originalAmount: MajikMoney;
  /** Recomputed original amount less the retained settlement events. */
  readonly outstandingAmount: MajikMoney;
  /** Exact posted journal evidence for the original balance. */
  readonly journalLink: SubledgerJournalLink;
  /** Source record evidence for the original balance. */
  readonly sourceReference: SubledgerProvenance;
  /** Approved effective-dated policy bound to this exact entity/book/basis. */
  readonly policy: AccountingPolicyReference;
  /** Append-only settlement history. */
  readonly settlements: readonly IntercompanySettlement[];
  /** Append-only counterparty confirmation history. */
  readonly confirmations: readonly IntercompanyBalanceConfirmation[];
  /** Monotonically increasing immutable snapshot version. */
  readonly version: number;
}

/** Input to create a balance; derived amounts, histories and version are assigned by the factory. */
export type IntercompanyBalanceInput = Omit<
  IntercompanyBalanceSnapshot,
  "outstandingAmount" | "settlements" | "confirmations" | "version"
>;

/** Caller-supplied partial settlement event. */
export type IntercompanySettlementInput = IntercompanySettlement;

/** Caller-supplied counterparty confirmation event. */
export type IntercompanyConfirmationInput = IntercompanyBalanceConfirmation;

/** Immutable result from an idempotent balance settlement command. */
export interface IntercompanySettlementResult {
  readonly balance: IntercompanyBalanceSnapshot;
  readonly outcome: "settled" | "replayed";
}

/** Immutable result from an idempotent counterparty confirmation command. */
export interface IntercompanyConfirmationResult {
  readonly balance: IntercompanyBalanceSnapshot;
  readonly outcome: "recorded" | "replayed";
}

/** Reconciliation diagnostics retained rather than silently netted or discarded. */
export interface IntercompanyReconciliationException {
  readonly code:
    | "context-mismatch"
    | "currency-mismatch"
    | "period-mismatch"
    | "out-of-balance"
    | "confirmation-pending"
    | "confirmation-disputed"
    | "confirmation-mismatch";
  readonly message: string;
}

/** Result from comparing reciprocal balance snapshots. */
export interface IntercompanyBalanceMatch {
  readonly status: "matched" | "out-of-balance" | "context-mismatch" | "currency-mismatch" | "period-mismatch";
  /** Right-side outstanding minor units less left-side outstanding minor units. */
  readonly varianceMinorUnits?: string;
  readonly confirmationStatus: "pending" | "confirmed" | "disputed" | "mismatch";
  readonly exceptions: readonly IntercompanyReconciliationException[];
  readonly left: IntercompanyBalanceSnapshot;
  readonly right: IntercompanyBalanceSnapshot;
}

/** One entity/book/basis/period bucket for idempotent intercompany source ingestion. */
export interface IntercompanyLedgerSnapshot {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  /** Functional currency configured for the ledger book. */
  readonly functionalCurrencyCode: string;
  /** Exact date for which every balance in this immutable ledger snapshot is stated. */
  readonly asOfDate: AccountingDate;
  readonly accountingPeriod: AccountingPeriodReference;
  readonly balances: readonly IntercompanyBalanceSnapshot[];
  readonly version: number;
}

/** Input to create an empty intercompany ingestion snapshot. */
export type IntercompanyLedgerSnapshotInput = Omit<IntercompanyLedgerSnapshot, "balances" | "version">;

/** Result from importing a source balance into an immutable ledger snapshot. */
export interface IntercompanyBalanceIngestionResult {
  readonly ledger: IntercompanyLedgerSnapshot;
  readonly outcome: "imported" | "updated" | "replayed";
}

/** Resource limits for caller-supplied intercompany histories. */
export const INTERCOMPANY_ACCOUNTING_LIMITS = Object.freeze({
  maxIdentifierLength: 256,
  maxBalances: 100_000,
  maxSettlementsPerBalance: 10_000,
  maxConfirmationsPerBalance: 1_000,
  maxBalancesPerLedger: 100_000,
});

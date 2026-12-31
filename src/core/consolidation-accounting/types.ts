import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingCurrencyCode, AccountingDate, AccountingIdentifier } from "../common/types.js";
import type {
  AccountingBasisId,
  AccountingEntityId,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type {
  ForeignCurrencyExchangeRateQuote,
  ForeignCurrencyRoundingMode,
} from "../foreign-currency-accounting/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Caller-resolved method for including an entity in a consolidation scope. */
export type ConsolidationScopeMethod = "full" | "proportionate" | "equity";

/** Effective-dated legal-entity/book membership supplied by the consolidation owner. */
export interface ConsolidationEntityScope {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  /** Must match the consolidation basis; basis conversion is outside this module. */
  readonly accountingBasisId: AccountingBasisId;
  readonly method: ConsolidationScopeMethod;
  /** Caller-supplied ownership percentage in basis points; this module does not infer control or method. */
  readonly ownershipPercentageBasisPoints: number;
  readonly effectiveFrom: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  readonly sourceReference: SubledgerProvenance;
}

/** Immutable reporting perimeter and parent-book context for one balance-sheet cut-off. */
export interface ConsolidationScopeSnapshot {
  readonly id: string;
  readonly parentEntityId: AccountingEntityId;
  readonly consolidationBookId: LedgerBookId;
  readonly consolidationBasisId: AccountingBasisId;
  readonly reportingCurrencyCode: AccountingCurrencyCode;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  /** Every included member, including the parent, exactly once. */
  readonly entities: readonly ConsolidationEntityScope[];
  readonly policy: AccountingPolicyReference;
  readonly provenance: SubledgerProvenance;
  readonly version: number;
}

/** Caller input for an immutable consolidation scope snapshot. */
export type ConsolidationScopeInput = Omit<ConsolidationScopeSnapshot, "version">;

/** Exact rate evidence and rounding policy used to translate one signed component. */
export interface ConsolidationTranslationEvidence {
  /** Must be a closing quote dated at the group's exact reporting cut-off. */
  readonly quote: ForeignCurrencyExchangeRateQuote;
  readonly conversionDate: AccountingDate;
  readonly roundingMode: ForeignCurrencyRoundingMode;
}

/** One source-account balance after caller-applied scope method and (when needed) FX translation. */
export interface ConsolidationBalanceComponent {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly sourceBookId: LedgerBookId;
  readonly sourceBasisId: AccountingBasisId;
  readonly sourceAccountId: AccountingIdentifier<"account">;
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  /** Signed source-book balance in its source functional currency. */
  readonly sourceBalance: MajikMoney;
  /** Signed balance in the consolidation reporting currency. */
  readonly translatedBalance: MajikMoney;
  /** Explicit attestation that the caller has already applied the selected membership method. */
  readonly scopeMethodApplied: true;
  readonly methodApplicationReference: SubledgerProvenance;
  /** Required when source and reporting currencies differ; conversion is independently recomputed. */
  readonly translation?: ConsolidationTranslationEvidence;
  readonly sourceReference: SubledgerProvenance;
}

/** One complete, immutable source-book balance snapshot for one in-scope entity. */
export interface ConsolidationBalanceComponentSet {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly asOfDate: AccountingDate;
  /** Caller attestation that the component list is complete for the declared entity/book/basis/date. */
  readonly complete: true;
  readonly components: readonly ConsolidationBalanceComponent[];
  readonly sourceReference: SubledgerProvenance;
  readonly version: number;
}

/** Source-side input for a complete entity balance snapshot. */
export type ConsolidationBalanceComponentSetInput = ConsolidationBalanceComponentSet;

/** Account-side elimination already posted in the consolidation book. */
export interface ConsolidationEliminationEvidence {
  readonly id: string;
  readonly kind: "investment" | "intercompany" | "unrealized-profit" | "other";
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  /** Positive magnitude; side supplies the signed consolidation effect. */
  readonly amount: MajikMoney;
  readonly side: "debit" | "credit";
  readonly accountingDate: AccountingDate;
  readonly sourceEntityIds: readonly AccountingEntityId[];
  readonly sourceReference: SubledgerProvenance;
  readonly journalLink: SubledgerJournalLink;
}

/** Exact account total and the immutable inputs that produced it. */
export interface ConsolidatedBalanceProjection {
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  /** Signed consolidated balance represented as MajikMoney in the reporting currency. */
  readonly balance: MajikMoney;
  readonly componentSources: readonly ConsolidationBalanceComponent[];
  readonly eliminationSources: readonly ConsolidationEliminationEvidence[];
}

/** Resource bounds for caller-supplied group and accounting evidence. */
export const CONSOLIDATION_ACCOUNTING_LIMITS = Object.freeze({
  maxIdentifierLength: 256,
  maxEntities: 10_000,
  maxComponentSets: 10_000,
  maxComponentsPerEntity: 100_000,
  maxTotalComponents: 100_000,
  maxEliminations: 100_000,
});

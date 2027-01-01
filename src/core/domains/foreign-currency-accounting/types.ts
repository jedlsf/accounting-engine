import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingCurrencyCode, AccountingInstant } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Supported source semantics for an explicitly supplied exchange-rate quote. */
export type ForeignCurrencyExchangeRateKind =
  | "spot"
  | "closing"
  | "average"
  | "historical"
  | "contractual";

/**
 * A quote expressed as target-currency minor units per source-currency minor unit.
 *
 * The quote is never fetched, inverted, interpolated, or selected by this module.
 * The consuming application supplies the exact rate source and accounting policy.
 */
export interface ForeignCurrencyExchangeRateQuote {
  /** Stable source-owned quote identifier. */
  readonly id: string;
  /** Currency whose amount is being translated. */
  readonly sourceCurrencyCode: AccountingCurrencyCode;
  /** Currency receiving the translated amount. */
  readonly targetCurrencyCode: AccountingCurrencyCode;
  /** Date represented by the quoted rate. */
  readonly rateDate: AccountingDate;
  /** Timestamp at which the quote was observed from its source. */
  readonly observedAt: AccountingInstant;
  /** Inclusive date from which this quote is valid for selection. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end of the quote's validity window. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Explicit business classification of the supplied rate. */
  readonly kind: ForeignCurrencyExchangeRateKind;
  /** Fixed convention makes the rational numerator/denominator units unambiguous. */
  readonly rateConvention: "target-minor-units-per-source-minor-unit";
  /** Positive exact rational rate numerator, bounded to 80 decimal digits. */
  readonly targetMinorNumerator: string;
  /** Positive exact rational rate denominator, bounded to 80 decimal digits. */
  readonly sourceMinorDenominator: string;
  /** Approved/effective-dated policy reference used by the source process. */
  readonly policy: AccountingPolicyReference;
  /** Exact source record, version, capture actor/time and payload fingerprint. */
  readonly provenance: SubledgerProvenance;
}

/** Explicit rounding behavior for converting positive monetary magnitudes. */
export type ForeignCurrencyRoundingMode = "half-up" | "down" | "up";

/** Immutable result of an exact rational minor-unit conversion. */
export interface ForeignCurrencyConversion {
  readonly sourceAmount: MajikMoney;
  readonly targetAmount: MajikMoney;
  readonly quote: ForeignCurrencyExchangeRateQuote;
  /** Date at which the caller is applying the quote. */
  readonly conversionDate: AccountingDate;
  readonly roundingMode: ForeignCurrencyRoundingMode;
  /**
   * Signed exact numerator residual after rounding:
   * unroundedNumerator - roundedTargetMinorUnits * denominator.
   */
  readonly roundingRemainderNumerator: string;
}

/** Foreign-currency monetary position with its explicit accounting context. */
export interface ForeignCurrencyPosition {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  /** Positive foreign-currency magnitude; itemSide carries asset/liability meaning. */
  readonly foreignAmount: MajikMoney;
  /** Positive functional-currency carrying amount at measurementDate. */
  readonly functionalCarryingAmount: MajikMoney;
  readonly measurementDate: AccountingDate;
  readonly itemSide: "asset" | "liability";
  readonly sourceReference: SubledgerProvenance;
}

/** Exact exchange difference; recognition classification remains caller-selected. */
export interface ForeignCurrencyRemeasurement {
  readonly position: ForeignCurrencyPosition;
  readonly newTranslatedAmount: MajikMoney;
  readonly differenceAmount: MajikMoney;
  readonly outcome: "gain" | "loss" | "no-difference";
  readonly recognitionClassification: "profit-or-loss" | "other-comprehensive-income";
  readonly quote: ForeignCurrencyExchangeRateQuote;
  readonly asOfDate: AccountingDate;
  readonly provenance: SubledgerProvenance;
}

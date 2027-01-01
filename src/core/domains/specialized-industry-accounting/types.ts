import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingEntityId } from "../accounting-foundations/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Broad industry labels used only to group caller-supplied measurements. */
export type SpecializedIndustrySector = "banking" | "insurance" | "agriculture" | "extractives" | "utilities";

/** Broad monetary fact category; no sector-specific accounting treatment is inferred. */
export type SpecializedIndustryFactKind = "asset" | "liability" | "revenue" | "expense" | "capital" | "other";

/**
 * Source-linked monetary fact supplied by a specialist system or adviser.
 * The caller owns measurement methodology, classification, valuation and authority.
 */
export interface SpecializedIndustryMeasurement {
  /** Stable identifier assigned by the source owner. */
  readonly id: string;
  /** Legal entity to which the measurement belongs. */
  readonly entityId: AccountingEntityId;
  /** Industry family selected by the caller. */
  readonly sector: SpecializedIndustrySector;
  /** Broad fact category selected by the caller. */
  readonly factKind: SpecializedIndustryFactKind;
  /** Caller-valued amount; its sign is preserved without interpretation. */
  readonly measuredAmount: MajikMoney;
  /** Date on which the supplied measurement applies. */
  readonly measurementDate: string;
  /** Source evidence for the supplied measurement. */
  readonly sourceReference: SubledgerProvenance;
}

/** Exact-minor-unit aggregate retaining its immutable source measurements. */
export interface SpecializedIndustryMeasurementSummary {
  /** Entity whose measurements are grouped. */
  readonly entityId: AccountingEntityId;
  /** Caller-selected industry family. */
  readonly sector: SpecializedIndustrySector;
  /** Caller-selected broad fact category. */
  readonly factKind: SpecializedIndustryFactKind;
  /** Currency shared by all source measurements in this aggregate. */
  readonly currencyCode: string;
  /** Exact signed total represented as a canonical integer string. */
  readonly totalMinorUnits: string;
  /** Detached immutable measurements included in the aggregate. */
  readonly sources: readonly SpecializedIndustryMeasurement[];
}

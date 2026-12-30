import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerProvenance, SubledgerJournalLink } from "../subledger-accounting/types.js";

/** Immutable accounting-side reference to an externally owned fixed asset. */
export interface FixedAssetRecord {
  /** Stable accounting register identifier. */
  readonly id: string;
  /** Ledger book in which the asset is accounted for. */
  readonly bookId: LedgerBookId;
  /** Legal entity that owns the book. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis selected for the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** GL account explicitly assigned to gross asset cost. */
  readonly grossAssetAccountId: AccountingIdentifier<"account">;
  /** GL contra-asset account explicitly assigned to accumulated depreciation. */
  readonly accumulatedDepreciationAccountId: AccountingIdentifier<"account">;
  /** External fixed-asset master or register reference. */
  readonly assetReference: string;
  /** Human-readable asset description captured at registration. */
  readonly description: string;
  /** Acquisition date supplied by the source system. */
  readonly acquisitionDate: AccountingDate;
  /** Original gross cost in book functional currency. */
  readonly grossCost: MajikMoney;
  /** Opening accumulated depreciation, if any, at registration. */
  readonly openingAccumulatedDepreciation: MajikMoney;
  /** Expected residual value supplied by an approved policy or source record. */
  readonly residualValue: MajikMoney;
  /** Useful life supplied in whole months; this module does not infer useful life. */
  readonly usefulLifeMonths: number;
  /** Caller-selected depreciation method identifier; method behavior is not inferred. */
  readonly depreciationMethodCode: string;
  /** Versioned policy reference governing the schedule. */
  readonly depreciationPolicy: { readonly id: string; readonly version: number };
  /** Source provenance for the asset registration snapshot. */
  readonly provenance: SubledgerProvenance;
  /** Immutable source snapshot version. */
  readonly version: number;
}

/** Caller input for creating an accounting-side fixed asset record. */
export type FixedAssetInput = Omit<FixedAssetRecord, "version">;

/** Planned depreciation amount for one accounting period. */
export interface DepreciationScheduleLine {
  /** Stable schedule-line identifier. */
  readonly id: string;
  /** Accounting period to which the scheduled expense belongs. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Date on which depreciation is scheduled to be recognized. */
  readonly accountingDate: AccountingDate;
  /** Planned positive depreciation amount; formula is supplied by the caller. */
  readonly plannedAmount: MajikMoney;
  /** Cumulative amount recognized against this schedule line. */
  readonly recognizedAmount: MajikMoney;
  /** Posted journal source link, present after recognition. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Immutable schedule of caller-calculated depreciation amounts for one fixed asset. */
export interface DepreciationSchedule {
  /** Stable schedule identifier. */
  readonly id: string;
  /** Asset register record being depreciated. */
  readonly assetId: string;
  /** Exact depreciation policy identifier and version. */
  readonly policy: { readonly id: string; readonly version: number };
  /** Ordered schedule lines. */
  readonly lines: readonly DepreciationScheduleLine[];
  /** Provenance for the input calculation/schedule. */
  readonly provenance: SubledgerProvenance;
  /** Monotonic schedule snapshot version. */
  readonly version: number;
}

/** Caller input for a depreciation schedule. */
export interface DepreciationScheduleInput {
  /** Stable schedule identifier. */
  readonly id: string;
  /** Asset register identifier. */
  readonly assetId: string;
  /** Exact policy identifier and version. */
  readonly policy: { readonly id: string; readonly version: number };
  /** Caller-calculated lines, each expressed as a positive amount. */
  readonly lines: readonly {
    readonly id: string;
    readonly accountingPeriodId: AccountingPeriodId;
    readonly accountingDate: AccountingDate;
    readonly plannedAmount: MajikMoney;
  }[];
  /** Source provenance for the depreciation schedule. */
  readonly provenance: SubledgerProvenance;
}

/** One confirmed depreciation recognition event with a posted journal link. */
export interface DepreciationRecognitionInput {
  /** Event identifier used for duplicate detection. */
  readonly eventId: string;
  /** Target depreciation schedule line. */
  readonly scheduleLineId: string;
  /** Amount being recognized in this period. */
  readonly amount: MajikMoney;
  /** Journal link proving the amount was posted to the General Ledger. */
  readonly journalLink: SubledgerJournalLink;
}

import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerProvenance, SubledgerJournalLink } from "../subledger-accounting/types.js";

/** Caller-selected policy reference for a recognition schedule. */
export interface RevenueRecognitionPolicyReference {
  /** Stable policy identifier. */
  readonly id: string;
  /** Exact positive policy version. */
  readonly version: number;
  /** Optional framework profile/version reference selected by the reporting workflow. */
  readonly frameworkProfileReference?: { readonly id: string; readonly version: string };
}

/** Planned amount for one revenue recognition period. */
export interface RevenueRecognitionScheduleLine {
  /** Stable schedule line identifier. */
  readonly id: string;
  /** Accounting period receiving the recognition amount. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Planned recognition date. */
  readonly accountingDate: AccountingDate;
  /** Caller-supplied planned recognition amount. */
  readonly plannedAmount: MajikMoney;
  /** Amount already recognized and linked to posted journal facts. */
  readonly recognizedAmount: MajikMoney;
  /** Posted journal links retained for audit. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Immutable revenue recognition schedule for an externally owned contract reference. */
export interface RevenueRecognitionSchedule {
  /** Stable schedule identifier. */
  readonly id: string;
  /** Ledger and entity context for the schedule. */
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  /** External customer contract, subscription, or service agreement reference. */
  readonly contractReference: string;
  /** Deferred-revenue or contract-liability control account explicitly selected by the caller. */
  readonly deferredRevenueControlAccountId: string;
  /** Total consideration supplied by contract/billing source and policy owner. */
  readonly transactionPrice: MajikMoney;
  /** Explicit recognition policy reference and version. */
  readonly policy: RevenueRecognitionPolicyReference;
  /** Period-by-period planned recognition amounts. */
  readonly lines: readonly RevenueRecognitionScheduleLine[];
  /** Source contract and schedule provenance. */
  readonly provenance: SubledgerProvenance;
  /** Monotonic immutable schedule version. */
  readonly version: number;
}

/** Caller input used to create a recognition schedule. */
export interface RevenueRecognitionScheduleInput {
  /** Stable schedule identifier. */
  readonly id: string;
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  /** External contract/source-system reference. */
  readonly contractReference: string;
  /** Explicit account configured for deferred revenue or the applicable contract liability. */
  readonly deferredRevenueControlAccountId: string;
  /** Contractual transaction price. */
  readonly transactionPrice: MajikMoney;
  /** Selected policy and optional framework metadata. */
  readonly policy: RevenueRecognitionPolicyReference;
  /** Full caller-calculated period schedule. */
  readonly lines: readonly {
    readonly id: string;
    readonly accountingPeriodId: AccountingPeriodId;
    readonly accountingDate: AccountingDate;
    readonly plannedAmount: MajikMoney;
  }[];
  /** Source provenance for contract and schedule inputs. */
  readonly provenance: SubledgerProvenance;
}

/** Recognition event already posted to the General Ledger. */
export interface RevenueRecognitionEvent {
  /** Stable event identifier used to reject duplicate recognition events. */
  readonly eventId: string;
  /** Schedule line whose planned amount is being recognized. */
  readonly scheduleLineId: string;
  /** Amount recognized by the posted journal. */
  readonly amount: MajikMoney;
  /** Immutable journal posting link. */
  readonly journalLink: SubledgerJournalLink;
  /** Recognition event provenance. */
  readonly provenance: SubledgerProvenance;
}

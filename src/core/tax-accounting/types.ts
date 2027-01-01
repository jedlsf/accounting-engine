import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Broad external tax-assessment category supplied by the tax authority or adviser. */
export type TaxAssessmentKind = "current-income" | "deferred-income" | "withholding" | "other";

/**
 * Externally determined tax result captured by the accounting layer.
 * Tax-law interpretation, classification and calculation remain with the assessment owner.
 */
export interface TaxAssessmentResult {
  /** Stable result identifier assigned by the assessment owner. */
  readonly id: string;
  /** Jurisdiction code supplied by the assessment owner. */
  readonly jurisdictionCode: string;
  /** High-level tax category supplied by the assessment owner. */
  readonly taxType: TaxAssessmentKind;
  /** Inclusive first date of the assessment period. */
  readonly periodStartDateInclusive: string;
  /** Exclusive last date of the assessment period. */
  readonly periodEndDateExclusive: string;
  /** Accounting date on which the result is recorded. */
  readonly accountingDate: string;
  /** Legal entity receiving the accounting effect. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the accounting effect. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Positive assessed tax expense in the book's functional currency. */
  readonly taxExpense: MajikMoney;
  /** Stable fingerprint of the externally calculated result. */
  readonly resultFingerprint: string;
  /** Provenance of the externally owned assessment result. */
  readonly sourceReference: SubledgerProvenance;
}

/** Posted journal evidence supplied for one externally assessed tax event. */
export interface TaxAssessmentEvent {
  /** Stable source event identifier shared by the posted journal links. */
  readonly eventId: string;
  /** Balanced posted journal lines supporting the assessed expense. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Immutable accounting-side record of an externally assessed tax result. */
export interface RecordedTaxAssessmentResult {
  /** Detached immutable copy of the externally assessed facts. */
  readonly assessment: TaxAssessmentResult;
  /** Detached immutable copies of the matching posted journal links. */
  readonly journalLinks: readonly SubledgerJournalLink[];
  /** Accounting date on which the result was recorded by this consumer. */
  readonly recordedAt: string;
}

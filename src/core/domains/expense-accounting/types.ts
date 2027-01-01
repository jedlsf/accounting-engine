import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerProvenance, SubledgerJournalLink } from "../subledger-accounting/types.js";

/** Expense schedule classification selected by the accounting workflow. */
export type ExpenseScheduleKind = "prepaid" | "accrual";

/** Planned recognition amount for one prepaid/accrual period. */
export interface ExpenseScheduleLine {
  /** Stable schedule-line identifier. */
  readonly id: string;
  /** Accounting period receiving the expense. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Caller-supplied recognition date. */
  readonly accountingDate: AccountingDate;
  /** Amount planned for the period. */
  readonly plannedAmount: MajikMoney;
  /** Amount actually recognized and supported by a posted journal. */
  readonly recognizedAmount: MajikMoney;
  /** Posted journal links retained for audit. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Immutable prepaid expense or accrual schedule based on explicit caller inputs. */
export interface ExpenseSchedule {
  /** Stable schedule identifier. */
  readonly id: string;
  /** Ledger book and legal-entity accounting context. */
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  /** Schedule kind; treatment is not inferred from a document description. */
  readonly kind: ExpenseScheduleKind;
  /** External supplier, employee, asset, or source document reference. */
  readonly sourceReference: string;
  /** Explicit balance-sheet control account selected by the caller. */
  readonly controlAccountId: string;
  /** Explicit expense recognition account selected by the caller. */
  readonly expenseAccountId: string;
  /** Total amount governed by this schedule. */
  readonly totalAmount: MajikMoney;
  /** Versioned caller-selected accounting policy. */
  readonly policy: { readonly id: string; readonly version: number };
  /** Ordered planned recognition periods. */
  readonly lines: readonly ExpenseScheduleLine[];
  /** Source and calculation provenance. */
  readonly provenance: SubledgerProvenance;
  /** Monotonic immutable schedule version. */
  readonly version: number;
}

/** Input to create a prepaid expense or accrual schedule. */
export interface ExpenseScheduleInput {
  readonly id: string;
  readonly bookId: LedgerBookId;
  readonly entityId: AccountingEntityId;
  readonly accountingBasisId: AccountingBasisId;
  readonly kind: ExpenseScheduleKind;
  readonly sourceReference: string;
  readonly controlAccountId: string;
  readonly expenseAccountId: string;
  readonly totalAmount: MajikMoney;
  readonly policy: { readonly id: string; readonly version: number };
  readonly lines: readonly {
    readonly id: string;
    readonly accountingPeriodId: AccountingPeriodId;
    readonly accountingDate: AccountingDate;
    readonly plannedAmount: MajikMoney;
  }[];
  readonly provenance: SubledgerProvenance;
}

/** Amount already recognized through a committed journal entry. */
export interface ExpenseRecognitionEvent {
  /** Unique event identifier. */
  readonly eventId: string;
  /** Schedule line receiving the recognition. */
  readonly scheduleLineId: string;
  /** Recognized positive expense amount. */
  readonly amount: MajikMoney;
  /** Immutable link to the posted journal line. */
  readonly journalLink: SubledgerJournalLink;
  /** Source event provenance. */
  readonly provenance: SubledgerProvenance;
}

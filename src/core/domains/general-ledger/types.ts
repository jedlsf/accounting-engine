import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingActorReference } from "../common/audit.js";
import type {
  AccountingDate,
  AccountingInstant,
  AccountingCurrencyCode,
  AccountingIdentifier,
} from "../common/types.js";
import type {
  AccountingDimensionAssignment,
  AccountingEntityId,
  AccountingBasisId,
  AccountingPeriodId,
  LedgerBookId,
} from "../accounting-foundations/types.js";
import type { JournalEntryId, JournalLineId, JournalEntryType, JournalPostingBatchId } from "../journal-accounting/types.js";

/** Stable composite identity of a ledger posting, scoped by its source journal and line. */
export interface LedgerPostingId {
  /** Journal that produced the posting. */
  readonly journalId: JournalEntryId;
  /** Source line whose amount and side are represented by this posting. */
  readonly journalLineId: JournalLineId;
}

/** Immutable, append-only General Ledger fact projected from one committed journal line. */
export interface GeneralLedgerPosting {
  /** Stable composite source identity; unique within a ledger book. */
  readonly id: LedgerPostingId;
  /** Legal entity whose book contains the posting. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the posting. */
  readonly bookId: LedgerBookId;
  /** Accounting basis selected for the posting. */
  readonly accountingBasisId: AccountingBasisId;
  /** Accounting period receiving the posting. */
  readonly accountingPeriodId: AccountingPeriodId;
  /** Chart version against which the source journal line was validated. */
  readonly chartOfAccountsId: AccountingIdentifier<"chart">;
  /** Source journal identifier. */
  readonly journalId: JournalEntryId;
  /** Source journal line identifier. */
  readonly journalLineId: JournalLineId;
  /** Source journal classification; reversals retain their own source type here. */
  readonly journalType: JournalEntryType;
  /** Original journal identifier when this is a reversal posting. */
  readonly reversalOfJournalId?: JournalEntryId;
  /** Effective journal classification inherited through the original reversal chain. */
  readonly effectiveJournalType: JournalEntryType;
  /** Accounting date used for period membership. */
  readonly accountingDate: AccountingDate;
  /** Account receiving this debit or credit. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Original one-based journal line number. */
  readonly lineNumber: number;
  /** Debit or credit side. */
  readonly side: "debit" | "credit";
  /** Positive currency-bearing amount, preserved as MajikMoney. */
  readonly amount: MajikMoney;
  /** Functional currency of the ledger book. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Optional source line description. */
  readonly description?: string;
  /** Dimension assignments copied from the immutable journal line. */
  readonly dimensions: readonly AccountingDimensionAssignment[];
  /** Atomic journal posting batch that made the source journal durable. */
  readonly sourceJournalBatchId: JournalPostingBatchId;
  /** Canonical request fingerprint from the source journal posting batch. */
  readonly sourceJournalRequestFingerprint: string;
  /** Original posting timestamp. */
  readonly postedAt: AccountingInstant;
  /** Actor that posted the source journal. */
  readonly postedBy: AccountingActorReference;
}

/** Prepared, immutable projection for one committed journal posting batch. */
export interface PreparedGeneralLedgerProjectionBatch {
  /** Source journal posting batch; also the idempotent projection identity. */
  readonly id: JournalPostingBatchId;
  /** Book shared by every projected posting. */
  readonly bookId: LedgerBookId;
  /** Original journal batch fingerprint. */
  readonly sourceJournalRequestFingerprint: string;
  /** Stable fingerprint of the complete derived projection payload. */
  readonly requestFingerprint: string;
  /** One posting for every line in every posted journal in the source batch. */
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Result returned by a General Ledger adapter after append or identical replay. */
export interface GeneralLedgerProjectionCommitResult {
  /** Whether this call appended rows or replayed an earlier identical batch. */
  readonly outcome: "committed" | "replayed";
  /** Source journal posting batch used as the projection identity. */
  readonly batchId: JournalPostingBatchId;
  /** Fingerprint of the derived projection request. */
  readonly requestFingerprint: string;
  /** Persisted postings in deterministic source order. */
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Atomic append boundary for derived General Ledger postings. */
export interface GeneralLedgerProjectionPort {
  /**
   * Atomically appends the complete projection or returns its prior result.
   * @param batch Prepared, immutable projection batch.
   */
  appendBatch(batch: PreparedGeneralLedgerProjectionBatch): Promise<GeneralLedgerProjectionCommitResult>;
}

/** Full-book projection prepared from a complete immutable journal history. */
export interface PreparedGeneralLedgerRebuild {
  /** Book whose derived ledger projection is to be replaced. */
  readonly bookId: LedgerBookId;
  /** Revision of the journal source history used to build this projection. */
  readonly sourceHistoryRevision: number;
  /** Stable fingerprint of the complete source journal history and projected rows. */
  readonly sourceHistoryFingerprint: string;
  /** Complete ledger projection for the book, in deterministic order. */
  readonly postings: readonly GeneralLedgerPosting[];
}

/** Result from atomically replacing a book's derived General Ledger projection. */
export interface GeneralLedgerRebuildResult {
  /** Whether rows were replaced or the identical rebuild was already applied. */
  readonly outcome: "rebuilt" | "unchanged";
  /** Revision assigned to the rebuilt projection. */
  readonly projectionRevision: number;
  /** Number of projected postings after replacement. */
  readonly postingCount: number;
}

/** Aggregate debit/credit position for one account and currency. */
export interface LedgerAccountBalance {
  /** Functional currency for all included postings. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Sum of debit movements. */
  readonly debitTotal: MajikMoney;
  /** Sum of credit movements. */
  readonly creditTotal: MajikMoney;
  /** Net debit balance; zero when the account has a credit or zero balance. */
  readonly debitBalance: MajikMoney;
  /** Net credit balance; zero when the account has a debit or zero balance. */
  readonly creditBalance: MajikMoney;
  /** Signed exact minor-unit balance: debit minus credit. */
  readonly netBalanceMinorUnits: string;
  /** Side of the ending balance, or zero when equal. */
  readonly balanceSide: "debit" | "credit" | "zero";
}

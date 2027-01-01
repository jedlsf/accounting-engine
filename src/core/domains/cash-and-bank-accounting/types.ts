import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingInstant, AccountingCurrencyCode, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";

/** Direction of a transaction as presented by the bank statement. */
export type BankStatementDirection = "inflow" | "outflow";

/** One immutable bank-provided statement line before matching. */
export interface BankStatementLine {
  /** Stable identifier assigned by the importer. */
  readonly id: string;
  /** Stable line reference supplied by the bank or source connector. */
  readonly sourceLineReference: string;
  /** Transaction date supplied by the bank. */
  readonly transactionDate: AccountingDate;
  /** Value date supplied by the bank; not inferred from transaction date. */
  readonly valueDate: AccountingDate;
  /** Inflow increases the bank balance; outflow decreases it. */
  readonly direction: BankStatementDirection;
  /** Positive statement amount represented by MajikMoney. */
  readonly amount: MajikMoney;
  /** Optional bank transaction narrative/reference. */
  readonly bankReference?: string;
  /** Source line provenance retained for reconciliation and exception handling. */
  readonly provenance: SubledgerProvenance;
}

/** Caller input for one bank statement line. */
export type BankStatementLineInput = BankStatementLine;

/** Immutable statement import envelope with deterministic content fingerprint. */
export interface BankStatementImport {
  /** Stable import identifier. */
  readonly id: string;
  /** Ledger book whose bank account is being reconciled. */
  readonly bookId: LedgerBookId;
  /** Entity owning the selected bank account. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** GL account representing the bank/cash control account. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** External bank account reference; credentials remain outside this SDK. */
  readonly bankAccountReference: AccountingSourceReference;
  /** External statement identifier or statement number. */
  readonly statementReference: string;
  /** Statement start date inclusive. */
  readonly statementStartDate: AccountingDate;
  /** Statement end date inclusive. */
  readonly statementEndDate: AccountingDate;
  /** Currency supplied by the bank statement. */
  readonly currencyCode: AccountingCurrencyCode;
  /** Import processing timestamp, distinct from transaction/value dates. */
  readonly importedAt: AccountingInstant;
  /** Source-system statement provenance. */
  readonly provenance: SubledgerProvenance;
  /** Immutable statement lines in source order. */
  readonly lines: readonly BankStatementLine[];
  /** Stable fingerprint of statement metadata and line content. */
  readonly fingerprint: string;
}

/** Input to prepare a bank statement import without connecting to a bank. */
export interface BankStatementImportInput {
  /** Stable import identifier. */
  readonly id: string;
  /** Ledger book whose bank account is being reconciled. */
  readonly bookId: LedgerBookId;
  /** Entity owning the selected bank account. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Explicit cash/bank control account from the selected chart. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** External bank account reference. */
  readonly bankAccountReference: AccountingSourceReference;
  /** External statement identifier or statement number. */
  readonly statementReference: string;
  /** Inclusive first statement date. */
  readonly statementStartDate: AccountingDate;
  /** Inclusive last statement date. */
  readonly statementEndDate: AccountingDate;
  /** Currency of the bank statement. */
  readonly currencyCode: AccountingCurrencyCode;
  /** RFC 3339 import timestamp. */
  readonly importedAt: AccountingInstant;
  /** Import provenance. */
  readonly provenance: SubledgerProvenance;
  /** Lines returned by the source bank or connector. */
  readonly lines: readonly BankStatementLineInput[];
}

/** Result of comparing one statement line with a candidate cash-control posting. */
export interface BankStatementLineMatch {
  /** Source bank statement line. */
  readonly statementLine: BankStatementLine;
  /** Candidate immutable General Ledger posting. */
  readonly ledgerPosting: Pick<GeneralLedgerPosting, "bookId" | "entityId" | "accountingBasisId" | "accountId" | "journalId" | "journalLineId" | "sourceJournalBatchId" | "sourceJournalRequestFingerprint">;
  /** Exact match state; exceptions remain visible rather than being auto-corrected. */
  readonly status: "matched" | "exception";
  /** Machine-readable reason when the candidate did not match. */
  readonly reason?: "context-mismatch" | "account-mismatch" | "currency-mismatch" | "amount-mismatch" | "direction-mismatch";
  /** Signed amount expected from the bank statement side. */
  readonly expectedLedgerSide: "debit" | "credit";
}

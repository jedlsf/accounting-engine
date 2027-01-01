import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import type { BankStatementImport, BankStatementImportInput, BankStatementLine, BankStatementLineMatch } from "./types.js";

/** Maximum bank statement line count accepted in one import. */
export const MAX_BANK_STATEMENT_LINES = 50_000;

/**
 * Validates and freezes a complete bank statement import.
 *
 * The function does not fetch statements, move money, match lines automatically, or
 * mutate an existing import. A connector can compare the returned fingerprint to
 * detect identical retries and conflicting source statements.
 *
 * @param input Bank statement metadata, source provenance, and source lines.
 * @returns Detached immutable statement snapshot.
 * @throws SubledgerValidationError For invalid statement dates, amounts, duplicates, or sources.
 */
export function prepareBankStatementImport(input: BankStatementImportInput): BankStatementImport {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256)) issues.push(issue("id", "Import identifier is required."));
  if (!isNonEmptyString(input.statementReference, 256)) issues.push(issue("statementReference", "Statement reference is required."));
  if (!isNonEmptyString(input.bankAccountReference.system, 128) || !isNonEmptyString(input.bankAccountReference.type, 128) || !isNonEmptyString(input.bankAccountReference.identifier, 256)) issues.push(issue("bankAccountReference", "Bank account source reference is incomplete."));
  if (!isValidAccountingDate(input.statementStartDate) || !isValidAccountingDate(input.statementEndDate) || input.statementEndDate < input.statementStartDate) issues.push(issue("statementStartDate", "Statement range must contain valid, ordered inclusive dates."));
  if (!isValidAccountingInstant(input.importedAt)) issues.push(issue("importedAt", "Import timestamp must be RFC 3339 with an explicit timezone."));
  if (input.lines.length === 0 || input.lines.length > MAX_BANK_STATEMENT_LINES) issues.push(issue("lines", `A statement must contain 1 through ${MAX_BANK_STATEMENT_LINES} lines.`));
  validateProvenance(input.provenance, "provenance", issues);
  const seenIds = new Set<string>();
  const lines: BankStatementLine[] = [];
  for (const [index, line] of input.lines.entries()) {
    const path = `lines[${index}]`;
    if (!isNonEmptyString(line.id, 256) || seenIds.has(line.id)) issues.push(issue(`${path}.id`, "Line identifiers must be non-empty and unique within a statement."));
    seenIds.add(line.id);
    if (!isNonEmptyString(line.sourceLineReference, 256) || seenIds.has(`source:${line.sourceLineReference}`)) issues.push(issue(`${path}.sourceLineReference`, "Source line references must be non-empty and unique within a statement."));
    seenIds.add(`source:${line.sourceLineReference}`);
    if (!isValidAccountingDate(line.transactionDate) || !isValidAccountingDate(line.valueDate) ||
        line.transactionDate < input.statementStartDate || line.transactionDate > input.statementEndDate ||
        line.valueDate < input.statementStartDate || line.valueDate > input.statementEndDate) {
      issues.push(issue(path, "Transaction and value dates must fall inside the statement date range."));
    }
    if (line.direction !== "inflow" && line.direction !== "outflow") issues.push(issue(`${path}.direction`, "Direction must be inflow or outflow."));
    if (!(line.amount instanceof MajikMoney) || line.amount.toMinorBigInt() <= 0n || line.amount.currency.code !== input.currencyCode) issues.push(issue(`${path}.amount`, "Statement amount must be positive MajikMoney in the statement currency."));
    validateProvenance(line.provenance, `${path}.provenance`, issues);
    lines.push(Object.freeze({
      ...line,
      amount: line.amount instanceof MajikMoney ? cloneSubledgerMoney(line.amount) : line.amount,
      provenance: Object.freeze({ ...line.provenance, source: Object.freeze({ ...line.provenance.source }), capturedBy: Object.freeze({ ...line.provenance.capturedBy }) }),
    }));
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const fingerprint = JSON.stringify({
    id: input.id, bookId: input.bookId, bankAccountReference: input.bankAccountReference,
    statementReference: input.statementReference, statementStartDate: input.statementStartDate,
    statementEndDate: input.statementEndDate, currencyCode: input.currencyCode,
    lines: lines.map((line) => ({
      id: line.id, sourceLineReference: line.sourceLineReference, transactionDate: line.transactionDate,
      valueDate: line.valueDate, direction: line.direction, amount: line.amount.toJSON(),
      bankReference: line.bankReference ?? null, sourceFingerprint: line.provenance.sourceFingerprint,
    })),
  });
  return Object.freeze({
    ...input,
    bankAccountReference: Object.freeze({ ...input.bankAccountReference }),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    lines: Object.freeze(lines),
    fingerprint,
  });
}

/**
 * Matches one statement line against a caller-selected immutable GL posting.
 *
 * The caller selects the candidate; this function only validates context, control
 * account, currency, exact amount, and debit/credit direction. It never guesses matches.
 *
 * @param line Imported bank statement line.
 * @param posting Candidate cash-control General Ledger posting.
 * @param statement Statement envelope identifying the bank control account.
 */
export function matchBankStatementLine(
  line: BankStatementLine,
  posting: GeneralLedgerPosting,
  statement: BankStatementImport,
): BankStatementLineMatch {
  const expectedLedgerSide = line.direction === "inflow" ? "debit" : "credit";
  let reason: BankStatementLineMatch["reason"];
  if (posting.bookId !== statement.bookId || posting.entityId !== statement.entityId ||
      posting.accountingBasisId !== statement.accountingBasisId) reason = "context-mismatch";
  else if (posting.accountId !== statement.controlAccountId) reason = "account-mismatch";
  else if (posting.currencyCode !== statement.currencyCode || line.amount.currency.code !== statement.currencyCode ||
      posting.amount.currency.code !== statement.currencyCode) reason = "currency-mismatch";
  else if (posting.amount.toMinorBigInt() !== line.amount.toMinorBigInt()) reason = "amount-mismatch";
  else if (posting.side !== expectedLedgerSide) reason = "direction-mismatch";
  return Object.freeze({
    statementLine: line,
    ledgerPosting: Object.freeze({
      bookId: posting.bookId, entityId: posting.entityId, accountingBasisId: posting.accountingBasisId,
      accountId: posting.accountId, journalId: posting.journalId, journalLineId: posting.journalLineId,
      sourceJournalBatchId: posting.sourceJournalBatchId,
      sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
    }),
    status: reason === undefined ? "matched" : "exception",
    ...(reason === undefined ? {} : { reason }),
    expectedLedgerSide,
  });
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

import { MajikMoney } from "@thezelijah/majik-money";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { SubledgerControlReconciliation, SubledgerReconciliationInput, ReconciledLedgerSource } from "./types.js";
import { SubledgerValidationError } from "./errors.js";

/** Maximum number of subledger positions accepted in one reconciliation request. */
export const MAX_SUBLEDGER_RECONCILIATION_POSITIONS = 10_000;
/** Maximum number of General Ledger postings accepted in one reconciliation request. */
export const MAX_SUBLEDGER_RECONCILIATION_POSTINGS = 1_000_000;

/**
 * Reconciles independently calculated subledger control balances to immutable General Ledger history.
 *
 * Balances use signed minor units where debit is positive and credit is negative. The caller
 * supplies complete opening and current-period ledger history; no missing opening balance is
 * inferred. A separate result is produced for each book/control-account/currency combination.
 *
 * @param input Subledger positions, complete relevant GL history, and common as-of date.
 * @returns Immutable exact reconciliation results with journal-line source lineage.
 * @throws SubledgerValidationError When inputs are incomplete, duplicated, or inconsistent.
 */
export function reconcileSubledgerControlAccounts(
  input: SubledgerReconciliationInput,
): readonly SubledgerControlReconciliation[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isValidAccountingDate(input.asOfDate)) issues.push(issue("asOfDate", "Reconciliation as-of date must be a valid accounting date."));
  if (input.balances.length > MAX_SUBLEDGER_RECONCILIATION_POSITIONS) issues.push(issue("balances", "Too many subledger positions were supplied."));
  if (input.postings.length > MAX_SUBLEDGER_RECONCILIATION_POSTINGS) issues.push(issue("postings", "General Ledger history exceeds the reconciliation limit."));
  const seenPositions = new Set<string>();
  const results: SubledgerControlReconciliation[] = [];

  for (const [index, balance] of input.balances.entries()) {
    const path = `balances[${index}]`;
    const key = [balance.bookId, balance.controlAccountId, balance.currencyCode].join("\u0000");
    if (seenPositions.has(key)) issues.push(issue(path, "A control account may appear only once per book and currency in a reconciliation request."));
    seenPositions.add(key);
    if (balance.asOfDate !== input.asOfDate) issues.push(issue(`${path}.asOfDate`, "Every subledger position must use the request's as-of date."));
    if (!/^(?:0|-?[1-9]\d*)$/.test(balance.balanceMinorUnits)) {
      issues.push(issue(`${path}.balanceMinorUnits`, "Subledger balance must be a canonical signed minor-unit integer."));
      continue;
    }

    let ledgerMinor = 0n;
    const sources: ReconciledLedgerSource[] = [];
    const seenLines = new Set<string>();
    for (const [postingIndex, posting] of input.postings.entries()) {
      if (posting.bookId !== balance.bookId || posting.accountId !== balance.controlAccountId || posting.accountingDate > input.asOfDate) continue;
      const postingPath = `postings[${postingIndex}]`;
      if (posting.entityId !== balance.entityId || posting.accountingBasisId !== balance.accountingBasisId) {
        issues.push(issue(postingPath, "A matching control-account posting has a different entity or accounting basis."));
      }
      if (posting.currencyCode !== balance.currencyCode || !(posting.amount instanceof MajikMoney) ||
          posting.amount.currency.code !== balance.currencyCode || posting.amount.toMinorBigInt() <= 0n) {
        issues.push(issue(postingPath, "A matching control-account posting must use the same currency and a positive MajikMoney amount."));
        continue;
      }
      const lineKey = `${posting.journalId}\u0000${posting.journalLineId}`;
      if (seenLines.has(lineKey)) {
        issues.push(issue(postingPath, "General Ledger history contains a duplicate journal-line identity."));
        continue;
      }
      seenLines.add(lineKey);
      const amount = posting.amount.toMinorBigInt();
      if (posting.side === "debit") ledgerMinor += amount;
      else if (posting.side === "credit") ledgerMinor -= amount;
      else {
        issues.push(issue(`${postingPath}.side`, "Posting side must be debit or credit."));
        continue;
      }
      sources.push(Object.freeze({
        journalId: posting.journalId,
        journalLineId: posting.journalLineId,
        postingBatchId: posting.sourceJournalBatchId,
        accountingDate: posting.accountingDate,
        side: posting.side,
        amountMinorUnits: amount.toString(),
        sourceFingerprint: posting.sourceJournalRequestFingerprint,
      }));
    }
    const subledgerMinor = BigInt(balance.balanceMinorUnits);
    results.push(Object.freeze({
      subledger: balance,
      subledgerBalanceMinorUnits: subledgerMinor.toString(),
      generalLedgerBalanceMinorUnits: ledgerMinor.toString(),
      varianceMinorUnits: (ledgerMinor - subledgerMinor).toString(),
      status: ledgerMinor === subledgerMinor ? "reconciled" : "out-of-balance",
      ledgerPostingCount: sources.length,
      ledgerSources: Object.freeze(sources),
    }));
  }

  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return Object.freeze(results);
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

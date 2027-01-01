import { MajikMoney } from "@thezelijah/majik-money";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { CostAccountingReport, CostAccountingReportInput, CostAccountingRow, CostSourceLine, CostVariance, CostVarianceInput } from "./types.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import { validateProvenance } from "../subledger-accounting/factory.js";

/** Maximum General Ledger postings accepted by one cost report. */
export const MAX_COST_ACCOUNTING_POSTINGS = 1_000_000;

/**
 * Projects actual posted costs by explicit account classification.
 *
 * This report does not calculate standard costs, production overhead, absorption rates,
 * allocation drivers, or inventory valuation. Those are explicit external inputs or belong
 * to the Costing Engine. Each actual amount retains immutable journal-line provenance.
 */
export function calculateCostAccountingReport(input: CostAccountingReportInput): CostAccountingReport {
  const issues: AccountingValidationIssue[] = [];
  if (!isValidAccountingDate(input.periodStartDateInclusive) || !isValidAccountingDate(input.periodEndDateExclusive) ||
      !isValidAccountingDate(input.asOfDate) || input.periodStartDateInclusive >= input.periodEndDateExclusive ||
      input.asOfDate < input.periodStartDateInclusive || input.asOfDate >= input.periodEndDateExclusive) {
    issues.push(issue("period", "Cost report requires valid half-open period boundaries and an in-period as-of date."));
  }
  if (input.postings.length > MAX_COST_ACCOUNTING_POSTINGS) issues.push(issue("postings", "Cost report exceeds the supported General Ledger history limit."));
  const classifications = new Map<string, CostAccountingReportInput["classifications"][number]>();
  for (const [index, classification] of input.classifications.entries()) {
    validateProvenance(classification.provenance, `classifications[${index}].provenance`, issues);
    if (classifications.has(classification.accountId)) issues.push(issue(`classifications[${index}].accountId`, "Each account may have only one active cost classification in this report."));
    classifications.set(classification.accountId, classification);
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const rows = new Map<string, { accountId: string; category: CostAccountingReportInput["classifications"][number]["category"]; currencyCode: CostAccountingReport["rows"][number]["currencyCode"]; amount: bigint; sources: CostSourceLine[] }>();
  const seen = new Set<string>();
  for (const [index, posting] of input.postings.entries()) {
    if (posting.bookId !== input.bookId || posting.entityId !== input.entityId ||
        posting.accountingBasisId !== input.accountingBasisId ||
        posting.accountingDate < input.periodStartDateInclusive || posting.accountingDate > input.asOfDate ||
        posting.accountingDate >= input.periodEndDateExclusive) continue;
    const identity = `${posting.journalId}\u0000${posting.journalLineId}`;
    if (seen.has(identity)) {
      issues.push(issue(`postings[${index}]`, "Cost source history contains a duplicate journal-line identity."));
      continue;
    }
    seen.add(identity);
    const classification = classifications.get(posting.accountId);
    if (classification === undefined) continue;
    if (!(posting.amount instanceof MajikMoney) || posting.amount.toMinorBigInt() <= 0n ||
        posting.amount.currency.code !== posting.currencyCode) {
      issues.push(issue(`postings[${index}].amount`, "Cost source line must contain positive MajikMoney in the declared currency."));
      continue;
    }
    const amount = posting.amount.toMinorBigInt();
    const signed = posting.side === classification.positiveSide ? amount : -amount;
    const key = [posting.accountId, classification.category, posting.currencyCode].join("\u0000");
    let row = rows.get(key);
    if (row === undefined) {
      row = { accountId: posting.accountId, category: classification.category, currencyCode: posting.currencyCode, amount: 0n, sources: [] };
      rows.set(key, row);
    }
    row.amount += signed;
    row.sources.push(Object.freeze({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      postingBatchId: posting.sourceJournalBatchId,
      accountingDate: posting.accountingDate,
      side: posting.side,
      signedAmountMinorUnits: signed.toString(),
      sourceFingerprint: posting.sourceJournalRequestFingerprint,
    }));
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const output: CostAccountingRow[] = [...rows.values()]
    .sort((a, b) => a.category.localeCompare(b.category) || a.accountId.localeCompare(b.accountId))
    .map((row) => Object.freeze({
      accountId: row.accountId as CostAccountingRow["accountId"],
      category: row.category,
      currencyCode: row.currencyCode,
      signedAmountMinorUnits: row.amount.toString(),
      sources: Object.freeze(row.sources.sort((a, b) => a.accountingDate.localeCompare(b.accountingDate) ||
        a.journalId.localeCompare(b.journalId) || a.journalLineId.localeCompare(b.journalLineId))),
    }));
  return Object.freeze({
    bookId: input.bookId,
    periodStartDateInclusive: input.periodStartDateInclusive,
    periodEndDateExclusive: input.periodEndDateExclusive,
    asOfDate: input.asOfDate,
    rows: Object.freeze(output),
  });
}

/** Calculates actual-minus-standard cost variance using exact minor-unit BigInt arithmetic. */
export function calculateCostVariance(input: CostVarianceInput): CostVariance {
  if (!(input.standardCost instanceof MajikMoney) || !(input.actualCost instanceof MajikMoney) ||
      input.standardCost.currency.code !== input.actualCost.currency.code ||
      input.standardCost.toMinorBigInt() < 0n || input.actualCost.toMinorBigInt() < 0n) {
    throw new SubledgerValidationError([issue("cost", "Standard and actual cost must be non-negative MajikMoney amounts in the same currency.")]);
  }
  return Object.freeze({
    currencyCode: input.actualCost.currency.code,
    standardCostMinorUnits: input.standardCost.toMinorBigInt().toString(),
    actualCostMinorUnits: input.actualCost.toMinorBigInt().toString(),
    varianceMinorUnits: (input.actualCost.toMinorBigInt() - input.standardCost.toMinorBigInt()).toString(),
    standardCostProvenance: Object.freeze({ ...input.standardCostProvenance }),
  });
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

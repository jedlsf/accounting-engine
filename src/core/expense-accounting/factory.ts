import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import type { ExpenseSchedule, ExpenseScheduleInput, ExpenseRecognitionEvent, ExpenseScheduleLine } from "./types.js";

/** Maximum number of planned periods in one expense schedule. */
export const MAX_EXPENSE_SCHEDULE_LINES = 2_000;

/**
 * Creates an exact prepaid/accrual schedule from caller-approved amounts and policy metadata.
 *
 * Schedule amounts must equal the total amount. The module does not calculate accruals,
 * infer tax treatment, select amortization methods, or decide whether an item qualifies.
 */
export function createExpenseSchedule(input: ExpenseScheduleInput): ExpenseSchedule {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.sourceReference, 256) ||
      !isNonEmptyString(input.controlAccountId, 256) || !isNonEmptyString(input.expenseAccountId, 256)) {
    issues.push(issue("id", "Schedule, source, control-account, and expense-account references are required."));
  }
  if (input.controlAccountId === input.expenseAccountId) issues.push(issue("expenseAccountId", "Control and expense accounts must be distinct."));
  if (input.kind !== "prepaid" && input.kind !== "accrual") issues.push(issue("kind", "Schedule kind must be prepaid or accrual."));
  if (!isNonEmptyString(input.policy.id, 128) || !isPositiveSafeInteger(input.policy.version)) issues.push(issue("policy", "Exact positive policy version is required."));
  if (input.lines.length === 0 || input.lines.length > MAX_EXPENSE_SCHEDULE_LINES) issues.push(issue("lines", "Expense schedule must contain a bounded, non-empty line collection."));
  if (!(input.totalAmount instanceof MajikMoney) || input.totalAmount.toMinorBigInt() <= 0n) issues.push(issue("totalAmount", "Total amount must be positive MajikMoney."));
  validateProvenance(input.provenance, "provenance", issues);
  let totalMinor = 0n;
  let priorDate = "";
  const seen = new Set<string>();
  const lines: ExpenseScheduleLine[] = [];
  for (const [index, line] of input.lines.entries()) {
    if (!isNonEmptyString(line.id, 256) || seen.has(line.id)) issues.push(issue(`lines[${index}].id`, "Expense schedule line identifiers must be non-empty and unique."));
    seen.add(line.id);
    if (!isValidAccountingDate(line.accountingDate) || (priorDate !== "" && line.accountingDate < priorDate)) issues.push(issue(`lines[${index}].accountingDate`, "Expense recognition dates must be valid and ordered."));
    priorDate = line.accountingDate;
    if (!(line.plannedAmount instanceof MajikMoney) || !(input.totalAmount instanceof MajikMoney) ||
        line.plannedAmount.currency.code !== input.totalAmount.currency.code || line.plannedAmount.toMinorBigInt() <= 0n) {
      issues.push(issue(`lines[${index}].plannedAmount`, "Planned expense amounts must be positive MajikMoney in the total currency."));
    } else totalMinor += line.plannedAmount.toMinorBigInt();
    lines.push(Object.freeze({
      id: line.id,
      accountingPeriodId: line.accountingPeriodId,
      accountingDate: line.accountingDate,
      plannedAmount: line.plannedAmount instanceof MajikMoney ? cloneSubledgerMoney(line.plannedAmount) : line.plannedAmount,
      recognizedAmount: MajikMoney.fromMinor("0", line.plannedAmount.currency.code),
      journalLinks: Object.freeze([]),
    }));
  }
  if (input.totalAmount instanceof MajikMoney && totalMinor !== input.totalAmount.toMinorBigInt()) issues.push(issue("lines", "Planned expense recognition must sum exactly to the schedule total."));
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  for (const line of lines) Object.freeze(line.recognizedAmount);
  return Object.freeze({
    ...input,
    totalAmount: cloneSubledgerMoney(input.totalAmount),
    policy: Object.freeze({ ...input.policy }),
    lines: Object.freeze(lines),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

/** Records a posted expense recognition amount as a new immutable schedule snapshot. */
export function recordExpenseRecognition(
  schedule: ExpenseSchedule,
  input: ExpenseRecognitionEvent,
): ExpenseSchedule {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.eventId, 256)) issues.push(issue("eventId", "Expense recognition event identifier is required."));
  validateProvenance(input.provenance, "provenance", issues);
  if (input.journalLink.domain !== "expense-accounting" || input.journalLink.bookId !== schedule.bookId ||
      input.journalLink.entityId !== schedule.entityId || input.journalLink.accountingBasisId !== schedule.accountingBasisId ||
      input.journalLink.accountId !== schedule.expenseAccountId || input.journalLink.side !== "debit") {
    issues.push(issue("journalLink", "Expense recognition link must debit the selected expense account in the same book/entity/basis."));
  }
  if (!(input.amount instanceof MajikMoney) || input.amount.currency.code !== schedule.totalAmount.currency.code ||
      input.journalLink.amount.toMinorBigInt() !== input.amount.toMinorBigInt() || input.journalLink.amount.currency.code !== input.amount.currency.code || input.amount.toMinorBigInt() <= 0n) {
    issues.push(issue("amount", "Recognized amount and posted journal link must match in positive schedule currency."));
  }
  const index = schedule.lines.findIndex((line) => line.id === input.scheduleLineId);
  const line = schedule.lines[index];
  if (index < 0 || line === undefined) issues.push(issue("scheduleLineId", "Expense schedule line was not found."));
  if (schedule.lines.some((entry) => entry.journalLinks.some((link) => link.provenance.eventId === input.eventId))) {
    issues.push(issue("eventId", "Expense recognition event identifier is already recorded."));
  }
  if (input.eventId !== input.journalLink.provenance.eventId || input.provenance.eventId !== input.eventId || input.provenance.sourceFingerprint !== input.journalLink.provenance.sourceFingerprint) issues.push(issue("eventId", "Expense event and journal link must retain the same event identity and source fingerprint."));
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  if (line === undefined) throw new SubledgerValidationError([issue("scheduleLineId", "Expense schedule line was not found.")]);
  const recognized = line.recognizedAmount.toMinorBigInt() + input.amount.toMinorBigInt();
  if (recognized > line.plannedAmount.toMinorBigInt()) throw new SubledgerValidationError([issue("amount", "Expense recognition cannot exceed the planned amount for the selected period.")]);
  const lines = schedule.lines.map((entry, lineIndex) => lineIndex !== index ? entry : Object.freeze({
    ...entry,
    recognizedAmount: MajikMoney.fromMinor(recognized.toString(), entry.plannedAmount.currency.code),
    journalLinks: Object.freeze([...entry.journalLinks, input.journalLink]),
  }));
  const updated = lines[index];
  if (updated !== undefined) Object.freeze(updated.recognizedAmount);
  return Object.freeze({ ...schedule, lines: Object.freeze(lines), version: schedule.version + 1 });
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import type { RevenueRecognitionSchedule, RevenueRecognitionScheduleInput, RevenueRecognitionEvent, RevenueRecognitionScheduleLine } from "./types.js";

/** Maximum number of planned revenue recognition periods in one schedule. */
export const MAX_REVENUE_RECOGNITION_LINES = 2_000;

/**
 * Creates a complete, immutable revenue recognition schedule from caller-selected policy inputs.
 *
 * Planned amounts must sum exactly to transaction price. The engine does not interpret
 * performance obligations, choose recognition patterns, or decide when revenue is earned.
 */
export function createRevenueRecognitionSchedule(input: RevenueRecognitionScheduleInput): RevenueRecognitionSchedule {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.contractReference, 256) || !isNonEmptyString(input.deferredRevenueControlAccountId, 256)) issues.push(issue("id", "Schedule, contract, and deferred-revenue control-account references are required."));
  if (!isNonEmptyString(input.policy.id, 128) || !isPositiveSafeInteger(input.policy.version)) issues.push(issue("policy", "Exact positive recognition policy version is required."));
  if (input.lines.length === 0 || input.lines.length > MAX_REVENUE_RECOGNITION_LINES) issues.push(issue("lines", "Recognition schedule must contain a bounded, non-empty line collection."));
  if (!(input.transactionPrice instanceof MajikMoney) || input.transactionPrice.toMinorBigInt() <= 0n) issues.push(issue("transactionPrice", "Transaction price must be positive MajikMoney."));
  validateProvenance(input.provenance, "provenance", issues);
  let plannedMinor = 0n;
  const seen = new Set<string>();
  let priorDate = "";
  const lines: RevenueRecognitionScheduleLine[] = [];
  for (const [index, line] of input.lines.entries()) {
    if (!isNonEmptyString(line.id, 256) || seen.has(line.id)) issues.push(issue(`lines[${index}].id`, "Recognition line identifiers must be non-empty and unique."));
    seen.add(line.id);
    if (!isValidAccountingDate(line.accountingDate) || (priorDate !== "" && line.accountingDate < priorDate)) issues.push(issue(`lines[${index}].accountingDate`, "Recognition dates must be valid and ordered."));
    priorDate = line.accountingDate;
    if (!(line.plannedAmount instanceof MajikMoney) || !(input.transactionPrice instanceof MajikMoney) ||
        line.plannedAmount.currency.code !== input.transactionPrice.currency.code || line.plannedAmount.toMinorBigInt() <= 0n) {
      issues.push(issue(`lines[${index}].plannedAmount`, "Planned recognition amounts must be positive MajikMoney in the transaction-price currency."));
    } else plannedMinor += line.plannedAmount.toMinorBigInt();
    lines.push(Object.freeze({
      id: line.id, accountingPeriodId: line.accountingPeriodId, accountingDate: line.accountingDate,
      plannedAmount: line.plannedAmount instanceof MajikMoney ? cloneSubledgerMoney(line.plannedAmount) : line.plannedAmount,
      recognizedAmount: MajikMoney.fromMinor("0", line.plannedAmount.currency.code),
      journalLinks: Object.freeze([]),
    }));
  }
  if (input.transactionPrice instanceof MajikMoney && plannedMinor !== input.transactionPrice.toMinorBigInt()) issues.push(issue("lines", "Planned revenue recognition amounts must sum exactly to the transaction price."));
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  for (const line of lines) Object.freeze(line.recognizedAmount);
  return Object.freeze({
    id: input.id.trim(), bookId: input.bookId, entityId: input.entityId, accountingBasisId: input.accountingBasisId,
    contractReference: input.contractReference.trim(), deferredRevenueControlAccountId: input.deferredRevenueControlAccountId,
    transactionPrice: cloneSubledgerMoney(input.transactionPrice),
    policy: Object.freeze({ ...input.policy, ...(input.policy.frameworkProfileReference === undefined ? {} : { frameworkProfileReference: Object.freeze({ ...input.policy.frameworkProfileReference }) }) }),
    lines: Object.freeze(lines),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

/** Records an already-posted revenue recognition amount as a new immutable schedule snapshot. */
export function recordRevenueRecognition(
  schedule: RevenueRecognitionSchedule,
  input: RevenueRecognitionEvent,
): RevenueRecognitionSchedule {
  if (!isNonEmptyString(input.eventId, 256)) throw new SubledgerValidationError([issue("eventId", "Recognition event identifier is required.")]);
  const eventProvenanceIssues: AccountingValidationIssue[] = [];
  validateProvenance(input.provenance, "provenance", eventProvenanceIssues);
  if (input.provenance.eventId !== input.eventId || input.provenance.sourceFingerprint !== input.journalLink.provenance.sourceFingerprint) eventProvenanceIssues.push(issue("provenance", "Recognition event and journal link must retain the same source event and fingerprint."));
  if (eventProvenanceIssues.length > 0) throw new SubledgerValidationError(eventProvenanceIssues);
  const index = schedule.lines.findIndex((line) => line.id === input.scheduleLineId);
  const line = schedule.lines[index];
  if (index < 0 || line === undefined) throw new SubledgerValidationError([issue("scheduleLineId", "Recognition schedule line was not found.")]);
  if (input.journalLink.domain !== "revenue-recognition" || input.journalLink.bookId !== schedule.bookId ||
      input.journalLink.entityId !== schedule.entityId || input.journalLink.accountingBasisId !== schedule.accountingBasisId) {
    throw new SubledgerValidationError([issue("journalLink", "Journal link must match the selected revenue-recognition domain and accounting context.")]);
  }
  if (!(input.amount instanceof MajikMoney) || input.amount.currency.code !== schedule.transactionPrice.currency.code ||
      input.eventId !== input.journalLink.provenance.eventId || input.journalLink.amount.toMinorBigInt() !== input.amount.toMinorBigInt() || input.journalLink.amount.currency.code !== input.amount.currency.code || input.amount.toMinorBigInt() <= 0n) {
    throw new SubledgerValidationError([issue("amount", "Recognition amount and posted journal link must match in positive transaction-price currency.")]);
  }
  const provenanceIssues: AccountingValidationIssue[] = [];
  validateProvenance(input.provenance, "provenance", provenanceIssues);
  if (provenanceIssues.length > 0) throw new SubledgerValidationError(provenanceIssues);
  if (schedule.lines.some((entry) => entry.journalLinks.some((link) => link.provenance.eventId === input.eventId))) {
    throw new SubledgerValidationError([issue("eventId", "Recognition event identifier is already recorded.")]);
  }
  const recognized = line.recognizedAmount.toMinorBigInt() + input.amount.toMinorBigInt();
  if (recognized > line.plannedAmount.toMinorBigInt()) throw new SubledgerValidationError([issue("amount", "Recognized revenue cannot exceed the planned amount for the selected period.")]);
  const lines = schedule.lines.map((entry, lineIndex) => lineIndex !== index ? entry : Object.freeze({
    ...entry, recognizedAmount: MajikMoney.fromMinor(recognized.toString(), entry.plannedAmount.currency.code),
    journalLinks: Object.freeze([...entry.journalLinks, input.journalLink]),
  }));
  const updated = lines[index];
  if (updated !== undefined) Object.freeze(updated.recognizedAmount);
  return Object.freeze({ ...schedule, lines: Object.freeze(lines), version: schedule.version + 1 });
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

import { isValidAccountingDate } from "../common/validation.js";
import { AccountingPeriodPostingError } from "./errors.js";
import type { PeriodPostingPolicyInput } from "./types.js";

/**
 * Enforces a period posting gate. Invoke this inside the persistence transaction
 * that commits the journal batch; application-level preflight is not sufficient.
 *
 * Missing controls preserve legacy posting behavior and provide no close guarantee.
 */
export function assertJournalPostingAllowed(input: PeriodPostingPolicyInput): void {
  const journal = input.journal;
  const control = input.control;
  if (control === undefined) return;
  if (control.bookId !== journal.bookId || control.period.id !== journal.accountingPeriodId) {
    blocked("Period control does not match the journal's book and period.", journal.id);
  }
  if (control.status === "closed") {
    blocked("A hard-closed period rejects every new posting.", journal.id);
  }
  const normalCutoffPassed = control.cutoffs.normalPostingCutoffAt !== undefined &&
    Date.parse(input.occurredAt) > Date.parse(control.cutoffs.normalPostingCutoffAt);
  const adjustment = journal.journalType === "adjusting" || journal.journalType === "reversal";

  if (journal.journalType === "closing") {
    const checklist = input.closeChecklist;
    if (control.status !== "soft-closed" || !checklist || checklist.status !== "approved" ||
        checklist.bookId !== journal.bookId || checklist.periodId !== journal.accountingPeriodId) {
      blocked("Closing journals require soft close and an approved checklist for this exact book and period.", journal.id);
    }
    const approvalEvent = checklist.events[checklist.events.length - 1];
    if (!approvalEvent || approvalEvent.type !== "approved" || Date.parse(approvalEvent.occurredAt) > Date.parse(input.occurredAt)) {
      blocked("Close checklist must reach approved state before the closing journal is posted.", journal.id);
    }
    return;
  }

  if (control.status === "soft-closed" && !adjustment) {
    blocked("Only specifically authorized adjusting and reversal journals may post during soft close.", journal.id);
  }
  if ((control.status === "soft-closed" || normalCutoffPassed) && adjustment) {
    const authorization = input.adjustmentAuthorization;
    if (!authorization || authorization.status !== "approved" ||
        authorization.bookId !== journal.bookId || authorization.periodId !== journal.accountingPeriodId ||
        !authorization.journalIds.includes(journal.id)) {
      blocked("An approved period authorization must name this exact journal and period.", journal.id);
    }
    const approvalEvent = authorization.events[authorization.events.length - 1];
    if (!approvalEvent || approvalEvent.type !== "approved" || Date.parse(approvalEvent.occurredAt) > Date.parse(input.occurredAt)) {
      blocked("Adjustment authorization must be approved before the journal posting request.", journal.id);
    }
    if (authorization.kind === "late-entry" &&
        (authorization.sourceAccountingDate === undefined || authorization.sourcePeriodId === undefined ||
         !validateLateEntryDates({
           sourceAccountingDate: authorization.sourceAccountingDate,
           targetAccountingDate: String(input.journal.accountingPeriodId) === "" ? "" : String((input.journal as { accountingDate?: string }).accountingDate ?? ""),
           periodStartDate: control.period.startDateInclusive,
           periodEndDateExclusive: control.period.endDateExclusive,
         }))) {
      blocked("Late-entry authorization must preserve a valid earlier source date and target date within this period.", journal.id);
    }
  }
  if (normalCutoffPassed && !adjustment) blocked("Normal posting cutoff has passed.", journal.id);
  if (adjustment && control.cutoffs.adjustmentCutoffAt !== undefined &&
      Date.parse(input.occurredAt) > Date.parse(control.cutoffs.adjustmentCutoffAt)) {
    blocked("Adjustment posting cutoff has passed.", journal.id);
  }
}

/** Checks that a late-entry source date predates a target date within the posting period. */
export function validateLateEntryDates(input: {
  readonly sourceAccountingDate: string;
  readonly targetAccountingDate: string;
  readonly periodStartDate: string;
  readonly periodEndDateExclusive: string;
}): boolean {
  return isValidAccountingDate(input.sourceAccountingDate) &&
    isValidAccountingDate(input.targetAccountingDate) &&
    isValidAccountingDate(input.periodStartDate) &&
    isValidAccountingDate(input.periodEndDateExclusive) &&
    input.sourceAccountingDate < input.targetAccountingDate &&
    input.targetAccountingDate >= input.periodStartDate &&
    input.targetAccountingDate < input.periodEndDateExclusive;
}

function blocked(message: string, journalId: string): never {
  throw new AccountingPeriodPostingError(message, { journalId });
}

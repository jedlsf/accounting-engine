import { cloneAndFreeze } from "../common/immutable.js";
import { isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingDate } from "../common/types.js";
import { AccountingPeriodTransitionError, AccountingPeriodValidationError } from "./errors.js";
import { MAX_RECURRING_OCCURRENCES_PER_REQUEST } from "./types.js";
import type { RecurringJournalOccurrence, RecurringJournalSchedule, RecurringJournalScheduleEvent } from "./types.js";

/** Generates deterministic, bounded candidate dates without creating or posting journals. */
export function listRecurringJournalOccurrences(
  schedule: RecurringJournalSchedule,
  input: { readonly fromDateInclusive: string; readonly toDateExclusive: string; readonly limit?: number },
): readonly RecurringJournalOccurrence[] {
  if (schedule.status !== "active") return Object.freeze([]);
  const limit = input.limit ?? MAX_RECURRING_OCCURRENCES_PER_REQUEST;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_RECURRING_OCCURRENCES_PER_REQUEST) {
    failValidation("Occurrence limit must be between 1 and " + MAX_RECURRING_OCCURRENCES_PER_REQUEST + ".", "limit");
  }
  if (!isValidAccountingDate(input.fromDateInclusive) || !isValidAccountingDate(input.toDateExclusive) ||
      input.toDateExclusive <= input.fromDateInclusive) {
    failValidation("A valid inclusive start and later exclusive end date are required.", "range");
  }
  const end = schedule.endDateExclusive !== undefined && schedule.endDateExclusive < input.toDateExclusive
    ? schedule.endDateExclusive
    : input.toDateExclusive;
  if (end <= schedule.startDate || end <= input.fromDateInclusive) return Object.freeze([]);

  const occurrences: RecurringJournalOccurrence[] = [];
  let index = 0;
  let candidate: string = schedule.startDate;
  let iterations = 0;
  for (; candidate < end && iterations < 200_000; iterations += 1) {
    if (candidate >= input.fromDateInclusive) {
      if (occurrences.length >= limit) failValidation("Occurrence result exceeds the configured limit; narrow the date range.", "limit");
      occurrences.push(Object.freeze({
        scheduleId: schedule.id,
        occurrenceKey: String(schedule.id) + ":" + candidate,
        accountingDate: candidate as AccountingDate,
      }));
    }
    const next = nextDate(schedule, index + 1);
    if (!next) {
      candidate = "";
      break;
    }
    index = next.index;
    candidate = next.date;
  }
  if (candidate !== "" && candidate < end && iterations >= 200_000) failValidation("Occurrence generation exceeded its iteration bound.", "schedule");
  return Object.freeze(occurrences);
}

/** Pauses an active schedule. */
export function pauseRecurringJournalSchedule(schedule: RecurringJournalSchedule, command: ScheduleCommand): RecurringJournalSchedule {
  return transition(schedule, "active", "paused", "paused", command);
}
/** Resumes a paused schedule. */
export function resumeRecurringJournalSchedule(schedule: RecurringJournalSchedule, command: ScheduleCommand): RecurringJournalSchedule {
  return transition(schedule, "paused", "active", "resumed", command);
}
/** Completes a schedule permanently. */
export function completeRecurringJournalSchedule(schedule: RecurringJournalSchedule, command: ScheduleCommand): RecurringJournalSchedule {
  return transition(schedule, "active", "completed", "completed", command);
}

type ScheduleCommand = { readonly actor: RecurringJournalSchedule["audit"]["createdBy"]; readonly occurredAt: string; readonly reason?: string };

function transition(schedule: RecurringJournalSchedule, expected: RecurringJournalSchedule["status"], status: RecurringJournalSchedule["status"], type: RecurringJournalScheduleEvent["type"], command: ScheduleCommand): RecurringJournalSchedule {
  if (schedule.status !== expected) throw new AccountingPeriodTransitionError("Recurring schedule is not in the required state.", { scheduleId: schedule.id, status: schedule.status });
  if (!command.actor.id.trim() || !isValidAccountingInstant(command.occurredAt)) failValidation("A valid actor and RFC 3339 timestamp are required.", "command");
  const previous = schedule.events[schedule.events.length - 1];
  if (previous && Date.parse(command.occurredAt) < Date.parse(previous.occurredAt)) throw new AccountingPeriodTransitionError("Schedule events must be chronological.", { scheduleId: schedule.id });
  const event: RecurringJournalScheduleEvent = {
    type,
    occurredAt: command.occurredAt as RecurringJournalScheduleEvent["occurredAt"],
    actor: command.actor,
    ...(command.reason === undefined ? {} : { reason: command.reason }),
  };
  return cloneAndFreeze({ ...schedule, status, version: schedule.version + 1, events: [...schedule.events, event] });
}

function nextDate(schedule: RecurringJournalSchedule, requestedIndex: number): { readonly date: string; readonly index: number } | undefined {
  const base = parseDate(schedule.startDate);
  if (schedule.frequency === "daily") {
    return { date: formatDate(addDays(base, requestedIndex * schedule.interval)), index: requestedIndex };
  }
  if (schedule.frequency === "weekly") {
    return { date: formatDate(addDays(base, requestedIndex * schedule.interval * 7)), index: requestedIndex };
  }
  const months = schedule.frequency === "monthly" ? schedule.interval
    : schedule.frequency === "quarterly" ? schedule.interval * 3
      : schedule.interval * 12;
  let candidateIndex = requestedIndex;
  for (let attempts = 0; attempts < 10_000; attempts += 1) {
    const monthIndex = base.year * 12 + base.month - 1 + candidateIndex * months;
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex % 12 + 1;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = base.day <= lastDay ? base.day
      : schedule.monthEndPolicy === "clamp-to-last-day" ? lastDay : 0;
    if (day > 0) return { date: formatDate({ year, month, day }), index: candidateIndex };
    candidateIndex += 1;
  }
  return undefined;
}

interface DateParts { readonly year: number; readonly month: number; readonly day: number }
function parseDate(value: string): DateParts {
  const parts = value.split("-").map(Number);
  return { year: parts[0] ?? 0, month: parts[1] ?? 0, day: parts[2] ?? 0 };
}
function addDays(date: DateParts, count: number): DateParts {
  const value = new Date(Date.UTC(date.year, date.month - 1, date.day + count));
  return { year: value.getUTCFullYear(), month: value.getUTCMonth() + 1, day: value.getUTCDate() };
}
function formatDate(date: DateParts): string {
  return String(date.year).padStart(4, "0") + "-" + String(date.month).padStart(2, "0") + "-" + String(date.day).padStart(2, "0");
}
function failValidation(message: string, path: string): never {
  throw new AccountingPeriodValidationError(message, [{ code: "invalid-format", path, message }]);
}

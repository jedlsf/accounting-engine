import { parseAccountingInstant } from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { validateAccountingPeriodReference } from "../accounting-foundations/validation.js";
import { AccountingPeriodValidationError } from "./errors.js";
import { validateAccountingPeriodControl, validatePeriodAdjustmentAuthorization, validatePeriodCloseChecklist, validateRecurringJournalSchedule } from "./validation.js";
import type {
  AccountingPeriodControl,
  AccountingPeriodControlId,
  AccountingPeriodCutoffPolicy,
  AccountingPeriodLifecycleEvent,
  PeriodAdjustmentAuthorization,
  PeriodAdjustmentAuthorizationInput,
  PeriodCloseChecklist,
  PeriodCloseChecklistInput,
  RecurringJournalSchedule,
  RecurringJournalScheduleInput,
} from "./types.js";

/** Creates an initial open control for an immutable foundation period. */
export function createAccountingPeriodControl(input: {
  readonly id: AccountingPeriodControlId;
  readonly period: AccountingPeriodControl["period"];
  readonly cutoffs?: AccountingPeriodCutoffPolicy;
  readonly audit: AccountingPeriodControl["audit"];
}): AccountingPeriodControl {
  const createdAt = parseAccountingInstant(input.audit.createdAt);
  const event: AccountingPeriodLifecycleEvent = {
    type: "created",
    toStatus: "open",
    occurredAt: createdAt,
    actor: input.audit.createdBy,
  };
  const control: AccountingPeriodControl = {
    id: input.id,
    bookId: input.period.bookId,
    period: input.period,
    status: "open",
    cutoffs: Object.freeze({ ...(input.cutoffs ?? {}) }),
    version: 1,
    audit: input.audit,
    events: Object.freeze([event]),
  };
  const issues = [
    ...validateAccountingPeriodReference(input.period),
    ...validateAccountingPeriodControl(control),
    ...(!isAccountingIdentifier(input.id) ? [{ code: "invalid-format" as const, path: "id", message: "Control ID is malformed." }] : []),
  ];
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid period control.", issues);
  return cloneAndFreeze(control);
}

/** Creates a checklist with pending tasks and no approvals. */
export function createPeriodCloseChecklist(input: PeriodCloseChecklistInput): PeriodCloseChecklist {
  const checklist: PeriodCloseChecklist = {
    ...input,
    items: input.items.map((item) => ({ ...item, status: "pending" })),
    status: "open",
    approvals: [],
    version: 1,
    events: [{ type: "created", occurredAt: input.audit.createdAt, actor: input.audit.createdBy }],
  };
  const issues = validatePeriodCloseChecklist(checklist);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid close checklist.", issues);
  return cloneAndFreeze(checklist);
}

/** Creates a pending authorization for a named set of journal IDs. */
export function createPeriodAdjustmentAuthorization(input: PeriodAdjustmentAuthorizationInput): PeriodAdjustmentAuthorization {
  const authorization: PeriodAdjustmentAuthorization = {
    ...input,
    status: "pending",
    version: 1,
    events: [{ type: "created", occurredAt: input.audit.createdAt, actor: input.audit.createdBy, reason: input.reason }],
  };
  const issues = validatePeriodAdjustmentAuthorization(authorization);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid adjustment authorization.", issues);
  return cloneAndFreeze(authorization);
}

/** Creates an active recurring schedule referring to an application-owned journal template. */
export function createRecurringJournalSchedule(input: RecurringJournalScheduleInput): RecurringJournalSchedule {
  const schedule: RecurringJournalSchedule = {
    ...input,
    status: "active",
    version: 1,
    events: [{ type: "created", occurredAt: input.audit.createdAt, actor: input.audit.createdBy }],
  };
  const issues = validateRecurringJournalSchedule(schedule);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid recurring schedule.", issues);
  return cloneAndFreeze(schedule);
}

import { isAccountingIdentifier } from "../common/identifiers.js";
import { isValidAccountingDate, isValidAccountingInstant, validateAuditMetadata } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AccountingPeriodControl, PeriodAdjustmentAuthorization, PeriodCloseChecklist, RecurringJournalSchedule } from "./types.js";
import { validateAccountingPeriodReference } from "../accounting-foundations/validation.js";

/** Validates a period-control snapshot and its cutoff/event invariants. */
export function validateAccountingPeriodControl(control: AccountingPeriodControl): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(control.id)) add(issues, "invalid-format", "id", "Control identifier is malformed.");
  if (!isAccountingIdentifier(control.bookId) || control.period.bookId !== control.bookId) add(issues, "inconsistent", "bookId", "Control and foundation period must belong to the same book.");
  if (!isAccountingIdentifier(control.period.id)) add(issues, "invalid-format", "period.id", "Foundation period identifier is malformed.");
  issues.push(...validateAccountingPeriodReference(control.period).map((entry) => ({ ...entry, path: "period." + entry.path })));
  if (!Number.isSafeInteger(control.version) || control.version < 1) add(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  if (!["open", "soft-closed", "closed"].includes(control.status)) add(issues, "unsupported-value", "status", "Unsupported period status.");
  checkInstant(control.cutoffs.normalPostingCutoffAt, "cutoffs.normalPostingCutoffAt", issues);
  checkInstant(control.cutoffs.adjustmentCutoffAt, "cutoffs.adjustmentCutoffAt", issues);
  if (control.cutoffs.normalPostingCutoffAt && control.cutoffs.adjustmentCutoffAt &&
      Date.parse(control.cutoffs.adjustmentCutoffAt) < Date.parse(control.cutoffs.normalPostingCutoffAt)) {
    add(issues, "inconsistent", "cutoffs.adjustmentCutoffAt", "Adjustment cutoff cannot precede normal posting cutoff.");
  }
  if (control.events.length !== control.version || control.events[0]?.type !== "created" || control.events[0]?.toStatus !== "open") {
    add(issues, "inconsistent", "events", "Period control must start with its creation event and version must equal event count.");
  }
  issues.push(...validateAuditMetadata(control.audit, "audit"));
  checkChronology(control.events.map((event) => event.occurredAt), "events", issues);
  const expectedStates: Array<"open" | "soft-closed" | "closed"> = ["open"];
  for (let index = 1; index < control.events.length; index += 1) {
    const event = control.events[index];
    const previous = expectedStates[expectedStates.length - 1];
    if (!event || !previous) continue;
    const valid = event.type === "soft-closed" && previous === "open" && event.fromStatus === "open" && event.toStatus === "soft-closed"
      || event.type === "closed" && previous === "soft-closed" && event.fromStatus === "soft-closed" && event.toStatus === "closed"
      || event.type === "reopened" && (previous === "soft-closed" || previous === "closed") && event.fromStatus === previous && event.toStatus === "open";
    if (!valid) add(issues, "inconsistent", "events[" + index + "]", "Period lifecycle event is not a valid transition from its preceding state.");
    expectedStates.push(event.toStatus);
  }
  if (expectedStates[expectedStates.length - 1] !== control.status) add(issues, "inconsistent", "status", "Current status must match the latest lifecycle state.");
  return Object.freeze(issues);
}

/** Validates close checklist tasks, evidence, approval uniqueness, and versions. */
export function validatePeriodCloseChecklist(checklist: PeriodCloseChecklist): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(checklist.id) || !isAccountingIdentifier(checklist.bookId) || !isAccountingIdentifier(checklist.periodId)) {
    add(issues, "invalid-format", "id", "Checklist, book, and period identifiers must be valid.");
  }
  if (!Number.isSafeInteger(checklist.version) || checklist.version < 1 || checklist.version !== checklist.events.length) {
    add(issues, "out-of-range", "version", "Checklist version must be a positive integer equal to the event count.");
  }
  if (!Number.isSafeInteger(checklist.minimumApprovals) || checklist.minimumApprovals < 1 || checklist.minimumApprovals > 10) {
    add(issues, "out-of-range", "minimumApprovals", "Minimum approvals must be between 1 and 10.");
  }
  if (checklist.items.length < 1 || checklist.items.length > 100) add(issues, "resource-limit", "items", "Checklist must contain between 1 and 100 tasks.");
  const seen = new Set<string>();
  checklist.items.forEach((item, index) => {
    const prefix = "items[" + index + "]";
    if (!item.id.trim() || item.id.length > 128) add(issues, "invalid-format", prefix + ".id", "Task ID is required and must not exceed 128 characters.");
    if (seen.has(item.id)) add(issues, "duplicate", prefix + ".id", "Task IDs must be unique.");
    seen.add(item.id);
    if (!item.description.trim() || item.description.length > 512) add(issues, "required", prefix + ".description", "Task description is required and must not exceed 512 characters.");
    if (item.status === "completed" && (!item.evidence || item.evidence.length === 0)) add(issues, "required", prefix + ".evidence", "Completed task requires evidence.");
    if (item.status === "waived" && !item.waiverReason?.trim()) add(issues, "required", prefix + ".waiverReason", "Waived task requires a reason.");
  });
  const approvers = new Set(checklist.approvals.map((approval) => approval.actor.kind + ":" + approval.actor.id));
  if (approvers.size !== checklist.approvals.length) add(issues, "duplicate", "approvals", "Each actor may approve only once.");
  checkChronology(checklist.events.map((event) => event.occurredAt), "events", issues);
  issues.push(...validateAuditMetadata(checklist.audit, "audit"));
  const last = checklist.events[checklist.events.length - 1];
  if (checklist.status === "approved" && (checklist.approvals.length < checklist.minimumApprovals || last?.type !== "approved")) {
    add(issues, "inconsistent", "status", "Approved checklist requires the approval threshold and a final approval event.");
  }
  if (checklist.status === "rejected" && last?.type !== "rejected") add(issues, "inconsistent", "status", "Rejected checklist requires a final rejection event.");
  if (checklist.status === "open" && checklist.events.some((event) => event.type === "submitted" || event.type === "approved" || event.type === "rejected")) {
    add(issues, "inconsistent", "status", "An open checklist cannot contain submitted or decision events.");
  }
  return Object.freeze(issues);
}

/** Validates an adjustment authorization's journal scope and decision history. */
export function validatePeriodAdjustmentAuthorization(authorization: PeriodAdjustmentAuthorization): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(authorization.id) || !isAccountingIdentifier(authorization.bookId) || !isAccountingIdentifier(authorization.periodId)) {
    add(issues, "invalid-format", "id", "Authorization, book, and period identifiers must be valid.");
  }
  if (authorization.journalIds.length < 1 || authorization.journalIds.length > 100) add(issues, "resource-limit", "journalIds", "Authorization must identify between 1 and 100 journals.");
  if (new Set(authorization.journalIds).size !== authorization.journalIds.length) add(issues, "duplicate", "journalIds", "Authorized journal IDs must be unique.");
  if (!authorization.reason.trim() || authorization.reason.length > 2_000) add(issues, "required", "reason", "Reason is required and must not exceed 2,000 characters.");
  if (!["accrual", "deferral", "correction", "late-entry", "manual", "reversal", "closing"].includes(authorization.kind)) add(issues, "unsupported-value", "kind", "Unsupported adjustment kind.");
  if (authorization.evidence.length > 20) add(issues, "resource-limit", "evidence", "At most 20 evidence references are allowed.");
  if (authorization.version !== authorization.events.length || authorization.version < 1) add(issues, "inconsistent", "version", "Authorization version must equal the event count.");
  checkChronology(authorization.events.map((event) => event.occurredAt), "events", issues);
  issues.push(...validateAuditMetadata(authorization.audit, "audit"));
  if (authorization.sourceAccountingDate !== undefined && !isValidAccountingDate(authorization.sourceAccountingDate)) {
    add(issues, "invalid-format", "sourceAccountingDate", "Source accounting date must be a valid accounting date.");
  }
  if (authorization.kind === "late-entry" && (authorization.sourceAccountingDate === undefined || authorization.sourcePeriodId === undefined)) {
    add(issues, "required", "sourceAccountingDate", "Late-entry authorization requires the original accounting date and source period.");
  }
  const last = authorization.events[authorization.events.length - 1];
  if (authorization.status === "approved" && last?.type !== "approved") add(issues, "inconsistent", "status", "Approved status requires an approval event.");
  if (authorization.status === "rejected" && last?.type !== "rejected") add(issues, "inconsistent", "status", "Rejected status requires a rejection event.");
  if (authorization.status === "pending" && last?.type !== "created") add(issues, "inconsistent", "status", "Pending status must end with the creation event.");
  return Object.freeze(issues);
}

/** Validates recurrence configuration and event/version consistency. */
export function validateRecurringJournalSchedule(schedule: RecurringJournalSchedule): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(schedule.id) || !isAccountingIdentifier(schedule.bookId)) add(issues, "invalid-format", "id", "Schedule and book IDs must be valid.");
  if (!schedule.templateReference.trim() || schedule.templateReference.length > 512) add(issues, "required", "templateReference", "Template reference is required and must not exceed 512 characters.");
  if (!["daily", "weekly", "monthly", "quarterly", "annually"].includes(schedule.frequency)) add(issues, "unsupported-value", "frequency", "Unsupported recurrence frequency.");
  if (!Number.isSafeInteger(schedule.interval) || schedule.interval < 1 || schedule.interval > 366) add(issues, "out-of-range", "interval", "Interval must be between 1 and 366.");
  if (!isValidAccountingDate(schedule.startDate)) add(issues, "invalid-format", "startDate", "Start date must be a valid accounting date.");
  if (schedule.endDateExclusive !== undefined && (!isValidAccountingDate(schedule.endDateExclusive) || schedule.endDateExclusive <= schedule.startDate)) {
    add(issues, "out-of-range", "endDateExclusive", "Exclusive end date must be valid and after the start date.");
  }
  if (schedule.version !== schedule.events.length || schedule.version < 1) add(issues, "inconsistent", "version", "Schedule version must equal its event count.");
  issues.push(...validateAuditMetadata(schedule.audit, "audit"));
  checkChronology(schedule.events.map((event) => event.occurredAt), "events", issues);
  const last = schedule.events[schedule.events.length - 1];
  const latestStatus = last?.type === "resumed" || last?.type === "created" ? "active" : last?.type;
  if (latestStatus !== undefined && latestStatus !== schedule.status) add(issues, "inconsistent", "status", "Schedule status must match its latest lifecycle event.");
  return Object.freeze(issues);
}

function checkInstant(value: string | undefined, path: string, issues: AccountingValidationIssue[]): void {
  if (value !== undefined && !isValidAccountingInstant(value)) add(issues, "invalid-format", path, "A valid RFC 3339 timestamp with timezone is required.");
}
function checkChronology(values: readonly string[], path: string, issues: AccountingValidationIssue[]): void {
  values.forEach((value, index) => {
    if (!isValidAccountingInstant(value)) add(issues, "invalid-format", path + "[" + index + "]", "A valid RFC 3339 timestamp is required.");
    if (index > 0 && Date.parse(value) < Date.parse(values[index - 1] ?? value)) add(issues, "inconsistent", path + "[" + index + "]", "Event timestamps must be chronological.");
  });
}
function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}

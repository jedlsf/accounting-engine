import { cloneAndFreeze } from "../common/immutable.js";
import { isValidAccountingInstant } from "../common/validation.js";
import { AccountingPeriodTransitionError, AccountingPeriodValidationError } from "./errors.js";
import { validateAccountingPeriodControl, validatePeriodCloseChecklist } from "./validation.js";
import type { AccountingPeriodCommand, AccountingPeriodControl, PeriodCloseApproval, PeriodCloseChecklist, PeriodCloseChecklistItem } from "./types.js";

/** Soft-closes an open period, preventing ordinary posting. */
export function softCloseAccountingPeriod(control: AccountingPeriodControl, command: AccountingPeriodCommand): AccountingPeriodControl {
  assertControlState(control, "open", command);
  if (!command.reason?.trim()) fail("Soft close requires a reason.", control.period.id);
  return validateControl({
    ...control,
    status: "soft-closed",
    version: control.version + 1,
    events: [...control.events, {
      type: "soft-closed",
      fromStatus: "open",
      toStatus: "soft-closed",
      occurredAt: command.occurredAt,
      actor: command.actor,
      reason: command.reason,
    }],
  });
}

/** Hard-closes a soft-closed period after its matching checklist reaches approval. */
export function closeAccountingPeriod(control: AccountingPeriodControl, command: AccountingPeriodCommand): AccountingPeriodControl {
  assertControlState(control, "soft-closed", command);
  const checklist = command.closeChecklist;
  if (!checklist || checklist.status !== "approved" || checklist.bookId !== control.bookId || checklist.periodId !== control.period.id) {
    fail("Hard close requires an approved checklist for the same book and period.", control.period.id);
  }
  const lastApproval = checklist.approvals[checklist.approvals.length - 1];
  if (!lastApproval || Date.parse(lastApproval.occurredAt) > Date.parse(command.occurredAt)) {
    fail("The close checklist must be approved before the period hard-close event.", control.period.id);
  }
  if (!command.reason?.trim()) fail("Hard close requires a reason.", control.period.id);
  return validateControl({
    ...control,
    status: "closed",
    version: control.version + 1,
    events: [...control.events, {
      type: "closed",
      fromStatus: "soft-closed",
      toStatus: "closed",
      occurredAt: command.occurredAt,
      actor: command.actor,
      reason: command.reason,
      closeChecklistId: checklist.id,
    }],
  });
}

/** Reopens a soft-closed or closed period using a reasoned external authorization reference. */
export function reopenAccountingPeriod(control: AccountingPeriodControl, command: AccountingPeriodCommand): AccountingPeriodControl {
  if (control.status === "open") fail("An open period cannot be reopened.", control.period.id);
  assertCommand(command);
  const previous = control.events[control.events.length - 1];
  if (previous && Date.parse(command.occurredAt) < Date.parse(previous.occurredAt)) fail("Period event timestamps must be chronological.", control.period.id);
  if (!command.reason?.trim() || !command.authorizationSource) fail("Reopen requires a reason and authorization source.", control.period.id);
  return validateControl({
    ...control,
    status: "open",
    version: control.version + 1,
    events: [...control.events, {
      type: "reopened",
      fromStatus: control.status,
      toStatus: "open",
      occurredAt: command.occurredAt,
      actor: command.actor,
      reason: command.reason,
      authorizationSource: command.authorizationSource,
    }],
  });
}

/** Completes a task only when evidence is supplied. */
export function completePeriodCloseChecklistItem(
  checklist: PeriodCloseChecklist,
  itemId: string,
  evidence: NonNullable<PeriodCloseChecklist["items"][number]["evidence"]>,
  command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
): PeriodCloseChecklist {
  assertChecklistOpen(checklist);
  assertCommand(command);
  if (evidence.length === 0) failValidation("Completion requires at least one evidence reference.", "evidence");
  if (!checklist.items.some((item) => item.id === itemId)) fail("Checklist task not found.", itemId);
  const items: PeriodCloseChecklistItem[] = checklist.items.map((item) => {
    if (item.id !== itemId) return item;
    return {
      id: item.id,
      description: item.description,
      required: item.required,
      status: "completed",
      evidence,
      updatedBy: command.actor,
      updatedAt: command.occurredAt,
    };
  });
  return validateChecklist({
    ...checklist,
    items,
    version: checklist.version + 1,
    events: [...checklist.events, { type: "item-completed", occurredAt: command.occurredAt, actor: command.actor, itemId }],
  });
}

/** Waives a task with an explicit reason retained in its event history. */
export function waivePeriodCloseChecklistItem(
  checklist: PeriodCloseChecklist,
  itemId: string,
  reason: string,
  command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
): PeriodCloseChecklist {
  assertChecklistOpen(checklist);
  assertCommand(command);
  if (!reason.trim() || reason.length > 1_000) failValidation("Waiver reason is required and bounded.", "reason");
  if (!checklist.items.some((item) => item.id === itemId)) fail("Checklist task not found.", itemId);
  const items: PeriodCloseChecklistItem[] = checklist.items.map((item) => {
    if (item.id !== itemId) return item;
    return {
      id: item.id,
      description: item.description,
      required: item.required,
      status: "waived",
      waiverReason: reason,
      updatedBy: command.actor,
      updatedAt: command.occurredAt,
    };
  });
  return validateChecklist({
    ...checklist,
    items,
    version: checklist.version + 1,
    events: [...checklist.events, { type: "item-waived", occurredAt: command.occurredAt, actor: command.actor, itemId, reason }],
  });
}

/** Submits only when every required task is completed or waived. */
export function submitPeriodCloseChecklist(checklist: PeriodCloseChecklist, command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">): PeriodCloseChecklist {
  assertChecklistOpen(checklist);
  assertCommand(command);
  const pending = checklist.items.filter((item) => item.required && item.status === "pending");
  if (pending.length > 0) {
    throw new AccountingPeriodValidationError("Required close tasks remain incomplete.", pending.map((item) => ({
      code: "required" as const,
      path: "items." + item.id,
      message: "Required task must be completed or waived.",
    })));
  }
  return validateChecklist({
    ...checklist,
    status: "submitted",
    version: checklist.version + 1,
    events: [...checklist.events, { type: "submitted", occurredAt: command.occurredAt, actor: command.actor }],
  });
}

/** Records a distinct approval; checklist becomes approved at its configured threshold. */
export function approvePeriodCloseChecklist(
  checklist: PeriodCloseChecklist,
  reason: string,
  command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
): PeriodCloseChecklist {
  if (checklist.status !== "submitted") fail("Only a submitted checklist can be approved.", checklist.id);
  assertCommand(command);
  if (!reason.trim() || reason.length > 1_000) failValidation("Approval reason is required and bounded.", "reason");
  if (checklist.approvals.some((approval) => approval.actor.id === command.actor.id && approval.actor.kind === command.actor.kind)) {
    fail("An actor may approve a checklist only once.", command.actor.id);
  }
  const approvals: PeriodCloseApproval[] = [...checklist.approvals, { actor: command.actor, occurredAt: command.occurredAt, reason }];
  return validateChecklist({
    ...checklist,
    approvals,
    status: approvals.length >= checklist.minimumApprovals ? "approved" : "submitted",
    version: checklist.version + 1,
    events: [...checklist.events, { type: "approved", occurredAt: command.occurredAt, actor: command.actor, reason }],
  });
}

/** Rejects a submitted checklist with a required reason. */
export function rejectPeriodCloseChecklist(
  checklist: PeriodCloseChecklist,
  reason: string,
  command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
): PeriodCloseChecklist {
  if (checklist.status !== "submitted") fail("Only a submitted checklist can be rejected.", checklist.id);
  assertCommand(command);
  if (!reason.trim()) failValidation("Rejection reason is required.", "reason");
  return validateChecklist({
    ...checklist,
    status: "rejected",
    version: checklist.version + 1,
    events: [...checklist.events, { type: "rejected", occurredAt: command.occurredAt, actor: command.actor, reason }],
  });
}

function assertControlState(control: AccountingPeriodControl, status: "open" | "soft-closed", command: AccountingPeriodCommand): void {
  if (control.status !== status) fail("Period is not in the required state.", control.period.id);
  assertCommand(command);
  const previous = control.events[control.events.length - 1];
  if (previous && Date.parse(command.occurredAt) < Date.parse(previous.occurredAt)) fail("Period event timestamps must be chronological.", control.period.id);
}
function assertChecklistOpen(checklist: PeriodCloseChecklist): void {
  if (checklist.status !== "open") fail("Checklist tasks can only change while the checklist is open.", checklist.id);
}
function assertCommand(command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">): void {
  if (!command.actor.id.trim() || !["user", "system", "service", "integration"].includes(command.actor.kind) || !isValidAccountingInstant(command.occurredAt)) failValidation("A valid actor and RFC 3339 timestamp are required.", "command");
}
function validateControl(control: AccountingPeriodControl): AccountingPeriodControl {
  const issues = validateAccountingPeriodControl(control);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid period transition.", issues);
  return cloneAndFreeze(control);
}
function validateChecklist(checklist: PeriodCloseChecklist): PeriodCloseChecklist {
  const issues = validatePeriodCloseChecklist(checklist);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid checklist transition.", issues);
  return cloneAndFreeze(checklist);
}
function fail(message: string, identifier: string): never {
  throw new AccountingPeriodTransitionError(message, { identifier });
}
function failValidation(message: string, path: string): never {
  throw new AccountingPeriodValidationError(message, [{ code: "required", path, message }]);
}

import { cloneAndFreeze } from "../common/immutable.js";
import { isValidAccountingInstant } from "../common/validation.js";
import { AccountingPeriodTransitionError, AccountingPeriodValidationError } from "./errors.js";
import { validatePeriodAdjustmentAuthorization } from "./validation.js";
import type { PeriodAdjustmentAuthorization, PeriodAdjustmentAuthorizationEvent } from "./types.js";

/** Approves a pending authorization before the configured adjustment cutoff. */
export function approvePeriodAdjustmentAuthorization(
  authorization: PeriodAdjustmentAuthorization,
  input: { readonly actor: PeriodAdjustmentAuthorization["audit"]["createdBy"]; readonly occurredAt: string; readonly reason: string },
  adjustmentCutoffAt?: string,
): PeriodAdjustmentAuthorization {
  if (authorization.status !== "pending") fail("Only a pending authorization can be approved.", authorization.id);
  if (!input.actor.id.trim() || !isValidAccountingInstant(input.occurredAt) || !input.reason.trim()) failValidation("Approval requires a valid actor, time, and reason.", "approval");
  if (adjustmentCutoffAt !== undefined && Date.parse(input.occurredAt) > Date.parse(adjustmentCutoffAt)) {
    fail("Adjustment approval cutoff has passed.", authorization.id);
  }
  assertChronology(authorization, input.occurredAt);
  const event: PeriodAdjustmentAuthorizationEvent = {
    type: "approved",
    occurredAt: input.occurredAt as PeriodAdjustmentAuthorizationEvent["occurredAt"],
    actor: input.actor,
    reason: input.reason,
  };
  return validate({ ...authorization, status: "approved", version: authorization.version + 1, events: [...authorization.events, event] });
}

/** Rejects a pending authorization and preserves the decision. */
export function rejectPeriodAdjustmentAuthorization(
  authorization: PeriodAdjustmentAuthorization,
  input: { readonly actor: PeriodAdjustmentAuthorization["audit"]["createdBy"]; readonly occurredAt: string; readonly reason: string },
): PeriodAdjustmentAuthorization {
  if (authorization.status !== "pending") fail("Only a pending authorization can be rejected.", authorization.id);
  if (!input.actor.id.trim() || !isValidAccountingInstant(input.occurredAt) || !input.reason.trim()) failValidation("Rejection requires a valid actor, time, and reason.", "rejection");
  assertChronology(authorization, input.occurredAt);
  return validate({
    ...authorization,
    status: "rejected",
    version: authorization.version + 1,
    events: [...authorization.events, {
      type: "rejected",
      occurredAt: input.occurredAt as PeriodAdjustmentAuthorizationEvent["occurredAt"],
      actor: input.actor,
      reason: input.reason,
    }],
  });
}

function assertChronology(authorization: PeriodAdjustmentAuthorization, occurredAt: string): void {
  const previous = authorization.events[authorization.events.length - 1];
  if (previous && Date.parse(occurredAt) < Date.parse(previous.occurredAt)) fail("Authorization events must be chronological.", authorization.id);
}
function validate(authorization: PeriodAdjustmentAuthorization): PeriodAdjustmentAuthorization {
  const issues = validatePeriodAdjustmentAuthorization(authorization);
  if (issues.length > 0) throw new AccountingPeriodValidationError("Invalid authorization transition.", issues);
  return cloneAndFreeze(authorization);
}
function fail(message: string, id: string): never {
  throw new AccountingPeriodTransitionError(message, { id });
}
function failValidation(message: string, path: string): never {
  throw new AccountingPeriodValidationError(message, [{ code: "invalid-format", path, message }]);
}

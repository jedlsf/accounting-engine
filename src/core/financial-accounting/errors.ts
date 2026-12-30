import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for accounting-policy references and decisions. */
export class AccountingPolicyValidationError extends AccountingValidationError {
  /** Creates a typed policy validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Accounting policy reference failed validation.", issues, "ACCOUNTING_POLICY_VALIDATION_FAILED");
    this.name = "AccountingPolicyValidationError";
  }
}

/** Invalid or stale policy lifecycle transition. */
export class AccountingPolicyTransitionError extends AccountingError {
  /** Creates a typed policy transition error. */
  public constructor(message: string, policyId: string) {
    super("ACCOUNTING_POLICY_TRANSITION_INVALID", message, { details: { policyId } });
    this.name = "AccountingPolicyTransitionError";
  }
}

/** No policy or multiple policies matched an exact resolution query. */
export class AccountingPolicyResolutionError extends AccountingError {
  /** Creates a policy resolution error with the number of matching references. */
  public constructor(matchCount: number, query: Readonly<Record<string, unknown>>) {
    super(
      "ACCOUNTING_POLICY_RESOLUTION_FAILED",
      matchCount === 0
        ? "No approved accounting policy reference matches the requested scope and effective date."
        : "More than one approved accounting policy reference matches the requested scope and effective date.",
      { details: { matchCount, query } },
    );
    this.name = "AccountingPolicyResolutionError";
  }
}

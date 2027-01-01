import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Error raised when Trial Balance inputs or reversal classification are invalid. */
export class TrialBalanceValidationError extends AccountingValidationError {
  /** Creates a Trial Balance error with path-addressable findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Trial Balance calculation failed validation.", issues, "TRIAL_BALANCE_VALIDATION_FAILED");
    this.name = "TrialBalanceValidationError";
  }
}

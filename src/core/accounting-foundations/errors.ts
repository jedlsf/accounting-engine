import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Domain-specific error raised when an accounting-foundation definition is invalid. */
export class AccountingFoundationsValidationError extends AccountingValidationError {
  /** Creates a foundations validation error with all discovered field findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "Accounting foundations input failed validation.",
      issues,
      "FOUNDATIONS_VALIDATION_FAILED",
    );
    this.name = "AccountingFoundationsValidationError";
  }
}

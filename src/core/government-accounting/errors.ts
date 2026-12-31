import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for government accounting effects and budget-control snapshots. */
export class GovernmentAccountingValidationError extends AccountingValidationError {
  /** Creates a domain error from deterministic field-level validation findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Government accounting input failed validation.", issues, "GOVERNMENT_ACCOUNTING_VALIDATION_FAILED");
    this.name = "GovernmentAccountingValidationError";
  }
}

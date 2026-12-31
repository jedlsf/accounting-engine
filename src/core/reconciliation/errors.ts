import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid scope, source snapshot, verified actuals, or matching contract. */
export class ReconciliationValidationError extends AccountingValidationError {
  /** Creates a typed reconciliation validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Reconciliation input failed validation.", issues, "RECONCILIATION_VALIDATION_FAILED");
    this.name = "ReconciliationValidationError";
  }
}

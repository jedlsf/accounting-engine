import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid or incomplete Accounting Actuals request or source data. */
export class AccountingActualsValidationError extends AccountingValidationError {
  /** Creates a typed Accounting Actuals validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Accounting Actuals input or source data failed validation.", issues, "ACCOUNTING_ACTUALS_VALIDATION_FAILED");
    this.name = "AccountingActualsValidationError";
  }
}

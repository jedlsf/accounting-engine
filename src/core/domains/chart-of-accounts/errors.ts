import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Domain-specific error raised when a chart, account hierarchy, or mapping is invalid. */
export class ChartOfAccountsValidationError extends AccountingValidationError {
  /** Creates a chart validation error containing every discovered field finding. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "Chart-of-accounts input failed validation.",
      issues,
      "CHART_OF_ACCOUNTS_VALIDATION_FAILED",
    );
    this.name = "ChartOfAccountsValidationError";
  }
}

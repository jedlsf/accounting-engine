import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid MIS financial source, external series, or report scope. */
export class MISReportingValidationError extends AccountingValidationError {
  /** Creates a typed MIS validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "MIS report input failed validation.",
      issues,
      "MIS_REPORT_VALIDATION_FAILED",
    );
    this.name = "MISReportingValidationError";
  }
}

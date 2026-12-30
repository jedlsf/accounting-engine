import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid statement mapping, source data, or financial statement projection input. */
export class FinancialStatementValidationError extends AccountingValidationError {
  /** Creates a typed financial reporting validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Financial statement input failed validation.", issues, "FINANCIAL_STATEMENT_VALIDATION_FAILED");
    this.name = "FinancialStatementValidationError";
  }
}

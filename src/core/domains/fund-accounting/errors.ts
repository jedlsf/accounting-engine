import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for fund definitions, posted movements and fund-balance projections. */
export class FundAccountingValidationError extends AccountingValidationError {
  /** Creates a domain-specific error from deterministic field findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Fund accounting input failed validation.", issues, "FUND_ACCOUNTING_VALIDATION_FAILED");
    this.name = "FundAccountingValidationError";
  }
}

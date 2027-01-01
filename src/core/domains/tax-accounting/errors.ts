import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for externally assessed tax evidence recorded by Accounting Engine. */
export class TaxAccountingValidationError extends AccountingValidationError {
  /**
   * Creates a typed tax-accounting validation error.
   * @param issues Deterministic field-level validation findings.
   */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Tax assessment evidence failed accounting validation.", issues, "TAX_ACCOUNTING_VALIDATION_FAILED");
    this.name = "TaxAccountingValidationError";
  }
}

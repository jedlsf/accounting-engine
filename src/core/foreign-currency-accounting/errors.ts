import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for caller-supplied foreign-currency accounting records. */
export class ForeignCurrencyAccountingValidationError extends AccountingValidationError {
  /**
   * Creates a typed foreign-currency accounting validation error.
   * @param issues Deterministic field-level validation findings.
   */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Foreign-currency accounting input failed validation.", issues, "FOREIGN_CURRENCY_VALIDATION_FAILED");
    this.name = "ForeignCurrencyAccountingValidationError";
  }
}

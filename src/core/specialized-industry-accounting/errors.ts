import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for caller-supplied specialized-industry measurement facts. */
export class SpecializedIndustryAccountingValidationError extends AccountingValidationError {
  /**
   * Creates a typed specialized-industry accounting validation error.
   * @param issues Deterministic field-level validation findings.
   */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Specialized-industry measurement input failed validation.", issues, "SPECIALIZED_INDUSTRY_ACCOUNTING_VALIDATION_FAILED");
    this.name = "SpecializedIndustryAccountingValidationError";
  }
}

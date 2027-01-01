import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for caller-supplied specialized-accounting foundation records. */
export class SpecializedAccountingValidationError extends AccountingValidationError {
  /**
   * Creates a typed specialized-accounting validation error.
   * @param issues Deterministic field-level validation findings.
   */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Specialized accounting input failed validation.", issues, "VALIDATION_FAILED");
    this.name = "SpecializedAccountingValidationError";
  }
}

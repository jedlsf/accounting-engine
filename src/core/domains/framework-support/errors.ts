import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for framework profiles and framework-selection inputs. */
export class AccountingFrameworkValidationError extends AccountingValidationError {
  /** Creates a typed framework validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Accounting framework profile or selection failed validation.", issues, "ACCOUNTING_FRAMEWORK_VALIDATION_FAILED");
    this.name = "AccountingFrameworkValidationError";
  }
}

/** No profile or multiple profile versions matched an exact resolution request. */
export class AccountingFrameworkResolutionError extends AccountingError {
  /** Creates a profile-resolution error with the number of exact matches. */
  public constructor(matchCount: number, query: Readonly<Record<string, unknown>>) {
    super(
      "ACCOUNTING_FRAMEWORK_RESOLUTION_FAILED",
      matchCount === 0
        ? "No accounting framework profile matches the requested identifier and version."
        : "More than one accounting framework profile matches the requested identifier and version.",
      { details: { matchCount, query } },
    );
    this.name = "AccountingFrameworkResolutionError";
  }
}

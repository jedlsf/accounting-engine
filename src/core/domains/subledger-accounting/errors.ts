import type { AccountingValidationIssue } from "../common/types.js";

/** Validation failure raised by shared subledger records and reconciliation workflows. */
export class SubledgerValidationError extends Error {
  /** Stable path-addressable validation findings. */
  public readonly issues: readonly AccountingValidationIssue[];

  /**
   * Creates a validation error with an immutable copy of its findings.
   * @param issues Findings that explain why the subledger input was rejected.
   */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(issues.map((issue) => issue.message).join(" "));
    this.name = "SubledgerValidationError";
    this.issues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
  }
}

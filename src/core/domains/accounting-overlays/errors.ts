import type { AccountingValidationIssue } from "../common/types.js";

/** Error containing structured validation issues for an invalid overlay or composition. */
export class AccountingOverlayValidationError extends Error {
  public readonly issues: readonly AccountingValidationIssue[];
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(issues.map((issue) => issue.path + ": " + issue.message).join("; "));
    this.name = "AccountingOverlayValidationError";
    this.issues = Object.freeze([...issues]);
  }
}

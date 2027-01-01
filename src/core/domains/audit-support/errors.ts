import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid audit-evidence register scope, records, provenance, or cross-references. */
export class AuditSupportValidationError extends AccountingValidationError {
  /** Creates a typed audit-support validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "Audit evidence register input failed validation.",
      issues,
      "AUDIT_SUPPORT_VALIDATION_FAILED",
    );
    this.name = "AuditSupportValidationError";
  }
}

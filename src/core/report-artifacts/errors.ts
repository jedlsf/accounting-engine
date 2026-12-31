import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid report artifact scope, source manifest, digest, or storage reference. */
export class ReportArtifactValidationError extends AccountingValidationError {
  /** Creates a typed report-artifact validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Report artifact manifest failed validation.", issues, "REPORT_ARTIFACT_VALIDATION_FAILED");
    this.name = "ReportArtifactValidationError";
  }
}

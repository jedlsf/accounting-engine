import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid portable report document content or renderer input. */
export class ReportDocumentValidationError extends AccountingValidationError {
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Report document failed validation.", issues, "REPORT_DOCUMENT_VALIDATION_FAILED");
    this.name = "ReportDocumentValidationError";
  }
}

/** Invalid external-source adapter metadata or captured source records. */
export class ExternalSourceAdapterValidationError extends AccountingValidationError {
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("External source adapter response failed validation.", issues, "EXTERNAL_SOURCE_ADAPTER_VALIDATION_FAILED");
    this.name = "ExternalSourceAdapterValidationError";
  }
}

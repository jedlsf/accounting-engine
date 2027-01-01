import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for intercompany balance, settlement, confirmation and ingestion records. */
export class IntercompanyAccountingValidationError extends AccountingValidationError {
  /** Creates a domain-specific error from deterministic field findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Intercompany accounting input failed validation.", issues, "INTERCOMPANY_ACCOUNTING_VALIDATION_FAILED");
    this.name = "IntercompanyAccountingValidationError";
  }
}

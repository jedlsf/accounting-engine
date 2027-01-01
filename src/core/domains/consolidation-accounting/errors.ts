import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for consolidation scope, source components and posted elimination evidence. */
export class ConsolidationAccountingValidationError extends AccountingValidationError {
  /** Creates a domain-specific error from deterministic field findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Consolidation accounting input failed validation.", issues, "CONSOLIDATION_ACCOUNTING_VALIDATION_FAILED");
    this.name = "ConsolidationAccountingValidationError";
  }
}

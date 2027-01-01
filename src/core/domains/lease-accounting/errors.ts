import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Validation error for caller-supplied lease measurement and recognition records. */
export class LeaseAccountingValidationError extends AccountingValidationError {
  /** Creates a lease-domain validation error from deterministic field findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Lease accounting input failed validation.", issues, "LEASE_ACCOUNTING_VALIDATION_FAILED");
    this.name = "LeaseAccountingValidationError";
  }
}

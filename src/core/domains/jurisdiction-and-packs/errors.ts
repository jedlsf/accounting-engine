import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid jurisdiction, relationship, pack manifest, or exact selection input. */
export class JurisdictionPackValidationError extends AccountingValidationError {
  /** Creates a typed jurisdiction/pack validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "Jurisdiction or accounting-pack input failed validation.",
      issues,
      "JURISDICTION_PACK_VALIDATION_FAILED",
    );
    this.name = "JurisdictionPackValidationError";
  }
}

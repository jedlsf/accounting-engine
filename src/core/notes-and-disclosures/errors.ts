import { AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Invalid disclosure assembly identity, source data, cross-reference or section input. */
export class DisclosureValidationError extends AccountingValidationError {
  /** Creates a typed Notes and Disclosures validation error. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super(
      "Disclosure assembly input failed validation.",
      issues,
      "DISCLOSURE_VALIDATION_FAILED",
    );
    this.name = "DisclosureValidationError";
  }
}

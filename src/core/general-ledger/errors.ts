import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Error raised when a journal-derived ledger projection is invalid. */
export class GeneralLedgerValidationError extends AccountingValidationError {
  /** Creates an error with path-addressable General Ledger findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("General Ledger projection failed validation.", issues, "GENERAL_LEDGER_VALIDATION_FAILED");
    this.name = "GeneralLedgerValidationError";
  }
}

/** Error raised when a source posting batch is reused with different projection content. */
export class GeneralLedgerProjectionConflictError extends AccountingError {
  /** Creates a conflict for one book-scoped source posting batch. */
  public constructor(bookId: string, batchId: string) {
    super(
      "GENERAL_LEDGER_PROJECTION_CONFLICT",
      "The source journal posting batch already has a different General Ledger projection.",
      { details: { bookId, batchId } },
    );
    this.name = "GeneralLedgerProjectionConflictError";
  }
}


/** Error raised when a storage adapter returns rows that differ from the prepared projection. */
export class GeneralLedgerProjectionContractError extends AccountingError {
  /** Creates an adapter-contract error with safe batch diagnostics. */
  public constructor(batchId: string) {
    super(
      "INVARIANT_VIOLATION",
      "General Ledger adapter returned a projection that does not match the prepared batch.",
      { details: { batchId } },
    );
    this.name = "GeneralLedgerProjectionContractError";
  }
}

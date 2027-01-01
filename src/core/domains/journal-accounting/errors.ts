import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Error raised when a journal or its lines violate an accounting contract. */
export class JournalValidationError extends AccountingValidationError {
  /** Creates a journal validation error containing path-addressable findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Journal entry failed validation.", issues, "JOURNAL_VALIDATION_FAILED");
    this.name = "JournalValidationError";
  }
}

/** Error raised when a journal lifecycle transition is not permitted. */
export class JournalTransitionError extends AccountingError {
  /** Creates an invalid-transition error with the current and requested state. */
  public constructor(
    message: string,
    details: Readonly<Record<string, unknown>> = {},
  ) {
    super("INVALID_JOURNAL_TRANSITION", message, { details });
    this.name = "JournalTransitionError";
  }
}

/** Error raised when an idempotency key is reused for a different posting request. */
export class JournalIdempotencyConflictError extends AccountingError {
  /** Creates an idempotency conflict for a ledger-book-scoped key. */
  public constructor(bookId: string, idempotencyKey: string) {
    super(
      "POSTING_IDEMPOTENCY_CONFLICT",
      "The idempotency key has already been used for a different posting request.",
      { details: { bookId, idempotencyKey } },
    );
    this.name = "JournalIdempotencyConflictError";
  }
}

/** Error raised when a posting adapter violates the atomic posting-port contract. */
export class JournalPostingPortContractError extends AccountingError {
  /** Creates a safe adapter-contract error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("POSTING_PORT_CONTRACT_VIOLATION", message, { details });
    this.name = "JournalPostingPortContractError";
  }
}

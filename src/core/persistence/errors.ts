import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Error raised when a persistence operation receives invalid input or violates a resource bound. */
export class AccountingPersistenceValidationError extends AccountingValidationError {
  /** Creates a persistence validation error with path-addressable findings. */
  public constructor(issues: readonly AccountingValidationIssue[]) {
    super("Accounting persistence operation failed validation.", issues, "PERSISTENCE_VALIDATION_FAILED");
    this.name = "AccountingPersistenceValidationError";
  }
}

/** Error raised when an immutable snapshot, idempotency key, or optimistic write conflicts. */
export class AccountingPersistenceConflictError extends AccountingError {
  /** Creates a stable persistence conflict error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("PERSISTENCE_CONFLICT", message, { details });
    this.name = "AccountingPersistenceConflictError";
  }
}

/** Error raised when a query cursor is malformed, stale, or used with different filters. */
export class AccountingPersistenceCursorError extends AccountingError {
  /** Creates a stale or invalid cursor error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("PERSISTENCE_CURSOR_INVALID", message, { details });
    this.name = "AccountingPersistenceCursorError";
  }
}

/** Error raised when a provider adapter does not implement a requested optional capability. */
export class AccountingPersistenceCapabilityError extends AccountingError {
  /** Creates a stable provider-capability error. */
  public constructor(operation: string, provider: string) {
    super("PERSISTENCE_CAPABILITY_UNAVAILABLE", `The ${provider} persistence adapter does not support ${operation}.`, {
      details: { operation, provider },
    });
    this.name = "AccountingPersistenceCapabilityError";
  }
}

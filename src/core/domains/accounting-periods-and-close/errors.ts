import { AccountingError, AccountingValidationError } from "../common/errors.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Input validation failure in the period-control and close domain. */
export class AccountingPeriodValidationError extends AccountingValidationError {
  /** Creates a typed period validation error. */
  public constructor(message: string, issues: readonly AccountingValidationIssue[]) {
    super(message, issues, "ACCOUNTING_PERIOD_VALIDATION_FAILED");
    this.name = "AccountingPeriodValidationError";
  }
}

/** Invalid lifecycle transition or stale aggregate state. */
export class AccountingPeriodTransitionError extends AccountingError {
  /** Creates a period workflow transition error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("ACCOUNTING_PERIOD_TRANSITION_INVALID", message, { details });
    this.name = "AccountingPeriodTransitionError";
  }
}

/** A journal violates its period posting policy. */
export class AccountingPeriodPostingError extends AccountingError {
  /** Creates a period posting-policy error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("ACCOUNTING_PERIOD_POSTING_BLOCKED", message, { details });
    this.name = "AccountingPeriodPostingError";
  }
}

/** A provider violates the period repository contract. */
export class AccountingPeriodRepositoryContractError extends AccountingError {
  /** Creates a period repository contract error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("ACCOUNTING_PERIOD_REPOSITORY_CONTRACT_VIOLATION", message, { details });
    this.name = "AccountingPeriodRepositoryContractError";
  }
}

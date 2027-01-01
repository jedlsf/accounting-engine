import type { AccountingValidationIssue } from "./types.js";

/** Stable machine-readable codes emitted by Accounting Engine domain contracts. */
export type AccountingErrorCode =
  | "INVALID_ARGUMENT"
  | "INVALID_IDENTIFIER"
  | "VALIDATION_FAILED"
  | "FOUNDATIONS_VALIDATION_FAILED"
  | "CHART_OF_ACCOUNTS_VALIDATION_FAILED"
  | "INVARIANT_VIOLATION"
  | "CONFLICT"
  | "NOT_FOUND"
  | "RESOURCE_LIMIT_EXCEEDED"
  | "JOURNAL_VALIDATION_FAILED"
  | "INVALID_JOURNAL_TRANSITION"
  | "POSTING_IDEMPOTENCY_CONFLICT"
  | "POSTING_PORT_CONTRACT_VIOLATION"
  | "GENERAL_LEDGER_VALIDATION_FAILED"
  | "GENERAL_LEDGER_PROJECTION_CONFLICT"
  | "TRIAL_BALANCE_VALIDATION_FAILED"
  | "PERSISTENCE_VALIDATION_FAILED"
  | "PERSISTENCE_CONFLICT"
  | "PERSISTENCE_CURSOR_INVALID"
  | "PERSISTENCE_CAPABILITY_UNAVAILABLE"
  | "ACCOUNTING_PERIOD_VALIDATION_FAILED"
  | "ACCOUNTING_PERIOD_TRANSITION_INVALID"
  | "ACCOUNTING_PERIOD_POSTING_BLOCKED"
  | "ACCOUNTING_PERIOD_REPOSITORY_CONTRACT_VIOLATION"
  | "ACCOUNTING_POLICY_VALIDATION_FAILED"
  | "ACCOUNTING_POLICY_TRANSITION_INVALID"
  | "ACCOUNTING_POLICY_RESOLUTION_FAILED"
  | "ACCOUNTING_FRAMEWORK_VALIDATION_FAILED"
  | "ACCOUNTING_FRAMEWORK_RESOLUTION_FAILED"
  | "JURISDICTION_PACK_VALIDATION_FAILED"
  | "ACCOUNTING_ACTUALS_VALIDATION_FAILED"
  | "FINANCIAL_STATEMENT_VALIDATION_FAILED"
  | "DISCLOSURE_VALIDATION_FAILED"
  | "AUDIT_SUPPORT_VALIDATION_FAILED"
  | "MIS_REPORT_VALIDATION_FAILED"
  | "RECONCILIATION_VALIDATION_FAILED"
  | "REPORT_ARTIFACT_VALIDATION_FAILED"
  | "REPORT_DOCUMENT_VALIDATION_FAILED"
  | "EXTERNAL_SOURCE_ADAPTER_VALIDATION_FAILED"
  | "FOREIGN_CURRENCY_VALIDATION_FAILED"
  | "LEASE_ACCOUNTING_VALIDATION_FAILED"
  | "INTERCOMPANY_ACCOUNTING_VALIDATION_FAILED"
  | "CONSOLIDATION_ACCOUNTING_VALIDATION_FAILED"
  | "FUND_ACCOUNTING_VALIDATION_FAILED"
  | "GOVERNMENT_ACCOUNTING_VALIDATION_FAILED"
  | "TAX_ACCOUNTING_VALIDATION_FAILED"
  | "SPECIALIZED_INDUSTRY_ACCOUNTING_VALIDATION_FAILED";

/** Optional structured diagnostic information for a domain error. */
export interface AccountingErrorOptions {
  /** Diagnostic values safe for application logs; never include credentials or secrets. */
  readonly details?: Readonly<Record<string, unknown>>;
  /** Original low-level failure when the error wraps another exception. */
  readonly cause?: unknown;
}

/** Base error for expected Accounting Engine failures. */
export class AccountingError extends Error {
  /** Stable machine-readable identifier suitable for caller-side handling. */
  public readonly code: AccountingErrorCode;

  /** Shallow-copied and frozen diagnostic details. */
  public readonly details: Readonly<Record<string, unknown>>;

  /**
   * Creates a typed accounting-domain error.
   * @param code Stable failure code.
   * @param message Human-readable explanation.
   * @param options Optional safe diagnostic details and underlying cause.
   */
  public constructor(
    code: AccountingErrorCode,
    message: string,
    options: AccountingErrorOptions = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AccountingError";
    this.code = code;
    this.details = Object.freeze({ ...(options.details ?? {}) });
  }
}

/** Error raised when one or more untrusted input fields violate a domain contract. */
export class AccountingValidationError extends AccountingError {
  /** Immutable list of field-level findings. */
  public readonly issues: readonly AccountingValidationIssue[];

  /**
   * Creates a validation error from deterministic field-level findings.
   * @param message Summary of the rejected input.
   * @param issues Validation findings.
   * @param code Domain-specific validation code.
   */
  public constructor(
    message: string,
    issues: readonly AccountingValidationIssue[],
    code: AccountingErrorCode = "VALIDATION_FAILED",
  ) {
    super(code, message, { details: { issueCount: issues.length } });
    this.name = "AccountingValidationError";
    this.issues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
  }
}

/** Error raised when a caller attempts an operation that violates an accounting invariant. */
export class AccountingInvariantError extends AccountingError {
  /** Creates an accounting invariant error. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("INVARIANT_VIOLATION", message, { details });
    this.name = "AccountingInvariantError";
  }
}

/** Error raised when a requested accounting resource does not exist. */
export class AccountingNotFoundError extends AccountingError {
  /** Creates a not-found error for a named accounting resource. */
  public constructor(resource: string, identifier: string) {
    super("NOT_FOUND", `${resource} was not found.`, {
      details: { resource, identifier },
    });
    this.name = "AccountingNotFoundError";
  }
}

/** Error raised when a command conflicts with an existing immutable or versioned record. */
export class AccountingConflictError extends AccountingError {
  /** Creates a conflict error with an optional resource reference. */
  public constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super("CONFLICT", message, { details });
    this.name = "AccountingConflictError";
  }
}

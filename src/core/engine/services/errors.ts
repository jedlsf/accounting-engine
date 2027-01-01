/** Stable error from an application-facing engine service facade. */
export class AccountingEngineServiceError extends Error {
  /** Machine-readable error category. */
  public readonly code: "not-found";

  /** Record identity associated with the failure, when available. */
  public readonly recordId: string | undefined;

  /** Creates a typed service error. */
  public constructor(
    code: "not-found",
    message: string,
    recordId?: string,
  ) {
    super(message);
    this.name = "AccountingEngineServiceError";
    this.code = code;
    this.recordId = recordId;
  }
}

/**
 * Indicates that the journal batch is already committed but its derived
 * General Ledger projection did not complete.
 *
 * The caller must recover by passing journalCommit to ledger.projectCommittedBatch.
 * It must not issue another journal commit.
 */
export class AccountingEnginePostingProjectionError extends Error {
  /** Journal commit is authoritative and was successfully persisted. */
  public readonly journalCommitted = true as const;

  /** Durable or idempotently replayed result from the journal repository. */
  public readonly journalCommit: import("../../domains/journal-accounting/types.js").JournalPostingCommitResult;

  /** Original projection failure, retained without embedding it in this error message. */
  public readonly projectionCause: unknown;

  /** Creates a typed post-commit projection failure. */
  public constructor(
    journalCommit: import("../../domains/journal-accounting/types.js").JournalPostingCommitResult,
    projectionCause: unknown,
  ) {
    super("The journal batch committed successfully, but its General Ledger projection failed.");
    this.name = "AccountingEnginePostingProjectionError";
    this.journalCommit = journalCommit;
    this.projectionCause = projectionCause;
  }
}

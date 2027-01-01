import type {
  JournalPostingCommitResult,
  PreparedJournalPostingBatch,
} from "./types.js";

/**
 * Atomic persistence boundary for journal posting batches.
 *
 * The adapter must enforce a unique key scoped to the ledger book and perform
 * the idempotency check plus all journal writes in one transaction:
 *
 * - first use commits every journal and any original-journal reversal updates in the batch or none of them;
 * - an identical key and request fingerprint returns the original result as replayed;
 * - the same key with a different request fingerprint throws JournalIdempotencyConflictError;
 * - no partial batch may become visible;
 * - a reversal journal and its original journal's `reversed` lifecycle snapshot are committed together.
 *
 * Database, transaction, locking, and storage implementation remain adapter concerns.
 */
export interface JournalPostingPort {
  /**
   * Atomically commits or replays an already committed posting batch.
   * @param batch Fully validated batch with immutable posted journal snapshots.
   * @returns The durable result, including whether this request was replayed.
   */
  commitBatch(batch: PreparedJournalPostingBatch): Promise<JournalPostingCommitResult>;
}

import {
  approveJournalEntry,
  createJournalEntry,
  createReversalJournal,
  prepareJournalPostingBatch,
  commitJournalPostingBatch,
  rejectJournalEntry,
  reopenRejectedJournal,
  submitJournalEntry,
} from "../../domains/journal-accounting/index.js";
import type {
  CreateReversalJournalInput,
  JournalEntry,
  JournalEntryInput,
  JournalEntryId,
  JournalLifecycleCommand,
  JournalPostingBatchInput,
  JournalPostingCommitResult,
  JournalValidationContext,
} from "../../domains/journal-accounting/types.js";
import type { AccountingPage, JournalQueryFilter } from "../../persistence/types.js";
import type { GeneralLedgerProjectionCommitResult } from "../../domains/general-ledger/types.js";
import { AccountingEnginePostingProjectionError, AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Result from a successful journal commit and its General Ledger projection. */
export interface AccountingEnginePostingResult {
  /** Authoritative journal repository commit or identical replay result. */
  readonly journalCommit: JournalPostingCommitResult;
  /** Derived General Ledger projection result. */
  readonly ledgerProjection: GeneralLedgerProjectionCommitResult;
}

/** Application-facing journal workflow facade over existing domain functions and repositories. */
export class AccountingEngineJournalsService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Creates and persists an immutable version-one journal draft. */
  public createDraft(
    input: JournalEntryInput,
    validationContext?: JournalValidationContext,
  ): Promise<JournalEntry> {
    return runAccountingEngineOperation(this.context, "journals.createDraft", async () => {
      const selectedContext = validationContext ?? this.context.requireWorkspace();
      const journal = createJournalEntry(input, selectedContext);
      return this.context.store.journals.createDraft(journal);
    });
  }

  /** Reads the current immutable journal snapshot by book and journal identity. */
  public get(bookId: JournalEntry["bookId"], journalId: JournalEntryId): Promise<JournalEntry> {
    return runAccountingEngineOperation(this.context, "journals.get", async () => {
      const journal = await this.context.store.journals.getJournal(bookId, journalId);
      if (journal === undefined) {
        throw new AccountingEngineServiceError("not-found", "Journal was not found in the selected ledger book.", journalId);
      }
      return journal;
    });
  }

  /** Returns a bounded page of current journal snapshots matching the supplied filter. */
  public query(filter: JournalQueryFilter): Promise<AccountingPage<JournalEntry>> {
    return runAccountingEngineOperation(this.context, "journals.query", () =>
      this.context.store.journals.queryJournals(filter));
  }

  /** Submits a draft for review using the selected or explicitly supplied validation context. */
  public submit(
    bookId: JournalEntry["bookId"],
    journalId: JournalEntryId,
    command: JournalLifecycleCommand,
    validationContext?: JournalValidationContext,
  ): Promise<JournalEntry> {
    return this.transition(
      "journals.submit",
      bookId,
      journalId,
      journal => submitJournalEntry(
        journal,
        command,
        validationContext ?? this.context.requireWorkspace(),
      ),
    );
  }

  /** Approves a submitted journal after revalidating it against the selected chart and context. */
  public approve(
    bookId: JournalEntry["bookId"],
    journalId: JournalEntryId,
    command: JournalLifecycleCommand,
    validationContext?: JournalValidationContext,
  ): Promise<JournalEntry> {
    return this.transition(
      "journals.approve",
      bookId,
      journalId,
      journal => approveJournalEntry(
        journal,
        command,
        validationContext ?? this.context.requireWorkspace(),
      ),
    );
  }

  /** Rejects a submitted journal and records the required reason in its lifecycle history. */
  public reject(
    bookId: JournalEntry["bookId"],
    journalId: JournalEntryId,
    command: JournalLifecycleCommand,
  ): Promise<JournalEntry> {
    return this.transition(
      "journals.reject",
      bookId,
      journalId,
      journal => rejectJournalEntry(journal, command),
    );
  }

  /** Reopens a rejected journal as a new draft snapshot while retaining its history. */
  public reopenRejected(
    bookId: JournalEntry["bookId"],
    journalId: JournalEntryId,
    command: JournalLifecycleCommand,
  ): Promise<JournalEntry> {
    return this.transition(
      "journals.reopenRejected",
      bookId,
      journalId,
      journal => reopenRejectedJournal(journal, command),
    );
  }

  /** Creates and persists a new reversal draft without changing the original posted journal. */
  public createReversal(
    bookId: JournalEntry["bookId"],
    originalJournalId: JournalEntryId,
    input: CreateReversalJournalInput,
    validationContext?: JournalValidationContext,
  ): Promise<JournalEntry> {
    return runAccountingEngineOperation(this.context, "journals.createReversal", async () => {
      const original = await this.context.store.journals.getJournal(bookId, originalJournalId);
      if (original === undefined) {
        throw new AccountingEngineServiceError(
          "not-found",
          "The original journal to reverse was not found.",
          originalJournalId,
        );
      }
      const selectedContext = validationContext ?? this.context.requireWorkspace();
      const reversal = createReversalJournal(original, input, selectedContext);
      return this.context.store.journals.createDraft(reversal);
    });
  }

  /**
   * Atomically commits approved journals, then projects the exact commit to the General Ledger.
   * A projection error carries the successful journal commit for projection-only recovery.
   */
  public postBatch(input: JournalPostingBatchInput): Promise<AccountingEnginePostingResult> {
    return runAccountingEngineOperation(this.context, "journals.postBatch", async () => {
      const prepared = prepareJournalPostingBatch(input);
      const journalCommit = await commitJournalPostingBatch(prepared, this.context.store.journals);
      let ledgerProjection: GeneralLedgerProjectionCommitResult;
      try {
        ledgerProjection = await this.context.store.projectJournalBatch(journalCommit);
      } catch (projectionCause: unknown) {
        throw new AccountingEnginePostingProjectionError(journalCommit, projectionCause);
      }
      return Object.freeze({ journalCommit, ledgerProjection });
    });
  }

  private transition(
    operation: string,
    bookId: JournalEntry["bookId"],
    journalId: JournalEntryId,
    apply: (journal: JournalEntry) => JournalEntry,
  ): Promise<JournalEntry> {
    return runAccountingEngineOperation(this.context, operation, async () => {
      const current = await this.context.store.journals.getJournal(bookId, journalId);
      if (current === undefined) {
        throw new AccountingEngineServiceError("not-found", "Journal was not found in the selected ledger book.", journalId);
      }
      const next = apply(current);
      return this.context.store.journals.appendSnapshot(next, current.version);
    });
  }
}

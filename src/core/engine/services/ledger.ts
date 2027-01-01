import type { AccountingContext } from "../../domains/accounting-foundations/types.js";
import type { ChartOfAccountsDefinition } from "../../domains/chart-of-accounts/types.js";
import type { GeneralLedgerQueryFilter, GeneralLedgerAccountBalanceQuery, AccountingPage } from "../../persistence/types.js";
import type { GeneralLedgerPosting, LedgerPostingId, LedgerAccountBalance, GeneralLedgerRebuildResult, GeneralLedgerProjectionCommitResult } from "../../domains/general-ledger/types.js";
import type { JournalPostingCommitResult } from "../../domains/journal-accounting/types.js";
import type { TrialBalance, TrialBalanceQuery } from "../../domains/trial-balance/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Trial Balance request with optional workspace-derived context and chart. */
export type AccountingEngineTrialBalanceRequest =
  Omit<TrialBalanceQuery, "context" | "chart"> & {
    /** Explicit accounting context; takes precedence over the selected workspace. */
    readonly context?: AccountingContext;
    /** Explicit chart version; takes precedence over the selected workspace. */
    readonly chart?: ChartOfAccountsDefinition;
  };

/** Account-balance request with optional workspace-derived accounting context. */
export type AccountingEngineAccountBalanceRequest =
  Omit<GeneralLedgerAccountBalanceQuery, "context"> & {
    /** Explicit accounting context; takes precedence over the selected workspace. */
    readonly context?: AccountingContext;
  };

/** Application-facing read-model facade over the General Ledger and Trial Balance repositories. */
export class AccountingEngineLedgerService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Reads one immutable General Ledger posting by book and journal-line source identity. */
  public getPosting(
    bookId: GeneralLedgerPosting["bookId"],
    id: LedgerPostingId,
  ): Promise<GeneralLedgerPosting> {
    return runAccountingEngineOperation(this.context, "ledger.getPosting", async () => {
      const posting = await this.context.store.generalLedger.getPosting(bookId, id);
      if (posting === undefined) {
        throw new AccountingEngineServiceError(
          "not-found",
          "General Ledger posting was not found.",
          id.journalId + "/" + id.journalLineId,
        );
      }
      return posting;
    });
  }

  /** Returns a bounded, stable page of General Ledger activity. */
  public queryPostings(filter: GeneralLedgerQueryFilter): Promise<AccountingPage<GeneralLedgerPosting>> {
    return runAccountingEngineOperation(this.context, "ledger.queryPostings", () =>
      this.context.store.generalLedger.queryPostings(filter));
  }

  /** Reads an exact account balance from a consistent journal and ledger history snapshot. */
  public getAccountBalance(input: AccountingEngineAccountBalanceRequest): Promise<LedgerAccountBalance> {
    return runAccountingEngineOperation(this.context, "ledger.getAccountBalance", async () => {
      const context = input.context ?? this.context.requireWorkspace().context;
      const query: GeneralLedgerAccountBalanceQuery = { ...input, context };
      return this.context.store.getAccountBalance(query);
    });
  }

  /** Calculates a Trial Balance from complete, consistent General Ledger history. */
  public queryTrialBalance(input: AccountingEngineTrialBalanceRequest): Promise<TrialBalance> {
    return runAccountingEngineOperation(this.context, "ledger.queryTrialBalance", async () => {
      const workspace = input.context === undefined || input.chart === undefined
        ? this.context.requireWorkspace()
        : undefined;
      const context = input.context ?? workspace!.context;
      const chart = input.chart ?? workspace!.chart;
      const query: TrialBalanceQuery = {
        ...input,
        context,
        chart,
      };
      return this.context.store.queryTrialBalance(query);
    });
  }

  /** Rebuilds the derived projection for one book from immutable posted journal history. */
  public rebuild(bookId: GeneralLedgerPosting["bookId"]): Promise<GeneralLedgerRebuildResult> {
    return runAccountingEngineOperation(this.context, "ledger.rebuild", () =>
      this.context.store.rebuildGeneralLedger(bookId));
  }

  /**
   * Reprojects a previously committed journal batch without repeating its journal commit.
   * This is the only recovery operation for AccountingEnginePostingProjectionError.
   */
  public projectCommittedBatch(
    journalCommit: JournalPostingCommitResult,
  ): Promise<GeneralLedgerProjectionCommitResult> {
    return runAccountingEngineOperation(this.context, "ledger.projectCommittedBatch", () =>
      this.context.store.projectJournalBatch(journalCommit));
  }
}

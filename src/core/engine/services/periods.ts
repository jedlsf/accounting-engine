import {
  approvePeriodCloseChecklist,
  approvePeriodAdjustmentAuthorization,
  closeAccountingPeriod,
  completePeriodCloseChecklistItem,
  completeRecurringJournalSchedule,
  createAccountingPeriodControl,
  createPeriodAdjustmentAuthorization,
  createPeriodCloseChecklist,
  createRecurringJournalSchedule,
  listRecurringJournalOccurrences,
  pauseRecurringJournalSchedule,
  rejectPeriodCloseChecklist,
  rejectPeriodAdjustmentAuthorization,
  reopenAccountingPeriod,
  resumeRecurringJournalSchedule,
  softCloseAccountingPeriod,
  submitPeriodCloseChecklist,
  waivePeriodCloseChecklistItem,
} from "../../domains/accounting-periods-and-close/index.js";
import type {
  AccountingPeriodCommand,
  AccountingPeriodControl,
  PeriodAdjustmentAuthorization,
  PeriodAdjustmentAuthorizationInput,
  PeriodCloseChecklist,
  PeriodCloseChecklistInput,
  RecurringJournalOccurrence,
  RecurringJournalSchedule,
  RecurringJournalScheduleInput,
} from "../../domains/accounting-periods-and-close/types.js";
import type { LedgerBookId } from "../../domains/accounting-foundations/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Input accepted when creating one version-one period control. */
export type AccountingEnginePeriodControlInput = Parameters<typeof createAccountingPeriodControl>[0];

/** Decision payload accepted when approving or rejecting an adjustment authorization. */
export type AccountingEnginePeriodAdjustmentDecision =
  Parameters<typeof approvePeriodAdjustmentAuthorization>[1];

/** Command accepted by recurring schedule lifecycle transitions. */
export type AccountingEngineRecurringScheduleCommand =
  Parameters<typeof pauseRecurringJournalSchedule>[1];

/** Bounded date window accepted when listing recurring schedule occurrences. */
export type AccountingEngineRecurringOccurrenceQuery =
  Parameters<typeof listRecurringJournalOccurrences>[1];

/** Application-facing period control, close workflow, authorization and recurrence facade. */
export class AccountingEnginePeriodsService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Creates and persists an initial open control for an immutable accounting period. */
  public createControl(input: AccountingEnginePeriodControlInput): Promise<AccountingPeriodControl> {
    return runAccountingEngineOperation(this.context, "periods.createControl", async () =>
      this.context.store.periods.createControl(createAccountingPeriodControl(input)));
  }

  /**
   * Reads the current control for one book/period pair.
   * Undefined is preserved for legacy periods with no explicit operational control.
   */
  public getControl(
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
  ): Promise<AccountingPeriodControl | undefined> {
    return runAccountingEngineOperation(this.context, "periods.getControl", () =>
      this.context.store.periods.getControl(bookId, periodId));
  }

  /** Soft-closes an open period and appends the next version with optimistic concurrency. */
  public softClose(
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
    command: AccountingPeriodCommand,
  ): Promise<AccountingPeriodControl> {
    return this.transitionControl("periods.softClose", bookId, periodId, control =>
      softCloseAccountingPeriod(control, command));
  }

  /**
   * Hard-closes a soft-closed period.
   * The checklist is reloaded from the same book/period repository scope; a caller-supplied
   * checklist object is used only to identify the approval record, never as authority.
   */
  public close(
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
    command: AccountingPeriodCommand,
  ): Promise<AccountingPeriodControl> {
    return runAccountingEngineOperation(this.context, "periods.close", async () => {
      const control = await this.requireControl(bookId, periodId);
      const checklistReference = command.closeChecklist;
      if (checklistReference === undefined) {
        throw new AccountingEngineServiceError(
          "not-found",
          "An approved persisted close checklist is required for hard close.",
          periodId,
        );
      }
      const checklist = await this.context.store.periods.getChecklist(
        bookId,
        periodId,
        checklistReference.id,
      );
      if (checklist === undefined) {
        throw new AccountingEngineServiceError(
          "not-found",
          "The close checklist was not found for the selected book and period.",
          checklistReference.id,
        );
      }
      const next = closeAccountingPeriod(control, { ...command, closeChecklist: checklist });
      return this.context.store.periods.appendControl(next, control.version);
    });
  }

  /** Reopens a soft-closed or closed period with its required reason and authorization source. */
  public reopen(
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
    command: AccountingPeriodCommand,
  ): Promise<AccountingPeriodControl> {
    return this.transitionControl("periods.reopen", bookId, periodId, control =>
      reopenAccountingPeriod(control, command));
  }

  /** Creates a version-one close checklist with all supplied tasks initially pending. */
  public createChecklist(input: PeriodCloseChecklistInput): Promise<PeriodCloseChecklist> {
    return runAccountingEngineOperation(this.context, "periods.createChecklist", async () =>
      this.context.store.periods.createChecklist(createPeriodCloseChecklist(input)));
  }

  /** Reads a close checklist or rejects with a stable not-found error. */
  public getChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
  ): Promise<PeriodCloseChecklist> {
    return runAccountingEngineOperation(this.context, "periods.getChecklist", async () => {
      const checklist = await this.context.store.periods.getChecklist(bookId, periodId, checklistId);
      if (checklist === undefined) {
        throw new AccountingEngineServiceError("not-found", "Period close checklist was not found.", checklistId);
      }
      return checklist;
    });
  }

  /** Completes one close-checklist task with caller-supplied evidence references. */
  public completeChecklistItem(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    itemId: string,
    evidence: NonNullable<PeriodCloseChecklist["items"][number]["evidence"]>,
    command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
  ): Promise<PeriodCloseChecklist> {
    return this.transitionChecklist("periods.completeChecklistItem", bookId, periodId, checklistId, checklist =>
      completePeriodCloseChecklistItem(checklist, itemId, evidence, command));
  }

  /** Waives one close-checklist task with a reason preserved in its event history. */
  public waiveChecklistItem(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    itemId: string,
    reason: string,
    command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
  ): Promise<PeriodCloseChecklist> {
    return this.transitionChecklist("periods.waiveChecklistItem", bookId, periodId, checklistId, checklist =>
      waivePeriodCloseChecklistItem(checklist, itemId, reason, command));
  }

  /** Submits a close checklist after the domain verifies every required task. */
  public submitChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
  ): Promise<PeriodCloseChecklist> {
    return this.transitionChecklist("periods.submitChecklist", bookId, periodId, checklistId, checklist =>
      submitPeriodCloseChecklist(checklist, command));
  }

  /** Records one distinct approval against the checklist's configured approval threshold. */
  public approveChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    reason: string,
    command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
  ): Promise<PeriodCloseChecklist> {
    return this.transitionChecklist("periods.approveChecklist", bookId, periodId, checklistId, checklist =>
      approvePeriodCloseChecklist(checklist, reason, command));
  }

  /** Rejects a submitted close checklist with an explicit reason. */
  public rejectChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    reason: string,
    command: Pick<AccountingPeriodCommand, "actor" | "occurredAt">,
  ): Promise<PeriodCloseChecklist> {
    return this.transitionChecklist("periods.rejectChecklist", bookId, periodId, checklistId, checklist =>
      rejectPeriodCloseChecklist(checklist, reason, command));
  }

  /** Creates a pending, source-evidenced adjustment authorization. */
  public createAdjustmentAuthorization(
    input: PeriodAdjustmentAuthorizationInput,
  ): Promise<PeriodAdjustmentAuthorization> {
    return runAccountingEngineOperation(this.context, "periods.createAdjustmentAuthorization", async () =>
      this.context.store.periods.createAdjustmentAuthorization(createPeriodAdjustmentAuthorization(input)));
  }

  /** Reads an adjustment authorization or rejects with a stable not-found error. */
  public getAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
  ): Promise<PeriodAdjustmentAuthorization> {
    return runAccountingEngineOperation(this.context, "periods.getAdjustmentAuthorization", async () => {
      const authorization = await this.context.store.periods.getAdjustmentAuthorization(bookId, periodId, authorizationId);
      if (authorization === undefined) {
        throw new AccountingEngineServiceError("not-found", "Period adjustment authorization was not found.", authorizationId);
      }
      return authorization;
    });
  }

  /** Approves a pending authorization using the persisted period adjustment cutoff, if configured. */
  public approveAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
    decision: AccountingEnginePeriodAdjustmentDecision,
  ): Promise<PeriodAdjustmentAuthorization> {
    return runAccountingEngineOperation(this.context, "periods.approveAdjustmentAuthorization", async () => {
      const current = await this.requireAdjustmentAuthorization(bookId, periodId, authorizationId);
      const control = await this.context.store.periods.getControl(bookId, periodId);
      const next = approvePeriodAdjustmentAuthorization(
        current,
        decision,
        control?.cutoffs.adjustmentCutoffAt,
      );
      return this.context.store.periods.appendAdjustmentAuthorization(next, current.version);
    });
  }

  /** Rejects a pending adjustment authorization while retaining the decision event. */
  public rejectAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
    decision: AccountingEnginePeriodAdjustmentDecision,
  ): Promise<PeriodAdjustmentAuthorization> {
    return runAccountingEngineOperation(this.context, "periods.rejectAdjustmentAuthorization", async () => {
      const current = await this.requireAdjustmentAuthorization(bookId, periodId, authorizationId);
      const next = rejectPeriodAdjustmentAuthorization(current, decision);
      return this.context.store.periods.appendAdjustmentAuthorization(next, current.version);
    });
  }

  /** Creates an active recurring schedule referencing an application-owned journal template. */
  public createRecurringSchedule(
    input: RecurringJournalScheduleInput,
  ): Promise<RecurringJournalSchedule> {
    return runAccountingEngineOperation(this.context, "periods.createRecurringSchedule", async () =>
      this.context.store.periods.createRecurringSchedule(createRecurringJournalSchedule(input)));
  }

  /** Reads a recurring schedule or rejects with a stable not-found error. */
  public getRecurringSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
  ): Promise<RecurringJournalSchedule> {
    return runAccountingEngineOperation(this.context, "periods.getRecurringSchedule", async () => {
      const schedule = await this.context.store.periods.getRecurringSchedule(bookId, scheduleId);
      if (schedule === undefined) {
        throw new AccountingEngineServiceError("not-found", "Recurring journal schedule was not found.", scheduleId);
      }
      return schedule;
    });
  }

  /** Pauses an active recurring schedule with optimistic version protection. */
  public pauseSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
    command: AccountingEngineRecurringScheduleCommand,
  ): Promise<RecurringJournalSchedule> {
    return this.transitionSchedule("periods.pauseSchedule", bookId, scheduleId, schedule =>
      pauseRecurringJournalSchedule(schedule, command));
  }

  /** Resumes a paused recurring schedule with optimistic version protection. */
  public resumeSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
    command: AccountingEngineRecurringScheduleCommand,
  ): Promise<RecurringJournalSchedule> {
    return this.transitionSchedule("periods.resumeSchedule", bookId, scheduleId, schedule =>
      resumeRecurringJournalSchedule(schedule, command));
  }

  /** Completes an active recurring schedule permanently. */
  public completeSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
    command: AccountingEngineRecurringScheduleCommand,
  ): Promise<RecurringJournalSchedule> {
    return this.transitionSchedule("periods.completeSchedule", bookId, scheduleId, schedule =>
      completeRecurringJournalSchedule(schedule, command));
  }

  /** Lists deterministic candidate dates; it never creates or posts a journal. */
  public listOccurrences(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
    query: AccountingEngineRecurringOccurrenceQuery,
  ): Promise<readonly RecurringJournalOccurrence[]> {
    return runAccountingEngineOperation(this.context, "periods.listOccurrences", async () => {
      const schedule = await this.requireSchedule(bookId, scheduleId);
      return listRecurringJournalOccurrences(schedule, query);
    });
  }

  private async requireControl(
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
  ): Promise<AccountingPeriodControl> {
    const control = await this.context.store.periods.getControl(bookId, periodId);
    if (control === undefined) {
      throw new AccountingEngineServiceError("not-found", "Accounting period control was not found.", periodId);
    }
    return control;
  }

  private async requireChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
  ): Promise<PeriodCloseChecklist> {
    const checklist = await this.context.store.periods.getChecklist(bookId, periodId, checklistId);
    if (checklist === undefined) {
      throw new AccountingEngineServiceError("not-found", "Period close checklist was not found.", checklistId);
    }
    return checklist;
  }

  private async requireAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
  ): Promise<PeriodAdjustmentAuthorization> {
    const authorization = await this.context.store.periods.getAdjustmentAuthorization(bookId, periodId, authorizationId);
    if (authorization === undefined) {
      throw new AccountingEngineServiceError("not-found", "Period adjustment authorization was not found.", authorizationId);
    }
    return authorization;
  }

  private async requireSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
  ): Promise<RecurringJournalSchedule> {
    const schedule = await this.context.store.periods.getRecurringSchedule(bookId, scheduleId);
    if (schedule === undefined) {
      throw new AccountingEngineServiceError("not-found", "Recurring journal schedule was not found.", scheduleId);
    }
    return schedule;
  }

  private transitionControl(
    operation: string,
    bookId: LedgerBookId,
    periodId: AccountingPeriodControl["period"]["id"],
    apply: (control: AccountingPeriodControl) => AccountingPeriodControl,
  ): Promise<AccountingPeriodControl> {
    return runAccountingEngineOperation(this.context, operation, async () => {
      const current = await this.requireControl(bookId, periodId);
      const next = apply(current);
      return this.context.store.periods.appendControl(next, current.version);
    });
  }

  private transitionChecklist(
    operation: string,
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
    apply: (checklist: PeriodCloseChecklist) => PeriodCloseChecklist,
  ): Promise<PeriodCloseChecklist> {
    return runAccountingEngineOperation(this.context, operation, async () => {
      const current = await this.requireChecklist(bookId, periodId, checklistId);
      const next = apply(current);
      return this.context.store.periods.appendChecklist(next, current.version);
    });
  }

  private transitionSchedule(
    operation: string,
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
    apply: (schedule: RecurringJournalSchedule) => RecurringJournalSchedule,
  ): Promise<RecurringJournalSchedule> {
    return runAccountingEngineOperation(this.context, operation, async () => {
      const current = await this.requireSchedule(bookId, scheduleId);
      const next = apply(current);
      return this.context.store.periods.appendRecurringSchedule(next, current.version);
    });
  }
}

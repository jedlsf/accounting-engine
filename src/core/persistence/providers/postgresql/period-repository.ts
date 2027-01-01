import { cloneAndFreeze } from "../../../common/immutable.js";
import {
  validateAccountingPeriodControl,
  validatePeriodAdjustmentAuthorization,
  validatePeriodCloseChecklist,
  validateRecurringJournalSchedule,
} from "../../../domains/accounting-periods-and-close/validation.js";
import type {
  AccountingPeriodControl,
  PeriodAdjustmentAuthorization,
  PeriodCloseChecklist,
  RecurringJournalSchedule,
} from "../../../domains/accounting-periods-and-close/types.js";
import type { LedgerBookId } from "../../../domains/accounting-foundations/types.js";
import type { AccountingPeriodRepository } from "../../types.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import type { PostgreSQLDatabase } from "./database.js";
import { insertDomainSnapshot, readLatestDomainSnapshot, samePostgreSQLJson, postgresqlScopeKey } from "./repository-utils.js";

const CONTROL_COLLECTION = "period-controls";
const CHECKLIST_COLLECTION = "period-close-checklists";
const AUTHORIZATION_COLLECTION = "period-adjustment-authorizations";
const SCHEDULE_COLLECTION = "recurring-journal-schedules";

/** Durable PostgreSQL implementation of period controls and close-workflow repositories. */
export class PostgreSQLAccountingPeriodRepository implements AccountingPeriodRepository {
  public constructor(
    private readonly database: PostgreSQLDatabase,
    private readonly namespace: string,
    private readonly ensureInitialized: () => Promise<void>,
  ) {}

  /** Persists an initial version-one period control. */
  public async createControl(control: AccountingPeriodControl): Promise<AccountingPeriodControl> {
    await this.ensureInitialized();
    const issues = validateAccountingPeriodControl(control);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<AccountingPeriodControl>(
        transaction, this.namespace, CONTROL_COLLECTION, control.bookId, control.period.id,
      );
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("A period control already exists for this book and period.", {
          bookId: control.bookId,
          periodId: control.period.id,
        });
      }
      const stored = cloneAndFreeze(control);
      await insertDomainSnapshot(
        transaction, this.namespace, CONTROL_COLLECTION, control.bookId,
        control.period.id, control.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Appends the next period-control snapshot with optimistic version protection. */
  public async appendControl(control: AccountingPeriodControl, expectedVersion: number): Promise<AccountingPeriodControl> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<AccountingPeriodControl>(
        transaction, this.namespace, CONTROL_COLLECTION, control.bookId, control.period.id,
      );
      if (current === undefined || current.value.id !== control.id ||
          current.version !== expectedVersion || control.version !== expectedVersion + 1 ||
          !samePostgreSQLJson(control.events.slice(0, -1), current.value.events) ||
          !samePostgreSQLJson(
            {
              id: current.value.id,
              bookId: current.value.bookId,
              period: current.value.period,
              cutoffs: current.value.cutoffs,
              audit: current.value.audit,
            },
            {
              id: control.id,
              bookId: control.bookId,
              period: control.period,
              cutoffs: control.cutoffs,
              audit: control.audit,
            },
          )) {
        throw new AccountingPersistenceConflictError("Period-control snapshot does not match the expected version or immutable definition.", {
          bookId: control.bookId,
          periodId: control.period.id,
          expectedVersion,
          actualVersion: current?.version,
        });
      }
      const issues = validateAccountingPeriodControl(control);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(control);
      await insertDomainSnapshot(
        transaction, this.namespace, CONTROL_COLLECTION, control.bookId,
        control.period.id, control.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Reads the current control for one book/period pair; missing means legacy ungoverned. */
  public async getControl(bookId: LedgerBookId, periodId: AccountingPeriodControl["period"]["id"]): Promise<AccountingPeriodControl | undefined> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const result = await readLatestDomainSnapshot<AccountingPeriodControl>(
        transaction, this.namespace, CONTROL_COLLECTION, bookId, periodId,
      );
      return result === undefined ? undefined : cloneAndFreeze(result.value);
    }, { mode: "deferred" });
  }

  /** Persists an initial version-one close checklist. */
  public async createChecklist(checklist: PeriodCloseChecklist): Promise<PeriodCloseChecklist> {
    await this.ensureInitialized();
    const issues = validatePeriodCloseChecklist(checklist);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    const scope = postgresqlScopeKey(checklist.bookId, checklist.periodId);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<PeriodCloseChecklist>(
        transaction, this.namespace, CHECKLIST_COLLECTION, scope, checklist.id,
      );
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("A close checklist with this identifier already exists.", {
          checklistId: checklist.id,
        });
      }
      const stored = cloneAndFreeze(checklist);
      await insertDomainSnapshot(
        transaction, this.namespace, CHECKLIST_COLLECTION, scope,
        checklist.id, checklist.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Appends a checklist lifecycle/task snapshot with optimistic version protection. */
  public async appendChecklist(checklist: PeriodCloseChecklist, expectedVersion: number): Promise<PeriodCloseChecklist> {
    await this.ensureInitialized();
    const scope = postgresqlScopeKey(checklist.bookId, checklist.periodId);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<PeriodCloseChecklist>(
        transaction, this.namespace, CHECKLIST_COLLECTION, scope, checklist.id,
      );
      const immutableCurrent = current === undefined ? undefined : {
        id: current.value.id,
        bookId: current.value.bookId,
        periodId: current.value.periodId,
        minimumApprovals: current.value.minimumApprovals,
        audit: current.value.audit,
      };
      const immutableNext = {
        id: checklist.id,
        bookId: checklist.bookId,
        periodId: checklist.periodId,
        minimumApprovals: checklist.minimumApprovals,
        audit: checklist.audit,
      };
      if (current === undefined || current.value.status === "approved" || current.value.status === "rejected" ||
          current.version !== expectedVersion || checklist.version !== expectedVersion + 1 ||
          !samePostgreSQLJson(checklist.events.slice(0, -1), current.value.events) ||
          !samePostgreSQLJson(immutableCurrent, immutableNext)) {
        throw new AccountingPersistenceConflictError("Close-checklist snapshot does not match the expected version or immutable definition.", {
          checklistId: checklist.id,
          expectedVersion,
          actualVersion: current?.version,
        });
      }
      const issues = validatePeriodCloseChecklist(checklist);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(checklist);
      await insertDomainSnapshot(
        transaction, this.namespace, CHECKLIST_COLLECTION, scope,
        checklist.id, checklist.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Reads a checklist by book, period, and ID. */
  public async getChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
  ): Promise<PeriodCloseChecklist | undefined> {
    await this.ensureInitialized();
    const scope = postgresqlScopeKey(bookId, periodId);
    return this.database.transaction(async (transaction) => {
      const result = await readLatestDomainSnapshot<PeriodCloseChecklist>(
        transaction, this.namespace, CHECKLIST_COLLECTION, scope, checklistId,
      );
      return result === undefined ? undefined : cloneAndFreeze(result.value);
    }, { mode: "deferred" });
  }

  /** Persists a pending period-adjustment authorization. */
  public async createAdjustmentAuthorization(authorization: PeriodAdjustmentAuthorization): Promise<PeriodAdjustmentAuthorization> {
    await this.ensureInitialized();
    const issues = validatePeriodAdjustmentAuthorization(authorization);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    const scope = postgresqlScopeKey(authorization.bookId, authorization.periodId);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<PeriodAdjustmentAuthorization>(
        transaction, this.namespace, AUTHORIZATION_COLLECTION, scope, authorization.id,
      );
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("An adjustment authorization with this identifier already exists.", {
          authorizationId: authorization.id,
        });
      }
      const stored = cloneAndFreeze(authorization);
      await insertDomainSnapshot(
        transaction, this.namespace, AUTHORIZATION_COLLECTION, scope,
        authorization.id, authorization.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Appends an authorization decision snapshot with optimistic version protection. */
  public async appendAdjustmentAuthorization(
    authorization: PeriodAdjustmentAuthorization,
    expectedVersion: number,
  ): Promise<PeriodAdjustmentAuthorization> {
    await this.ensureInitialized();
    const scope = postgresqlScopeKey(authorization.bookId, authorization.periodId);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<PeriodAdjustmentAuthorization>(
        transaction, this.namespace, AUTHORIZATION_COLLECTION, scope, authorization.id,
      );
      const immutableCurrent = current === undefined ? undefined : {
        id: current.value.id,
        bookId: current.value.bookId,
        periodId: current.value.periodId,
        kind: current.value.kind,
        journalIds: current.value.journalIds,
        reason: current.value.reason,
        sourceAccountingDate: current.value.sourceAccountingDate ?? null,
        sourcePeriodId: current.value.sourcePeriodId ?? null,
        evidence: current.value.evidence,
        audit: current.value.audit,
      };
      const immutableNext = {
        id: authorization.id,
        bookId: authorization.bookId,
        periodId: authorization.periodId,
        kind: authorization.kind,
        journalIds: authorization.journalIds,
        reason: authorization.reason,
        sourceAccountingDate: authorization.sourceAccountingDate ?? null,
        sourcePeriodId: authorization.sourcePeriodId ?? null,
        evidence: authorization.evidence,
        audit: authorization.audit,
      };
      if (current === undefined || current.value.status !== "pending" ||
          current.version !== expectedVersion || authorization.version !== expectedVersion + 1 ||
          !samePostgreSQLJson(authorization.events.slice(0, -1), current.value.events) ||
          !samePostgreSQLJson(immutableCurrent, immutableNext)) {
        throw new AccountingPersistenceConflictError("Adjustment-authorization snapshot does not match the expected version or immutable request.", {
          authorizationId: authorization.id,
          expectedVersion,
          actualVersion: current?.version,
        });
      }
      const issues = validatePeriodAdjustmentAuthorization(authorization);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(authorization);
      await insertDomainSnapshot(
        transaction, this.namespace, AUTHORIZATION_COLLECTION, scope,
        authorization.id, authorization.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Reads an authorization by its stable ID. */
  public async getAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
  ): Promise<PeriodAdjustmentAuthorization | undefined> {
    await this.ensureInitialized();
    const scope = postgresqlScopeKey(bookId, periodId);
    return this.database.transaction(async (transaction) => {
      const result = await readLatestDomainSnapshot<PeriodAdjustmentAuthorization>(
        transaction, this.namespace, AUTHORIZATION_COLLECTION, scope, authorizationId,
      );
      return result === undefined ? undefined : cloneAndFreeze(result.value);
    }, { mode: "deferred" });
  }

  /** Persists a new recurring journal schedule. */
  public async createRecurringSchedule(schedule: RecurringJournalSchedule): Promise<RecurringJournalSchedule> {
    await this.ensureInitialized();
    const issues = validateRecurringJournalSchedule(schedule);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<RecurringJournalSchedule>(
        transaction, this.namespace, SCHEDULE_COLLECTION, schedule.bookId, schedule.id,
      );
      if (current !== undefined) {
        throw new AccountingPersistenceConflictError("A recurring schedule with this identifier already exists.", {
          scheduleId: schedule.id,
        });
      }
      const stored = cloneAndFreeze(schedule);
      await insertDomainSnapshot(
        transaction, this.namespace, SCHEDULE_COLLECTION, schedule.bookId,
        schedule.id, schedule.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Appends a recurring schedule lifecycle snapshot with optimistic version protection. */
  public async appendRecurringSchedule(
    schedule: RecurringJournalSchedule,
    expectedVersion: number,
  ): Promise<RecurringJournalSchedule> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const current = await readLatestDomainSnapshot<RecurringJournalSchedule>(
        transaction, this.namespace, SCHEDULE_COLLECTION, schedule.bookId, schedule.id,
      );
      const immutableCurrent = current === undefined ? undefined : {
        id: current.value.id,
        bookId: current.value.bookId,
        templateReference: current.value.templateReference,
        frequency: current.value.frequency,
        interval: current.value.interval,
        startDate: current.value.startDate,
        endDateExclusive: current.value.endDateExclusive ?? null,
        monthEndPolicy: current.value.monthEndPolicy,
        audit: current.value.audit,
      };
      const immutableNext = {
        id: schedule.id,
        bookId: schedule.bookId,
        templateReference: schedule.templateReference,
        frequency: schedule.frequency,
        interval: schedule.interval,
        startDate: schedule.startDate,
        endDateExclusive: schedule.endDateExclusive ?? null,
        monthEndPolicy: schedule.monthEndPolicy,
        audit: schedule.audit,
      };
      if (current === undefined || current.version !== expectedVersion ||
          schedule.version !== expectedVersion + 1 ||
          !samePostgreSQLJson(schedule.events.slice(0, -1), current.value.events) ||
          !samePostgreSQLJson(immutableCurrent, immutableNext)) {
        throw new AccountingPersistenceConflictError("Recurring schedule snapshot does not match the expected version or immutable definition.", {
          scheduleId: schedule.id,
          expectedVersion,
          actualVersion: current?.version,
        });
      }
      const issues = validateRecurringJournalSchedule(schedule);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(schedule);
      await insertDomainSnapshot(
        transaction, this.namespace, SCHEDULE_COLLECTION, schedule.bookId,
        schedule.id, schedule.version, stored, { status: stored.status },
      );
      return cloneAndFreeze(stored);
    }, { mode: "immediate" });
  }

  /** Reads a recurring schedule by book and schedule ID. */
  public async getRecurringSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
  ): Promise<RecurringJournalSchedule | undefined> {
    await this.ensureInitialized();
    return this.database.transaction(async (transaction) => {
      const result = await readLatestDomainSnapshot<RecurringJournalSchedule>(
        transaction, this.namespace, SCHEDULE_COLLECTION, bookId, scheduleId,
      );
      return result === undefined ? undefined : cloneAndFreeze(result.value);
    }, { mode: "deferred" });
  }
}

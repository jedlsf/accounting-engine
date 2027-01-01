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
import type { AccountingValidationIssue } from "../../../common/types.js";
import type { AccountingPeriodRepository } from "../../types.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "../../errors.js";
import { runIndexedDBTransaction } from "./database.js";
import {
  insertDomainSnapshot,
  indexedDBScopeKey,
  readLatestDomainSnapshot,
  sameIndexedDBValue,
} from "./repository-utils.js";

const CONTROL_COLLECTION = "period-controls";
const CHECKLIST_COLLECTION = "period-close-checklists";
const AUTHORIZATION_COLLECTION = "period-adjustment-authorizations";
const SCHEDULE_COLLECTION = "recurring-journal-schedules";
const WRITE_STORES = ["domainSnapshots", "domainHeads"] as const;

/** IndexedDB implementation of period controls and close-workflow repositories. */
export class IndexedDBAccountingPeriodRepository implements AccountingPeriodRepository {
  public constructor(
    private readonly database: IDBDatabase,
    private readonly namespace: string,
    private readonly ensureInitialized: () => Promise<void>,
  ) {}

  /** Persists the initial version-one period control. */
  public async createControl(control: AccountingPeriodControl): Promise<AccountingPeriodControl> {
    await this.ensureInitialized();
    const issues = validateAccountingPeriodControl(control);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    return createInitial(this.database, this.namespace, CONTROL_COLLECTION, control.bookId, control.period.id, control);
  }

  /** Appends a period-control snapshot with optimistic version protection. */
  public async appendControl(control: AccountingPeriodControl, expectedVersion: number): Promise<AccountingPeriodControl> {
    await this.ensureInitialized();
    return appendNext(
      this.database,
      this.namespace,
      CONTROL_COLLECTION,
      control.bookId,
      control.period.id,
      control,
      expectedVersion,
      (current) => ({
        id: current.id,
        bookId: current.bookId,
        period: current.period,
        cutoffs: current.cutoffs,
        audit: current.audit,
      }),
      (next) => ({
        id: next.id,
        bookId: next.bookId,
        period: next.period,
        cutoffs: next.cutoffs,
        audit: next.audit,
      }),
      validateAccountingPeriodControl,
    );
  }

  /** Reads the current control for one book/period pair; missing means ungoverned. */
  public async getControl(bookId: LedgerBookId, periodId: AccountingPeriodControl["period"]["id"]): Promise<AccountingPeriodControl | undefined> {
    await this.ensureInitialized();
    return readLatest(
      this.database,
      this.namespace,
      CONTROL_COLLECTION,
      bookId,
      periodId,
    );
  }

  /** Persists an initial version-one close checklist. */
  public async createChecklist(checklist: PeriodCloseChecklist): Promise<PeriodCloseChecklist> {
    await this.ensureInitialized();
    const issues = validatePeriodCloseChecklist(checklist);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    const scope = indexedDBScopeKey(checklist.bookId, checklist.periodId);
    return createInitial(this.database, this.namespace, CHECKLIST_COLLECTION, scope, checklist.id, checklist);
  }

  /** Appends a close-checklist task or lifecycle snapshot with optimistic version protection. */
  public async appendChecklist(checklist: PeriodCloseChecklist, expectedVersion: number): Promise<PeriodCloseChecklist> {
    await this.ensureInitialized();
    const scope = indexedDBScopeKey(checklist.bookId, checklist.periodId);
    return appendNext(
      this.database,
      this.namespace,
      CHECKLIST_COLLECTION,
      scope,
      checklist.id,
      checklist,
      expectedVersion,
      (current) => ({
        id: current.id,
        bookId: current.bookId,
        periodId: current.periodId,
        minimumApprovals: current.minimumApprovals,
        audit: current.audit,
      }),
      (next) => ({
        id: next.id,
        bookId: next.bookId,
        periodId: next.periodId,
        minimumApprovals: next.minimumApprovals,
        audit: next.audit,
      }),
      validatePeriodCloseChecklist,
      (current) => current.status !== "approved" && current.status !== "rejected",
    );
  }

  /** Reads a close checklist by book, period, and checklist ID. */
  public async getChecklist(
    bookId: LedgerBookId,
    periodId: PeriodCloseChecklist["periodId"],
    checklistId: PeriodCloseChecklist["id"],
  ): Promise<PeriodCloseChecklist | undefined> {
    await this.ensureInitialized();
    const scope = indexedDBScopeKey(bookId, periodId);
    return readLatest(this.database, this.namespace, CHECKLIST_COLLECTION, scope, checklistId);
  }

  /** Persists a pending period-adjustment authorization. */
  public async createAdjustmentAuthorization(authorization: PeriodAdjustmentAuthorization): Promise<PeriodAdjustmentAuthorization> {
    await this.ensureInitialized();
    const issues = validatePeriodAdjustmentAuthorization(authorization);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    const scope = indexedDBScopeKey(authorization.bookId, authorization.periodId);
    return createInitial(this.database, this.namespace, AUTHORIZATION_COLLECTION, scope, authorization.id, authorization);
  }

  /** Appends an adjustment authorization decision with optimistic version protection. */
  public async appendAdjustmentAuthorization(
    authorization: PeriodAdjustmentAuthorization,
    expectedVersion: number,
  ): Promise<PeriodAdjustmentAuthorization> {
    await this.ensureInitialized();
    const scope = indexedDBScopeKey(authorization.bookId, authorization.periodId);
    return appendNext(
      this.database,
      this.namespace,
      AUTHORIZATION_COLLECTION,
      scope,
      authorization.id,
      authorization,
      expectedVersion,
      (current) => ({
        id: current.id,
        bookId: current.bookId,
        periodId: current.periodId,
        kind: current.kind,
        journalIds: current.journalIds,
        reason: current.reason,
        sourceAccountingDate: current.sourceAccountingDate ?? null,
        sourcePeriodId: current.sourcePeriodId ?? null,
        evidence: current.evidence,
        audit: current.audit,
      }),
      (next) => ({
        id: next.id,
        bookId: next.bookId,
        periodId: next.periodId,
        kind: next.kind,
        journalIds: next.journalIds,
        reason: next.reason,
        sourceAccountingDate: next.sourceAccountingDate ?? null,
        sourcePeriodId: next.sourcePeriodId ?? null,
        evidence: next.evidence,
        audit: next.audit,
      }),
      validatePeriodAdjustmentAuthorization,
      (current) => current.status === "pending",
    );
  }

  /** Reads an adjustment authorization by book, period, and stable authorization ID. */
  public async getAdjustmentAuthorization(
    bookId: LedgerBookId,
    periodId: PeriodAdjustmentAuthorization["periodId"],
    authorizationId: PeriodAdjustmentAuthorization["id"],
  ): Promise<PeriodAdjustmentAuthorization | undefined> {
    await this.ensureInitialized();
    const scope = indexedDBScopeKey(bookId, periodId);
    return readLatest(this.database, this.namespace, AUTHORIZATION_COLLECTION, scope, authorizationId);
  }

  /** Persists a new recurring journal schedule. */
  public async createRecurringSchedule(schedule: RecurringJournalSchedule): Promise<RecurringJournalSchedule> {
    await this.ensureInitialized();
    const issues = validateRecurringJournalSchedule(schedule);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    return createInitial(this.database, this.namespace, SCHEDULE_COLLECTION, schedule.bookId, schedule.id, schedule);
  }

  /** Appends a recurring schedule lifecycle snapshot with optimistic version protection. */
  public async appendRecurringSchedule(
    schedule: RecurringJournalSchedule,
    expectedVersion: number,
  ): Promise<RecurringJournalSchedule> {
    await this.ensureInitialized();
    return appendNext(
      this.database,
      this.namespace,
      SCHEDULE_COLLECTION,
      schedule.bookId,
      schedule.id,
      schedule,
      expectedVersion,
      (current) => ({
        id: current.id,
        bookId: current.bookId,
        templateReference: current.templateReference,
        frequency: current.frequency,
        interval: current.interval,
        startDate: current.startDate,
        endDateExclusive: current.endDateExclusive ?? null,
        monthEndPolicy: current.monthEndPolicy,
        audit: current.audit,
      }),
      (next) => ({
        id: next.id,
        bookId: next.bookId,
        templateReference: next.templateReference,
        frequency: next.frequency,
        interval: next.interval,
        startDate: next.startDate,
        endDateExclusive: next.endDateExclusive ?? null,
        monthEndPolicy: next.monthEndPolicy,
        audit: next.audit,
      }),
      validateRecurringJournalSchedule,
    );
  }

  /** Reads a recurring schedule by book and schedule ID. */
  public async getRecurringSchedule(
    bookId: LedgerBookId,
    scheduleId: RecurringJournalSchedule["id"],
  ): Promise<RecurringJournalSchedule | undefined> {
    await this.ensureInitialized();
    return readLatest(this.database, this.namespace, SCHEDULE_COLLECTION, bookId, scheduleId);
  }
}

type VersionedRecord = {
  readonly id: string;
  readonly version: number;
  readonly events: readonly unknown[];
};

async function createInitial<T extends VersionedRecord>(
  database: IDBDatabase,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  value: T,
): Promise<T> {
  return runIndexedDBTransaction(database, WRITE_STORES, "readwrite", async (transaction) => {
    const current = await readLatestDomainSnapshot<T>(transaction, namespace, collection, scopeId, recordId);
    if (current !== undefined) {
      throw new AccountingPersistenceConflictError("A period snapshot with this identifier already exists.", {
        collection,
        recordId,
      });
    }
    const stored = cloneAndFreeze(value);
    await insertDomainSnapshot(transaction, namespace, collection, scopeId, recordId, stored.version, stored);
    return cloneAndFreeze(stored);
  });
}

async function appendNext<T extends VersionedRecord>(
  database: IDBDatabase,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
  next: T,
  expectedVersion: number,
  currentImmutable: (current: T) => unknown,
  nextImmutable: (next: T) => unknown,
  validate: (value: T) => readonly AccountingValidationIssue[],
  canAppend: (current: T) => boolean = () => true,
): Promise<T> {
  return runIndexedDBTransaction(database, WRITE_STORES, "readwrite", async (transaction) => {
    const current = await readLatestDomainSnapshot<T>(transaction, namespace, collection, scopeId, recordId);
    if (current === undefined || !canAppend(current.value) ||
        current.version !== expectedVersion || next.version !== expectedVersion + 1 ||
        !sameIndexedDBValue(next.events.slice(0, -1), current.value.events) ||
        !sameIndexedDBValue(currentImmutable(current.value), nextImmutable(next))) {
      throw new AccountingPersistenceConflictError("Period snapshot does not match the expected version or immutable definition.", {
        collection,
        recordId,
        expectedVersion,
        actualVersion: current?.version,
      });
    }
    const issues = validate(next);
    if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
    const stored = cloneAndFreeze(next);
    await insertDomainSnapshot(transaction, namespace, collection, scopeId, recordId, stored.version, stored);
    return cloneAndFreeze(stored);
  });
}

async function readLatest<T extends VersionedRecord>(
  database: IDBDatabase,
  namespace: string,
  collection: string,
  scopeId: string,
  recordId: string,
): Promise<T | undefined> {
  return runIndexedDBTransaction(database, ["domainHeads"], "readonly", async (transaction) => {
    const current = await readLatestDomainSnapshot<T>(transaction, namespace, collection, scopeId, recordId);
    return current === undefined ? undefined : cloneAndFreeze(current.value);
  });
}

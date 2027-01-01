import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { assertJournalPostingAllowed } from "../domains/accounting-periods-and-close/posting-policy.js";
import { AccountingPeriodPostingError } from "../domains/accounting-periods-and-close/errors.js";
import {
  validateAccountingPeriodControl,
  validatePeriodAdjustmentAuthorization,
  validatePeriodCloseChecklist,
  validateRecurringJournalSchedule,
} from "../domains/accounting-periods-and-close/validation.js";
import type {
  AccountingPeriodControl,
  PeriodAdjustmentAuthorization,
  PeriodCloseChecklist,
  RecurringJournalSchedule,
} from "../domains/accounting-periods-and-close/types.js";
import { freezeJournalEntry } from "../domains/journal-accounting/snapshot.js";
import { JournalIdempotencyConflictError } from "../domains/journal-accounting/errors.js";
import { GeneralLedgerProjectionConflictError } from "../domains/general-ledger/errors.js";
import { createGeneralLedgerProjectionFingerprint } from "../domains/general-ledger/projection.js";
import type { JournalEntry, JournalPostingCommitResult, PreparedJournalPostingBatch } from "../domains/journal-accounting/types.js";
import type { LedgerBookId } from "../domains/accounting-foundations/types.js";
import type { GeneralLedgerPosting, GeneralLedgerProjectionCommitResult, LedgerPostingId, PreparedGeneralLedgerProjectionBatch } from "../domains/general-ledger/types.js";
import type {
  AccountingPage,
  AccountingPersistenceAdapter,
  GeneralLedgerQueryFilter,
  JournalQueryFilter,
  GeneralLedgerRepository,
  JournalRepository,
  ReplaceGeneralLedgerProjectionInput,
  AccountingPeriodRepository,
} from "./types.js";
import { AccountingPersistenceConflictError, AccountingPersistenceCursorError, AccountingPersistenceValidationError } from "./errors.js";
import { createInMemoryReportingPersistenceAdapter } from "./reporting-snapshots.js";

const MAX_JOURNAL_POSTING_BATCHES_PER_CALL = 100;
const MAX_JOURNAL_LINES_PER_POSTING_BATCH = 5_000;
const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 500;

interface StoredProjectionBatch {
  readonly fingerprint: string;
  readonly result: GeneralLedgerProjectionCommitResult;
}

interface StoredJournalBatch {
  readonly fingerprint: string;
  readonly result: JournalPostingCommitResult;
}

interface CursorPayload {
  readonly generation: number;
  readonly filter: string;
  readonly after: string;
}

/**
 * Creates a fresh provider-neutral in-memory adapter.
 *
 * The returned adapter owns isolated Maps. No module-level state is shared with
 * other stores. It implements the same immutable snapshot, idempotency, optimistic
 * concurrency, bounded pagination, and rebuild contracts required of custom adapters.
 */
export function createInMemoryAccountingPersistenceAdapter(): AccountingPersistenceAdapter {
  const reporting = createInMemoryReportingPersistenceAdapter();
  const journals = new Map<string, JournalEntry>();
  const journalBatches = new Map<string, StoredJournalBatch>();
  const journalRevisions = new Map<string, number>();
  const ledgerPostings = new Map<string, GeneralLedgerPosting>();
  const projectionBatches = new Map<string, StoredProjectionBatch>();
  const projectionRevisions = new Map<string, number>();
  const periodControls = new Map<string, AccountingPeriodControl>();
  const closeChecklists = new Map<string, PeriodCloseChecklist>();
  const adjustmentAuthorizations = new Map<string, PeriodAdjustmentAuthorization>();
  const recurringSchedules = new Map<string, RecurringJournalSchedule>();

  const journalRepository: JournalRepository = {
    async createDraft(journal) {
      if (journal.status !== "draft" || journal.version !== 1 ||
          journal.posting !== undefined || journal.lifecycleEvents.length !== 1 ||
          journal.lifecycleEvents[0]?.type !== "created" ||
          journal.lifecycleEvents[0]?.toStatus !== "draft") {
        throw new AccountingPersistenceValidationError([{
          code: "inconsistent",
          path: "journal",
          message: "Only an initial version-one draft with one creation event can be created.",
        }]);
      }
      const key = journalKey(journal.bookId, journal.id);
      if (journals.has(key)) {
        throw new AccountingPersistenceConflictError("A journal with this identifier already exists.", {
          bookId: journal.bookId,
          journalId: journal.id,
        });
      }
      const stored = freezeJournalEntry(journal);
      journals.set(key, stored);
      bump(journalRevisions, journal.bookId);
      return freezeJournalEntry(stored);
    },

    async appendSnapshot(journal, expectedVersion) {
      const key = journalKey(journal.bookId, journal.id);
      const current = journals.get(key);
      if (current === undefined) {
        throw new AccountingPersistenceConflictError("The journal snapshot to transition was not found.", {
          bookId: journal.bookId,
          journalId: journal.id,
        });
      }
      if (!Number.isSafeInteger(expectedVersion) ||
          current.version !== expectedVersion ||
          journal.version !== expectedVersion + 1) {
        throw new AccountingPersistenceConflictError("Journal snapshot version does not match the expected version.", {
          bookId: journal.bookId,
          journalId: journal.id,
          expectedVersion,
          actualVersion: current.version,
        });
      }
      if (current.status === "posted" || current.status === "reversed" ||
          journal.status === "posted" || journal.status === "reversed" ||
          journal.posting !== undefined ||
          journalContentFingerprint(current) !== journalContentFingerprint(journal) ||
          journal.lifecycleEvents.length !== current.lifecycleEvents.length + 1 ||
          !sameJson(journal.lifecycleEvents.slice(0, -1), current.lifecycleEvents)) {
        throw new AccountingPersistenceValidationError([{
          code: "inconsistent",
          path: "journal",
          message: "A lifecycle append must preserve accounting content and append exactly one pre-posting event.",
        }]);
      }
      const event = journal.lifecycleEvents[journal.lifecycleEvents.length - 1];
      if (event === undefined || event.fromStatus !== current.status || event.toStatus !== journal.status ||
          !isAllowedJournalTransition(current.status, journal.status, event.type)) {
        throw new AccountingPersistenceValidationError([{
          code: "inconsistent",
          path: "journal.lifecycleEvents",
          message: "The appended lifecycle event must describe the stored-to-new status transition.",
        }]);
      }
      const stored = freezeJournalEntry(journal);
      journals.set(key, stored);
      bump(journalRevisions, journal.bookId);
      return freezeJournalEntry(stored);
    },

    async getJournal(bookId, journalId) {
      const journal = journals.get(journalKey(bookId, journalId));
      return journal === undefined ? undefined : freezeJournalEntry(journal);
    },

    async queryJournals(filter) {
      validateDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
      const limit = pageLimit(filter.limit);
      const signature = stableJson({
        bookId: filter.bookId,
        accountingPeriodId: filter.accountingPeriodId ?? null,
        statuses: filter.statuses === undefined ? null : [...filter.statuses].sort(),
        accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
        accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
      });
      const generation = getRevision(journalRevisions, filter.bookId);
      const after = readCursor(filter.cursor, generation, signature);
      const matches = [...journals.values()]
        .filter((journal) => journal.bookId === filter.bookId)
        .filter((journal) => filter.accountingPeriodId === undefined ||
          journal.accountingPeriodId === filter.accountingPeriodId)
        .filter((journal) => filter.statuses === undefined || filter.statuses.includes(journal.status))
        .filter((journal) => filter.accountingDateFromInclusive === undefined ||
          journal.accountingDate >= filter.accountingDateFromInclusive)
        .filter((journal) => filter.accountingDateToExclusive === undefined ||
          journal.accountingDate < filter.accountingDateToExclusive)
        .sort((left, right) => left.id.localeCompare(right.id))
        .filter((journal) => after === undefined || journal.id.localeCompare(after) > 0);
      const items = matches.slice(0, limit).map((journal) => freezeJournalEntry(journal));
      const nextCursor = matches.length > limit && items.length > 0
        ? writeCursor(generation, signature, items[items.length - 1]!.id)
        : undefined;
      return Object.freeze({
        items: Object.freeze(items),
        ...(nextCursor === undefined ? {} : { nextCursor }),
      });
    },

    async getRevision(bookId) {
      return getRevision(journalRevisions, bookId);
    },

    async commitBatch(batch: PreparedJournalPostingBatch) {
      const batchKey = journalBatchKey(batch.bookId, batch.idempotencyKey);
      for (const [storedKey, storedBatch] of journalBatches.entries()) {
        if (storedKey !== batchKey && storedBatch.result.batchId === batch.id) {
          throw new AccountingPersistenceConflictError("A posting batch identifier cannot be reused with another idempotency key.", {
            bookId: batch.bookId,
            batchId: batch.id,
          });
        }
      }
      const prior = journalBatches.get(batchKey);
      if (prior !== undefined) {
        const sameBatchPayload =
          prior.result.batchId === batch.id &&
          sameJson(prior.result.journals.map(journalSnapshot), batch.journals.map(journalSnapshot)) &&
          sameJson(prior.result.reversedOriginals.map(journalSnapshot), batch.reversedOriginals.map(journalSnapshot));
        if (prior.fingerprint !== batch.requestFingerprint || !sameBatchPayload) {
          throw new JournalIdempotencyConflictError(batch.bookId, batch.idempotencyKey);
        }
        return cloneJournalCommitResult(prior.result, "replayed");
      }

      if (batch.journals.length === 0 || batch.journals.length > MAX_JOURNAL_POSTING_BATCHES_PER_CALL) {
        throw new AccountingPersistenceValidationError([{
          code: "resource-limit",
          path: "journals",
          message: `A committed journal batch must contain between 1 and ${MAX_JOURNAL_POSTING_BATCHES_PER_CALL} journals.`,
        }]);
      }
      if (batch.id.length === 0 || batch.idempotencyKey.length === 0 ||
          batch.idempotencyKey.length > 128 ||
          !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(batch.idempotencyKey) ||
          batch.requestFingerprint.length === 0) {
        throw new AccountingPersistenceValidationError([{
          code: "invalid-format",
          path: "batch",
          message: "Posting batch ID, fingerprint, and 1–128 character idempotency key are required.",
        }]);
      }
      const seenJournalIds = new Set<string>();
      let totalLines = 0;
      for (const [index, posted] of batch.journals.entries()) {
        if (posted.bookId !== batch.bookId || posted.status !== "posted" ||
            posted.posting === undefined ||
            posted.posting.batchId !== batch.id ||
            posted.posting.idempotencyKey !== batch.idempotencyKey ||
            posted.posting.requestFingerprint !== batch.requestFingerprint ||
            seenJournalIds.has(posted.id) ||
            !isValidPostedJournal(posted)) {
          throw new AccountingPersistenceValidationError([{
            code: "inconsistent",
            path: `journals[${index}]`,
            message: "Committed journals must be unique, posted, and match the batch metadata.",
          }]);
        }
        seenJournalIds.add(posted.id);
        totalLines += posted.lines.length;
        if (totalLines > MAX_JOURNAL_LINES_PER_POSTING_BATCH) {
          throw new AccountingPersistenceValidationError([{
            code: "resource-limit",
            path: "journals",
            message: `A posting batch may contain at most ${MAX_JOURNAL_LINES_PER_POSTING_BATCH} journal lines.`,
          }]);
        }
        const existing = journals.get(journalKey(batch.bookId, posted.id));
        const postedEvent = posted.lifecycleEvents[posted.lifecycleEvents.length - 1];
        if (existing === undefined ||
            existing.status !== "approved" ||
            existing.version + 1 !== posted.version ||
            journalContentFingerprint(existing) !== journalContentFingerprint(posted) ||
            posted.lifecycleEvents.length !== existing.lifecycleEvents.length + 1 ||
            !sameJson(posted.lifecycleEvents.slice(0, -1), existing.lifecycleEvents) ||
            postedEvent?.type !== "posted" ||
            postedEvent.fromStatus !== "approved" ||
            postedEvent.toStatus !== "posted" ||
            postedEvent.postingBatchId !== batch.id ||
            postedEvent.occurredAt !== posted.posting.postedAt ||
            !sameJson(postedEvent.actor, posted.posting.postedBy) ||
            posted.posting.postedAt !== batch.occurredAt ||
            !sameJson(posted.posting.postedBy, batch.actor)) {
          throw new AccountingPersistenceConflictError("The journal is not at the approved version expected by the posting batch.", {
            bookId: batch.bookId,
            journalId: posted.id,
            currentVersion: existing?.version,
            postedVersion: posted.version,
          });
        }
      }

      const seenOriginals = new Set<string>();
      for (const [index, reversed] of batch.reversedOriginals.entries()) {
        const key = journalKey(batch.bookId, reversed.id);
        const current = journals.get(key);
        const reversalJournal = batch.journals.find((journal) => journal.id === reversed.reversedByJournalId);
        const reversedEvent = reversed.lifecycleEvents[reversed.lifecycleEvents.length - 1];
        if (current === undefined || current.status !== "posted" ||
            current.reversedByJournalId !== undefined ||
            reversed.status !== "reversed" ||
            reversed.version !== current.version + 1 ||
            reversed.reversedByJournalId === undefined ||
            reversalJournal === undefined ||
            reversalJournal.journalType !== "reversal" ||
            reversalJournal.reversalOfJournalId !== reversed.id ||
            !reversalLinesMatch(reversalJournal, current) ||
            reversed.lifecycleEvents.length !== current.lifecycleEvents.length + 1 ||
            !sameJson(reversed.lifecycleEvents.slice(0, -1), current.lifecycleEvents) ||
            reversedEvent?.type !== "reversed" ||
            reversedEvent.fromStatus !== "posted" ||
            reversedEvent.toStatus !== "reversed" ||
            reversedEvent.relatedJournalId !== reversalJournal.id ||
            reversedEvent.occurredAt !== batch.occurredAt ||
            !sameJson(reversedEvent.actor, batch.actor) ||
            journalContentFingerprint(current) !== journalContentFingerprint(reversed) ||
            seenOriginals.has(reversed.id)) {
          throw new AccountingPersistenceConflictError("A reversal requires the current posted original journal and its next reversed snapshot.", {
            bookId: batch.bookId,
            journalId: reversed.id,
            reversalIndex: index,
          });
        }
        seenOriginals.add(reversed.id);
      }

      const reversalCount = batch.journals.filter((journal) => journal.journalType === "reversal").length;
      if (reversalCount !== batch.reversedOriginals.length) {
        throw new AccountingPersistenceValidationError([{
          code: "inconsistent",
          path: "reversedOriginals",
          message: "Every reversal journal must atomically update exactly one original journal.",
        }]);
      }
      const periodReferences = batch.periodPostingReferences ?? [];
      if (periodReferences.length !== batch.journals.length) {
        throw new AccountingPersistenceValidationError([{
          code: "inconsistent",
          path: "periodPostingReferences",
          message: "Every journal in a posting batch must carry exactly one period-policy reference record.",
        }]);
      }
      const referencesByJournal = new Map(periodReferences.map((reference) => [reference.journalId, reference] as const));
      if (referencesByJournal.size !== batch.journals.length) {
        throw new AccountingPersistenceValidationError([{
          code: "duplicate",
          path: "periodPostingReferences",
          message: "Period-policy reference journal IDs must be unique and match the prepared journals.",
        }]);
      }
      for (const journal of batch.journals) {
        const reference = referencesByJournal.get(journal.id);
        if (reference === undefined) {
          throw new AccountingPersistenceValidationError([{ code: "missing-reference", path: "periodPostingReferences", message: "A journal is missing its period-policy reference record." }]);
        }
        const control = periodControls.get(periodControlKey(journal.bookId, journal.accountingPeriodId));
        const authorization = reference.adjustmentAuthorizationId === undefined
          ? undefined
          : adjustmentAuthorizations.get(adjustmentAuthorizationKey(journal.bookId, journal.accountingPeriodId, reference.adjustmentAuthorizationId));
        const checklist = reference.closeChecklistId === undefined
          ? undefined
          : closeChecklists.get(closeChecklistKey(journal.bookId, journal.accountingPeriodId, reference.closeChecklistId));
        if (reference.adjustmentAuthorizationId !== undefined && authorization === undefined) {
          throw new AccountingPeriodPostingError("Referenced period adjustment authorization was not found.", { journalId: journal.id, authorizationId: reference.adjustmentAuthorizationId });
        }
        if (reference.closeChecklistId !== undefined && checklist === undefined) {
          throw new AccountingPeriodPostingError("Referenced close checklist was not found.", { journalId: journal.id, checklistId: reference.closeChecklistId });
        }
        assertJournalPostingAllowed({
          journal,
          occurredAt: batch.occurredAt,
          ...(control === undefined ? {} : { control }),
          ...(authorization === undefined ? {} : { adjustmentAuthorization: authorization }),
          ...(checklist === undefined ? {} : { closeChecklist: checklist }),
        });
      }

      const result: JournalPostingCommitResult = Object.freeze({
        outcome: "committed",
        batchId: batch.id,
        requestFingerprint: batch.requestFingerprint,
        journals: Object.freeze(batch.journals.map((journal) => freezeJournalEntry(journal))),
        reversedOriginals: Object.freeze(batch.reversedOriginals.map((journal) => freezeJournalEntry(journal))),
      });

      // All validation is complete. The following synchronous map writes are atomic
      // from this adapter's event-loop perspective; no await occurs within the mutation.
      for (const journal of result.journals) {
        journals.set(journalKey(batch.bookId, journal.id), journal);
      }
      for (const journal of result.reversedOriginals) {
        journals.set(journalKey(batch.bookId, journal.id), journal);
      }
      journalBatches.set(batchKey, { fingerprint: batch.requestFingerprint, result });
      bump(journalRevisions, batch.bookId);
      return cloneJournalCommitResult(result, "committed");
    },
  };

  const periodRepository: AccountingPeriodRepository = {
    async createControl(control) {
      const issues = validateAccountingPeriodControl(control);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const key = periodControlKey(control.bookId, control.period.id);
      if (periodControls.has(key)) throw new AccountingPersistenceConflictError("A period control already exists for this book and period.", { bookId: control.bookId, periodId: control.period.id });
      const stored = cloneAndFreeze(control);
      periodControls.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async appendControl(control, expectedVersion) {
      const key = periodControlKey(control.bookId, control.period.id);
      const current = periodControls.get(key);
      if (current === undefined || current.id !== control.id || current.version !== expectedVersion || control.version !== expectedVersion + 1 ||
          !sameJson(control.events.slice(0, -1), current.events) ||
          !sameJson({ id: current.id, bookId: current.bookId, period: current.period, cutoffs: current.cutoffs, audit: current.audit },
            { id: control.id, bookId: control.bookId, period: control.period, cutoffs: control.cutoffs, audit: control.audit })) {
        throw new AccountingPersistenceConflictError("Period-control snapshot does not match the expected version or immutable definition.", { bookId: control.bookId, periodId: control.period.id, expectedVersion, actualVersion: current?.version });
      }
      const issues = validateAccountingPeriodControl(control);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(control);
      periodControls.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async getControl(bookId, periodId) {
      const control = periodControls.get(periodControlKey(bookId, periodId));
      return control === undefined ? undefined : cloneAndFreeze(control);
    },
    async createChecklist(checklist) {
      const issues = validatePeriodCloseChecklist(checklist);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const key = closeChecklistKey(checklist.bookId, checklist.periodId, checklist.id);
      if (closeChecklists.has(key)) throw new AccountingPersistenceConflictError("A close checklist with this identifier already exists.", { checklistId: checklist.id });
      const stored = cloneAndFreeze(checklist);
      closeChecklists.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async appendChecklist(checklist, expectedVersion) {
      const key = closeChecklistKey(checklist.bookId, checklist.periodId, checklist.id);
      const current = closeChecklists.get(key);
      const immutableCurrent = current === undefined ? undefined : { id: current.id, bookId: current.bookId, periodId: current.periodId, minimumApprovals: current.minimumApprovals, audit: current.audit };
      const immutableNext = { id: checklist.id, bookId: checklist.bookId, periodId: checklist.periodId, minimumApprovals: checklist.minimumApprovals, audit: checklist.audit };
      if (current === undefined || current.status === "approved" || current.status === "rejected" || current.version !== expectedVersion || checklist.version !== expectedVersion + 1 ||
          !sameJson(checklist.events.slice(0, -1), current.events) || !sameJson(immutableCurrent, immutableNext)) {
        throw new AccountingPersistenceConflictError("Close-checklist snapshot does not match the expected version or immutable definition.", { checklistId: checklist.id, expectedVersion, actualVersion: current?.version });
      }
      const issues = validatePeriodCloseChecklist(checklist);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(checklist);
      closeChecklists.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async getChecklist(bookId, periodId, checklistId) {
      const value = closeChecklists.get(closeChecklistKey(bookId, periodId, checklistId));
      return value === undefined ? undefined : cloneAndFreeze(value);
    },
    async createAdjustmentAuthorization(authorization) {
      const issues = validatePeriodAdjustmentAuthorization(authorization);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const key = adjustmentAuthorizationKey(authorization.bookId, authorization.periodId, authorization.id);
      if (adjustmentAuthorizations.has(key)) throw new AccountingPersistenceConflictError("An adjustment authorization with this identifier already exists.", { authorizationId: authorization.id });
      const stored = cloneAndFreeze(authorization);
      adjustmentAuthorizations.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async appendAdjustmentAuthorization(authorization, expectedVersion) {
      const key = adjustmentAuthorizationKey(authorization.bookId, authorization.periodId, authorization.id);
      const current = adjustmentAuthorizations.get(key);
      if (current === undefined || current.status !== "pending" || current.version !== expectedVersion || authorization.version !== expectedVersion + 1 ||
          !sameJson(authorization.events.slice(0, -1), current.events) ||
          !sameJson({ id: current.id, bookId: current.bookId, periodId: current.periodId, kind: current.kind, journalIds: current.journalIds, reason: current.reason, sourceAccountingDate: current.sourceAccountingDate ?? null, sourcePeriodId: current.sourcePeriodId ?? null, evidence: current.evidence, audit: current.audit },
            { id: authorization.id, bookId: authorization.bookId, periodId: authorization.periodId, kind: authorization.kind, journalIds: authorization.journalIds, reason: authorization.reason, sourceAccountingDate: authorization.sourceAccountingDate ?? null, sourcePeriodId: authorization.sourcePeriodId ?? null, evidence: authorization.evidence, audit: authorization.audit })) {
        throw new AccountingPersistenceConflictError("Adjustment-authorization snapshot does not match the expected version or immutable request.", { authorizationId: authorization.id, expectedVersion, actualVersion: current?.version });
      }
      const issues = validatePeriodAdjustmentAuthorization(authorization);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(authorization);
      adjustmentAuthorizations.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async getAdjustmentAuthorization(bookId, periodId, authorizationId) {
      const value = adjustmentAuthorizations.get(adjustmentAuthorizationKey(bookId, periodId, authorizationId));
      return value === undefined ? undefined : cloneAndFreeze(value);
    },
    async createRecurringSchedule(schedule) {
      const issues = validateRecurringJournalSchedule(schedule);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const key = recurringScheduleKey(schedule.bookId, schedule.id);
      if (recurringSchedules.has(key)) throw new AccountingPersistenceConflictError("A recurring schedule with this identifier already exists.", { scheduleId: schedule.id });
      const stored = cloneAndFreeze(schedule);
      recurringSchedules.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async appendRecurringSchedule(schedule, expectedVersion) {
      const key = recurringScheduleKey(schedule.bookId, schedule.id);
      const current = recurringSchedules.get(key);
      const immutableCurrent = current === undefined ? undefined : { id: current.id, bookId: current.bookId, templateReference: current.templateReference, frequency: current.frequency, interval: current.interval, startDate: current.startDate, endDateExclusive: current.endDateExclusive ?? null, monthEndPolicy: current.monthEndPolicy, audit: current.audit };
      const immutableNext = { id: schedule.id, bookId: schedule.bookId, templateReference: schedule.templateReference, frequency: schedule.frequency, interval: schedule.interval, startDate: schedule.startDate, endDateExclusive: schedule.endDateExclusive ?? null, monthEndPolicy: schedule.monthEndPolicy, audit: schedule.audit };
      if (current === undefined || current.version !== expectedVersion || schedule.version !== expectedVersion + 1 ||
          !sameJson(schedule.events.slice(0, -1), current.events) || !sameJson(immutableCurrent, immutableNext)) {
        throw new AccountingPersistenceConflictError("Recurring schedule snapshot does not match the expected version or immutable definition.", { scheduleId: schedule.id, expectedVersion, actualVersion: current?.version });
      }
      const issues = validateRecurringJournalSchedule(schedule);
      if (issues.length > 0) throw new AccountingPersistenceValidationError(issues);
      const stored = cloneAndFreeze(schedule);
      recurringSchedules.set(key, stored);
      return cloneAndFreeze(stored);
    },
    async getRecurringSchedule(bookId, scheduleId) {
      const value = recurringSchedules.get(recurringScheduleKey(bookId, scheduleId));
      return value === undefined ? undefined : cloneAndFreeze(value);
    },
  };

  const generalLedgerRepository: GeneralLedgerRepository = {
    async appendBatch(batch) {
      const key = projectionBatchKey(batch.bookId, batch.id);
      const prior = projectionBatches.get(key);
      if (prior !== undefined) {
        if (prior.fingerprint !== batch.requestFingerprint) {
          throw new GeneralLedgerProjectionConflictError(batch.bookId, batch.id);
        }
        validateProjectionBatch(batch);
        if (!sameJson(
          prior.result.postings.map(ledgerPostingSnapshot),
          batch.postings.map(ledgerPostingSnapshot),
        )) {
          throw new GeneralLedgerProjectionConflictError(batch.bookId, batch.id);
        }
        return cloneLedgerCommitResult(prior.result, "replayed");
      }
      validateProjectionBatch(batch);
      const prepared: GeneralLedgerPosting[] = batch.postings.map(cloneLedgerPosting);
      const uniqueKeys = new Set<string>();
      for (const posting of prepared) {
        const key = postingKey(posting.bookId, posting.id);
        if (uniqueKeys.has(key) || ledgerPostings.has(key)) {
          throw new AccountingPersistenceConflictError("A General Ledger posting with this source identity already exists.", {
            bookId: posting.bookId,
            journalId: posting.journalId,
            journalLineId: posting.journalLineId,
          });
        }
        uniqueKeys.add(key);
      }
      const result: GeneralLedgerProjectionCommitResult = Object.freeze({
        outcome: "committed",
        batchId: batch.id,
        requestFingerprint: batch.requestFingerprint,
        postings: Object.freeze(prepared),
      });
      for (const posting of prepared) {
        ledgerPostings.set(postingKey(posting.bookId, posting.id), posting);
      }
      projectionBatches.set(key, { fingerprint: batch.requestFingerprint, result });
      bump(projectionRevisions, batch.bookId);
      return cloneLedgerCommitResult(result, "committed");
    },

    async getPosting(bookId, id) {
      const posting = ledgerPostings.get(postingKey(bookId, id));
      return posting === undefined ? undefined : cloneLedgerPosting(posting);
    },

    async queryPostings(filter) {
      validateDateRange(filter.accountingDateFromInclusive, filter.accountingDateToExclusive);
      const limit = pageLimit(filter.limit);
      const signature = stableJson({
        bookId: filter.bookId,
        accountingPeriodId: filter.accountingPeriodId ?? null,
        accountIds: filter.accountIds === undefined ? null : [...filter.accountIds].sort(),
        accountingDateFromInclusive: filter.accountingDateFromInclusive ?? null,
        accountingDateToExclusive: filter.accountingDateToExclusive ?? null,
        dimensionFilters: filter.dimensionFilters === undefined
          ? null
          : [...filter.dimensionFilters].sort((left, right) =>
              left.dimensionId.localeCompare(right.dimensionId) ||
              left.valueCode.localeCompare(right.valueCode)),
      });
      const generation = getRevision(projectionRevisions, filter.bookId);
      const after = readCursor(filter.cursor, generation, signature);
      const matches = [...ledgerPostings.values()]
        .filter((posting) => posting.bookId === filter.bookId)
        .filter((posting) => filter.accountingPeriodId === undefined ||
          posting.accountingPeriodId === filter.accountingPeriodId)
        .filter((posting) => filter.accountIds === undefined || filter.accountIds.includes(posting.accountId))
        .filter((posting) => filter.accountingDateFromInclusive === undefined ||
          posting.accountingDate >= filter.accountingDateFromInclusive)
        .filter((posting) => filter.accountingDateToExclusive === undefined ||
          posting.accountingDate < filter.accountingDateToExclusive)
        .filter((posting) => matchesDimensions(posting, filter.dimensionFilters))
        .sort(comparePostings)
        .filter((posting) => after === undefined || postingSortKey(posting).localeCompare(after) > 0);
      const items = matches.slice(0, limit).map(cloneLedgerPosting);
      const nextCursor = matches.length > limit && items.length > 0
        ? writeCursor(generation, signature, postingSortKey(items[items.length - 1]!))
        : undefined;
      return Object.freeze({
        items: Object.freeze(items),
        ...(nextCursor === undefined ? {} : { nextCursor }),
      });
    },

    async getProjectionRevision(bookId) {
      return getRevision(projectionRevisions, bookId);
    },

    async replaceProjection(input: ReplaceGeneralLedgerProjectionInput) {
      const rebuild = input.rebuild;
      if (!Number.isSafeInteger(rebuild.sourceHistoryRevision) ||
          rebuild.sourceHistoryRevision < 0 ||
          rebuild.sourceHistoryFingerprint.length === 0 ||
          rebuild.postings.length > 1_000_000) {
        throw new AccountingPersistenceValidationError([{
          code: "resource-limit",
          path: "rebuild",
          message: "A rebuild requires a non-negative source revision, source fingerprint, and at most 1,000,000 postings.",
        }]);
      }
      const currentProjectionRevision = getRevision(projectionRevisions, rebuild.bookId);
      const currentJournalRevision = getRevision(journalRevisions, rebuild.bookId);
      if (input.expectedProjectionRevision !== currentProjectionRevision ||
          rebuild.sourceHistoryRevision !== currentJournalRevision) {
        throw new AccountingPersistenceConflictError("The source journal history or ledger projection changed while the rebuild was being prepared.", {
          bookId: rebuild.bookId,
          expectedProjectionRevision: input.expectedProjectionRevision,
          actualProjectionRevision: currentProjectionRevision,
          expectedJournalRevision: rebuild.sourceHistoryRevision,
          actualJournalRevision: currentJournalRevision,
        });
      }

      const prepared: GeneralLedgerPosting[] = [];
      const nextKeys = new Set<string>();
      for (const posting of rebuild.postings) {
        const key = postingKey(posting.bookId, posting.id);
        if (posting.bookId !== rebuild.bookId || nextKeys.has(key) ||
            !isValidLedgerPosting(posting, rebuild.bookId)) {
          throw new AccountingPersistenceValidationError([{
            code: "inconsistent",
            path: "rebuild.postings",
            message: "A rebuild must contain unique, valid postings for exactly one ledger book.",
          }]);
        }
        nextKeys.add(key);
        prepared.push(cloneLedgerPosting(posting));
      }

      // Prepare source-batch replay records before mutating any stored collection.
      const postingsByBatch = new Map<string, GeneralLedgerPosting[]>();
      for (const posting of prepared) {
        const group = postingsByBatch.get(posting.sourceJournalBatchId) ?? [];
        group.push(posting);
        postingsByBatch.set(posting.sourceJournalBatchId, group);
      }
      const replayRecords: Array<{ readonly key: string; readonly record: StoredProjectionBatch }> = [];
      for (const [batchId, batchPostings] of postingsByBatch.entries()) {
        const first = batchPostings[0];
        if (first === undefined ||
            batchPostings.some((posting) =>
              posting.sourceJournalRequestFingerprint !== first.sourceJournalRequestFingerprint)) {
          throw new AccountingPersistenceValidationError([{
            code: "inconsistent",
            path: "rebuild.postings",
            message: "Postings from one source journal batch must carry the same source request fingerprint.",
          }]);
        }
        const requestFingerprint = createGeneralLedgerProjectionFingerprint({
          id: first.sourceJournalBatchId,
          bookId: rebuild.bookId,
          sourceJournalRequestFingerprint: first.sourceJournalRequestFingerprint,
          postings: batchPostings,
        });
        const result: GeneralLedgerProjectionCommitResult = Object.freeze({
          outcome: "committed",
          batchId: first.sourceJournalBatchId,
          requestFingerprint,
          postings: Object.freeze(batchPostings.map(cloneLedgerPosting)),
        });
        replayRecords.push({
          key: projectionBatchKey(rebuild.bookId, batchId),
          record: { fingerprint: requestFingerprint, result },
        });
      }

      // This replaces only derived General Ledger rows. Journal history is untouched.
      for (const [key, posting] of ledgerPostings.entries()) {
        if (posting.bookId === rebuild.bookId) ledgerPostings.delete(key);
      }
      for (const posting of prepared) {
        ledgerPostings.set(postingKey(posting.bookId, posting.id), posting);
      }
      const batchPrefix = `${rebuild.bookId}\u0000`;
      for (const key of projectionBatches.keys()) {
        if (key.startsWith(batchPrefix)) projectionBatches.delete(key);
      }
      for (const entry of replayRecords) {
        projectionBatches.set(entry.key, entry.record);
      }
      const projectionRevision = bump(projectionRevisions, rebuild.bookId);
      return Object.freeze({
        outcome: "rebuilt",
        projectionRevision,
        postingCount: prepared.length,
      });
    },
  };

  return Object.freeze({
    journals: journalRepository,
    generalLedger: generalLedgerRepository,
    periods: periodRepository,
    reporting,
  });
}

function isValidLedgerPosting(
  posting: GeneralLedgerPosting,
  bookId: LedgerBookId,
  sourceBatchId?: string,
): boolean {
  const supportedTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
  return posting.bookId === bookId &&
    posting.id.journalId === posting.journalId &&
    posting.id.journalLineId === posting.journalLineId &&
    typeof posting.journalId === "string" && posting.journalId.length > 0 &&
    typeof posting.journalLineId === "string" && posting.journalLineId.length > 0 &&
    Number.isSafeInteger(posting.lineNumber) && posting.lineNumber >= 1 &&
    (posting.side === "debit" || posting.side === "credit") &&
    supportedTypes.includes(posting.journalType) &&
    supportedTypes.includes(posting.effectiveJournalType) &&
    (posting.journalType === "reversal"
      ? posting.reversalOfJournalId !== undefined
      : posting.reversalOfJournalId === undefined) &&
    posting.currencyCode.length > 0 &&
    posting.sourceJournalBatchId.length > 0 &&
    (sourceBatchId === undefined || posting.sourceJournalBatchId === sourceBatchId) &&
    posting.sourceJournalRequestFingerprint.length > 0 &&
    typeof posting.postedAt === "string" && posting.postedAt.length > 0 &&
    typeof posting.postedBy.id === "string" && posting.postedBy.id.length > 0 &&
    (posting.postedBy.kind === "user" ||
      posting.postedBy.kind === "system" ||
      posting.postedBy.kind === "service" ||
      posting.postedBy.kind === "integration") &&
    Array.isArray(posting.dimensions) &&
    posting.amount instanceof MajikMoney &&
    posting.amount.toMinorBigInt() > 0n &&
    posting.amount.currency.code === posting.currencyCode;
}

function validateProjectionBatch(batch: {
  readonly bookId: LedgerBookId;
  readonly id: PreparedGeneralLedgerProjectionBatch["id"];
  readonly sourceJournalRequestFingerprint: string;
  readonly requestFingerprint: string;
  readonly postings: readonly GeneralLedgerPosting[];
}): void {
  if (batch.postings.length === 0 || batch.postings.length > 5_000) {
    throw new AccountingPersistenceValidationError([{
      code: "resource-limit",
      path: "postings",
      message: "A General Ledger projection batch must contain between 1 and 5,000 postings.",
    }]);
  }
  const invalid = batch.postings.find((posting) =>
    !isValidLedgerPosting(posting, batch.bookId, batch.id) ||
    posting.sourceJournalRequestFingerprint !== batch.sourceJournalRequestFingerprint);
  if (invalid !== undefined) {
    throw new AccountingPersistenceValidationError([{
      code: "inconsistent",
      path: "postings",
      message: "Every projection posting must match its source batch/book and contain a positive MajikMoney amount.",
    }]);
  }
  if (batch.requestFingerprint.length === 0 || batch.sourceJournalRequestFingerprint.length === 0 ||
      batch.requestFingerprint !== createGeneralLedgerProjectionFingerprint(batch)) {
    throw new AccountingPersistenceValidationError([{
      code: "inconsistent",
      path: "requestFingerprint",
      message: "Projection fingerprint must match the complete canonical posting payload.",
    }]);
  }
}

function cloneLedgerPosting(posting: GeneralLedgerPosting): GeneralLedgerPosting {
  const amount = MajikMoney.fromMinor(posting.amount.toMinorString(), posting.currencyCode);
  Object.freeze(amount);
  return Object.freeze({
    ...posting,
    id: Object.freeze({ ...posting.id }),
    amount,
    dimensions: Object.freeze(posting.dimensions.map((item) => Object.freeze({ ...item }))),
    postedBy: Object.freeze({ ...posting.postedBy }),
  });
}

function cloneJournalCommitResult(
  result: JournalPostingCommitResult,
  outcome: "committed" | "replayed",
): JournalPostingCommitResult {
  return Object.freeze({
    ...result,
    outcome,
    journals: Object.freeze(result.journals.map(freezeJournalEntry)),
    reversedOriginals: Object.freeze(result.reversedOriginals.map(freezeJournalEntry)),
  });
}

function cloneLedgerCommitResult(
  result: GeneralLedgerProjectionCommitResult,
  outcome: "committed" | "replayed",
): GeneralLedgerProjectionCommitResult {
  return Object.freeze({
    ...result,
    outcome,
    postings: Object.freeze(result.postings.map(cloneLedgerPosting)),
  });
}

function isValidPostedJournal(journal: JournalEntry): boolean {
  const supportedTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
  if (journal.status !== "posted" ||
      journal.posting === undefined ||
      journal.reversedByJournalId !== undefined ||
      !supportedTypes.includes(journal.journalType) ||
      journal.lines.length < 2 ||
      journal.lines.length > 5_000 ||
      journal.lifecycleEvents.length < 2) {
    return false;
  }
  if (journal.journalType === "reversal" && journal.reversalOfJournalId === undefined) return false;
  if (journal.journalType !== "reversal" && journal.reversalOfJournalId !== undefined) return false;

  let debitMinor = 0n;
  let creditMinor = 0n;
  let currencyCode: string | undefined;
  const lineIds = new Set<string>();
  const lineNumbers = new Set<number>();
  for (const line of journal.lines) {
    if (typeof line.id !== "string" || line.id.length === 0 ||
        typeof line.accountId !== "string" || line.accountId.length === 0 ||
        !Number.isSafeInteger(line.lineNumber) || line.lineNumber < 1 ||
        lineIds.has(line.id) || lineNumbers.has(line.lineNumber) ||
        !(line.amount instanceof MajikMoney)) {
      return false;
    }
    const amount = line.amount.toMinorBigInt();
    if (amount <= 0n) return false;
    if (currencyCode === undefined) currencyCode = line.amount.currency.code;
    if (line.amount.currency.code !== currencyCode) return false;
    if (line.side === "debit") debitMinor += amount;
    else if (line.side === "credit") creditMinor += amount;
    else return false;
    lineIds.add(line.id);
    lineNumbers.add(line.lineNumber);
  }
  return debitMinor === creditMinor;
}

function reversalLinesMatch(reversal: JournalEntry, original: JournalEntry): boolean {
  if (reversal.lines.length !== original.lines.length) return false;
  const originalLines = new Map(original.lines.map((line) => [line.id, line] as const));
  const referenced = new Set<string>();
  for (const line of reversal.lines) {
    if (line.reversesLineId === undefined || referenced.has(line.reversesLineId)) return false;
    referenced.add(line.reversesLineId);
    const originalLine = originalLines.get(line.reversesLineId);
    if (originalLine === undefined ||
        line.accountId !== originalLine.accountId ||
        line.side !== (originalLine.side === "debit" ? "credit" : "debit") ||
        !(line.amount instanceof MajikMoney) ||
        !(originalLine.amount instanceof MajikMoney) ||
        line.amount.currency.code !== originalLine.amount.currency.code ||
        line.amount.toMinorBigInt() !== originalLine.amount.toMinorBigInt() ||
        !sameJson(line.dimensions ?? [], originalLine.dimensions ?? [])) {
      return false;
    }
  }
  return referenced.size === original.lines.length &&
    original.lines.every((line) => referenced.has(line.id));
}

function isAllowedJournalTransition(
  fromStatus: JournalEntry["status"],
  toStatus: JournalEntry["status"],
  eventType: JournalEntry["lifecycleEvents"][number]["type"],
): boolean {
  return (fromStatus === "draft" && toStatus === "submitted" && eventType === "submitted") ||
    (fromStatus === "submitted" && toStatus === "approved" && eventType === "approved") ||
    (fromStatus === "submitted" && toStatus === "rejected" && eventType === "rejected") ||
    (fromStatus === "rejected" && toStatus === "draft" && eventType === "reopened");
}

function journalSnapshot(journal: JournalEntry) {
  return {
    id: journal.id,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    documentDate: journal.documentDate ?? null,
    transactionDate: journal.transactionDate ?? null,
    effectiveDate: journal.effectiveDate ?? null,
    memo: journal.memo,
    reference: journal.reference ?? null,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      description: line.description ?? null,
      dimensions: line.dimensions ?? [],
      reversesLineId: line.reversesLineId ?? null,
    })),
    sourceTransactionReference: journal.sourceTransactionReference ?? null,
    reversalOfJournalId: journal.reversalOfJournalId ?? null,
    reversedByJournalId: journal.reversedByJournalId ?? null,
    status: journal.status,
    version: journal.version,
    audit: journal.audit,
    lifecycleEvents: journal.lifecycleEvents,
    posting: journal.posting ?? null,
  };
}

function ledgerPostingSnapshot(posting: GeneralLedgerPosting) {
  return {
    id: posting.id,
    entityId: posting.entityId,
    bookId: posting.bookId,
    accountingBasisId: posting.accountingBasisId,
    accountingPeriodId: posting.accountingPeriodId,
    chartOfAccountsId: posting.chartOfAccountsId,
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    journalType: posting.journalType,
    effectiveJournalType: posting.effectiveJournalType,
    reversalOfJournalId: posting.reversalOfJournalId ?? null,
    accountingDate: posting.accountingDate,
    accountId: posting.accountId,
    lineNumber: posting.lineNumber,
    side: posting.side,
    amount: posting.amount.toJSON(),
    currencyCode: posting.currencyCode,
    description: posting.description ?? null,
    dimensions: posting.dimensions,
    sourceJournalBatchId: posting.sourceJournalBatchId,
    sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
    postedAt: posting.postedAt,
    postedBy: posting.postedBy,
  };
}

function journalContentFingerprint(journal: JournalEntry): string {
  return stableJson({
    id: journal.id,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    documentDate: journal.documentDate ?? null,
    transactionDate: journal.transactionDate ?? null,
    effectiveDate: journal.effectiveDate ?? null,
    memo: journal.memo,
    reference: journal.reference ?? null,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      description: line.description ?? null,
      dimensions: line.dimensions ?? [],
      reversesLineId: line.reversesLineId ?? null,
    })),
    sourceTransactionReference: journal.sourceTransactionReference ?? null,
    reversalOfJournalId: journal.reversalOfJournalId ?? null,
    audit: journal.audit,
  });
}

function periodControlKey(bookId: string, periodId: string): string {
  return bookId + "\u0000" + periodId;
}

function closeChecklistKey(bookId: string, periodId: string, checklistId: string): string {
  return bookId + "\u0000" + periodId + "\u0000" + checklistId;
}

function adjustmentAuthorizationKey(bookId: string, periodId: string, authorizationId: string): string {
  return bookId + "\u0000" + periodId + "\u0000" + authorizationId;
}

function recurringScheduleKey(bookId: string, scheduleId: string): string {
  return bookId + "\u0000" + scheduleId;
}

function journalKey(bookId: string, journalId: string): string {
  return `${bookId}\u0000${journalId}`;
}

function journalBatchKey(bookId: string, idempotencyKey: string): string {
  return `${bookId}\u0000${idempotencyKey}`;
}

function projectionBatchKey(bookId: string, batchId: string): string {
  return `${bookId}\u0000${batchId}`;
}

function postingKey(bookId: string, id: LedgerPostingId): string {
  return `${bookId}\u0000${id.journalId}\u0000${id.journalLineId}`;
}

function postingSortKey(posting: GeneralLedgerPosting): string {
  return `${posting.accountingDate}\u0000${posting.journalId}\u0000${String(posting.lineNumber).padStart(12, "0")}`;
}

function comparePostings(left: GeneralLedgerPosting, right: GeneralLedgerPosting): number {
  return postingSortKey(left).localeCompare(postingSortKey(right));
}

function matchesDimensions(
  posting: GeneralLedgerPosting,
  filters: GeneralLedgerQueryFilter["dimensionFilters"],
): boolean {
  if (filters === undefined || filters.length === 0) return true;
  return filters.every((filter) => posting.dimensions.some((assignment) =>
    assignment.dimensionId === filter.dimensionId && assignment.valueCode === filter.valueCode));
}

function validateDateRange(from: string | undefined, toExclusive: string | undefined): void {
  if (from !== undefined && toExclusive !== undefined && from >= toExclusive) {
    throw new AccountingPersistenceValidationError([{
      code: "out-of-range",
      path: "accountingDateToExclusive",
      message: "The exclusive end date must be later than the inclusive start date.",
    }]);
  }
}

function pageLimit(value: number | undefined): number {
  const limit = value ?? DEFAULT_PAGE_SIZE;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new AccountingPersistenceValidationError([{
      code: "resource-limit",
      path: "limit",
      message: `Page size must be an integer between 1 and ${MAX_PAGE_SIZE}.`,
    }]);
  }
  return limit;
}

function writeCursor(generation: number, filter: string, after: string): string {
  const serialized = JSON.stringify({ generation, filter, after } satisfies CursorPayload);
  if (serialized === undefined) throw new TypeError("Persistence cursor could not be serialized.");
  return encodeURIComponent(serialized);
}

function readCursor(cursor: string | undefined, generation: number, filter: string): string | undefined {
  if (cursor === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(cursor)) as unknown;
  } catch {
    throw new AccountingPersistenceCursorError("Query cursor is malformed.");
  }
  if (parsed === null || typeof parsed !== "object") {
    throw new AccountingPersistenceCursorError("Query cursor is malformed.");
  }
  const payload = parsed as Record<string, unknown>;
  if (payload.generation !== generation || payload.filter !== filter || typeof payload.after !== "string") {
    throw new AccountingPersistenceCursorError("Query cursor is stale or belongs to a different filter.", {
      expectedGeneration: generation,
    });
  }
  return payload.after;
}

function getRevision(revisions: ReadonlyMap<string, number>, key: string): number {
  return revisions.get(key) ?? 0;
}

function bump(revisions: Map<string, number>, key: string): number {
  const next = getRevision(revisions, key) + 1;
  revisions.set(key, next);
  return next;
}

function sameJson(left: unknown, right: unknown): boolean {
  return stableJson(left) === stableJson(right);
}

function stableJson(value: unknown): string {
  const serialized = JSON.stringify(sortKeys(value));
  if (serialized === undefined) {
    throw new TypeError("Accounting persistence payload could not be serialized as JSON.");
  }
  return serialized;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const target: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) target[key] = sortKeys(source[key]);
    return target;
  }
  return value;
}

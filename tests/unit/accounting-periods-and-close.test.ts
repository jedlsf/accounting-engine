import { describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  approvePeriodAdjustmentAuthorization,
  approvePeriodCloseChecklist,
  closeAccountingPeriod,
  completePeriodCloseChecklistItem,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createPeriodAdjustmentAuthorization,
  createPeriodCloseChecklist,
  createRecurringJournalSchedule,
  createAccountingStore,
  listRecurringJournalOccurrences,
  parseAccountingInstant,
  parseAccountingDate,
  prepareJournalPostingBatch,
  reopenAccountingPeriod,
  softCloseAccountingPeriod,
  submitPeriodCloseChecklist,
} from "../../src/index.js";
import { createAccountingTestAuditMetadata, createApprovedAccountingTestJournal, createAccountingTestContext } from "./accounting-test-fixtures.js";

const actor = { id: "close-accountant", kind: "user" as const };
const commandTime = parseAccountingInstant("2026-12-30T12:00:00+08:00");

describe("Accounting periods, adjustments, and close", () => {
  it("uses immutable period control transitions and requires a checklist for hard close", () => {
    const { context } = createAccountingTestContext();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:2026-12"),
      period: context.accountingPeriod,
      audit: createAccountingTestAuditMetadata("period-control"),
    });
    const softClosed = softCloseAccountingPeriod(control, {
      actor,
      occurredAt: commandTime,
      reason: "Normal processing is complete.",
    });

    expect(control.status).toBe("open");
    expect(softClosed.status).toBe("soft-closed");
    expect(softClosed.version).toBe(2);
    expect(() => closeAccountingPeriod(softClosed, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
      reason: "Close the ledger.",
    })).toThrow();

    const checklist = createPeriodCloseChecklist({
      id: createAccountingIdentifier("period-checklist", "checklist:2026-12"),
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      minimumApprovals: 1,
      items: [{ id: "reconcile-bank", description: "Reconcile all bank accounts.", required: true }],
      audit: createAccountingTestAuditMetadata("checklist"),
    });
    const completed = completePeriodCloseChecklistItem(
      checklist,
      "reconcile-bank",
      [{ system: "banking", type: "reconciliation", identifier: "recon-2026-12" }],
      { actor, occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00") },
    );
    const submitted = submitPeriodCloseChecklist(completed, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:02:00+08:00"),
    });
    const approved = approvePeriodCloseChecklist(submitted, "Reviewed and approved.", {
      actor: { id: "independent-reviewer", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:03:00+08:00"),
    });
    const closed = closeAccountingPeriod(softClosed, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:04:00+08:00"),
      reason: "All required close tasks were approved.",
      closeChecklist: approved,
    });
    expect(closed.status).toBe("closed");
    expect(closed.events.at(-1)?.closeChecklistId).toBe(approved.id);
    const reopened = reopenAccountingPeriod(closed, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:06:00+08:00"),
      reason: "A material late adjustment was approved.",
      authorizationSource: { system: "controller-workflow", type: "reopen-approval", identifier: "reopen-2026-12" },
    });
    expect(reopened.status).toBe("open");
    expect(reopened.version).toBe(4);
  });

  it("approves a period-scoped authorization for only its named journals", () => {
    const { context } = createAccountingTestContext();
    const authorization = createPeriodAdjustmentAuthorization({
      id: createAccountingIdentifier("period-authorization", "authorization:adjustment-1"),
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      kind: "late-entry",
      journalIds: [createAccountingIdentifier("journal", "journal:late-entry-1")],
      reason: "A source document arrived after normal cutoff.",
      sourceAccountingDate: context.accountingDate,
      sourcePeriodId: context.accountingPeriod.id,
      evidence: [{ system: "documents", type: "invoice", identifier: "invoice-1" }],
      audit: createAccountingTestAuditMetadata("adjustment"),
    });
    const approved = approvePeriodAdjustmentAuthorization(
      authorization,
      {
        actor: { id: "controller", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
        reason: "Authorized as a late entry.",
      },
      "2026-12-30T13:00:00+08:00",
    );

    expect(approved.status).toBe("approved");
    expect(approved.journalIds).toHaveLength(1);
  });

  it("generates deterministic monthly occurrences with month-end clamping", () => {
    const schedule = createRecurringJournalSchedule({
      id: createAccountingIdentifier("recurring-journal-schedule", "schedule:month-end"),
      bookId: createAccountingIdentifier("book", "book:recurrence"),
      templateReference: "templates:monthly-accrual",
      frequency: "monthly",
      interval: 1,
      startDate: parseAccountingDate("2026-01-31"),
      endDateExclusive: parseAccountingDate("2026-05-01"),
      monthEndPolicy: "clamp-to-last-day",
      audit: createAccountingTestAuditMetadata("recurring"),
    });
    const occurrences = listRecurringJournalOccurrences(schedule, {
      fromDateInclusive: "2026-01-01",
      toDateExclusive: "2026-05-01",
    });

    expect(occurrences.map((occurrence) => occurrence.accountingDate)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
    expect(occurrences[0]?.occurrenceKey).toBe("schedule:month-end:2026-01-31");
  });

  it("requires distinct approvers and supports a multi-approval close threshold", () => {
    const { context } = createAccountingTestContext();
    const checklist = createPeriodCloseChecklist({
      id: createAccountingIdentifier("period-checklist", "checklist:two-approvals"),
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      minimumApprovals: 2,
      items: [{ id: "optional-review", description: "Optional management review.", required: false }],
      audit: createAccountingTestAuditMetadata("checklist-two-approvals"),
    });
    const submitted = submitPeriodCloseChecklist(checklist, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    });
    const firstApproval = approvePeriodCloseChecklist(submitted, "First approval.", {
      actor: { id: "reviewer-1", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:02:00+08:00"),
    });
    expect(firstApproval.status).toBe("submitted");
    expect(firstApproval.approvals).toHaveLength(1);
    const secondApproval = approvePeriodCloseChecklist(firstApproval, "Second approval.", {
      actor: { id: "reviewer-2", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:03:00+08:00"),
    });
    expect(secondApproval.status).toBe("approved");
    expect(secondApproval.approvals).toHaveLength(2);
  });

  it("skips unavailable monthly dates without drifting the recurrence anchor", () => {
    const schedule = createRecurringJournalSchedule({
      id: createAccountingIdentifier("recurring-journal-schedule", "schedule:skip-month-end"),
      bookId: createAccountingIdentifier("book", "book:skip-month-end"),
      templateReference: "templates:monthly-close",
      frequency: "monthly",
      interval: 1,
      startDate: parseAccountingDate("2026-01-31"),
      endDateExclusive: parseAccountingDate("2026-06-01"),
      monthEndPolicy: "skip",
      audit: createAccountingTestAuditMetadata("recurring-skip"),
    });
    const occurrences = listRecurringJournalOccurrences(schedule, {
      fromDateInclusive: "2026-01-01",
      toDateExclusive: "2026-06-01",
    });
    expect(occurrences.map((occurrence) => occurrence.accountingDate)).toEqual([
      "2026-01-31",
      "2026-03-31",
      "2026-05-31",
    ]);
  });

  it("enforces soft-close and cutoff policy atomically while allowing a named approved adjustment", async () => {
    const store = createAccountingStore();
    const { context, chart } = createAccountingTestContext();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:adjustment-window"),
      period: context.accountingPeriod,
      cutoffs: {
        normalPostingCutoffAt: parseAccountingInstant("2026-12-30T11:30:00+08:00"),
        adjustmentCutoffAt: parseAccountingInstant("2026-12-30T15:00:00+08:00"),
      },
      audit: createAccountingTestAuditMetadata("period-control-adjustment-window"),
    });
    await store.periods.createControl(control);
    const softClosed = softCloseAccountingPeriod(control, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      reason: "The normal posting window has ended.",
    });
    await store.periods.appendControl(softClosed, control.version);

    const ordinary = await createApprovedAccountingTestJournal(store, {
      id: "journal:blocked-during-soft-close",
      context,
      chart,
      journalType: "general",
    });
    const ordinaryBatch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:ordinary-soft-close"),
      idempotencyKey: "ordinary-soft-close",
      occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
      actor,
      source: { system: "accounting-period-tests", type: "journal", identifier: "ordinary-soft-close" },
      items: [{ journal: ordinary, context, chart }],
    });
    await expect(store.journals.commitBatch(ordinaryBatch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
    expect((await store.journals.getJournal(context.ledgerBook.id, ordinary.id))?.status).toBe("approved");

    const adjustment = await createApprovedAccountingTestJournal(store, {
      id: "journal:authorized-adjustment",
      context,
      chart,
      journalType: "adjusting",
    });
    const authorization = createPeriodAdjustmentAuthorization({
      id: createAccountingIdentifier("period-authorization", "authorization:soft-close-adjustment"),
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      kind: "manual",
      journalIds: [adjustment.id],
      reason: "Controller-approved period adjustment.",
      evidence: [{ system: "close", type: "adjustment-support", identifier: "support-1" }],
      audit: createAccountingTestAuditMetadata("soft-close-adjustment"),
    });
    await store.periods.createAdjustmentAuthorization(authorization);
    const authorized = approvePeriodAdjustmentAuthorization(authorization, {
      actor: { id: "controller", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:06:00+08:00"),
      reason: "Approved for the adjustment window.",
    }, "2026-12-30T15:00:00+08:00");
    await store.periods.appendAdjustmentAuthorization(authorized, authorization.version);
    const adjustmentBatch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:authorized-adjustment"),
      idempotencyKey: "authorized-adjustment",
      occurredAt: parseAccountingInstant("2026-12-30T12:10:00+08:00"),
      actor,
      source: { system: "accounting-period-tests", type: "journal", identifier: "authorized-adjustment" },
      items: [{
        journal: adjustment,
        context,
        chart,
        periodAdjustmentAuthorizationId: authorization.id,
      }],
    });
    const committed = await store.journals.commitBatch(adjustmentBatch);
    expect(committed.journals[0]?.status).toBe("posted");
  });

  it("rejects a hard-closed period posting without partially committing the approved journal", async () => {
    const store = createAccountingStore();
    const { context, chart } = createAccountingTestContext();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:closed-posting"),
      period: context.accountingPeriod,
      audit: createAccountingTestAuditMetadata("period-control"),
    });
    await store.periods.createControl(control);
    const approved = await createApprovedAccountingTestJournal(store, {
      id: "journal:closed-posting",
      context,
      chart,
    });
    const softClosed = softCloseAccountingPeriod(control, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      reason: "Close processing started.",
    });
    await store.periods.appendControl(softClosed, control.version);

    const checklist = createPeriodCloseChecklist({
      id: createAccountingIdentifier("period-checklist", "checklist:closed-posting"),
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      minimumApprovals: 1,
      items: [{ id: "review", description: "Complete close review.", required: true }],
      audit: createAccountingTestAuditMetadata("checklist-closed"),
    });
    await store.periods.createChecklist(checklist);
    const complete = completePeriodCloseChecklistItem(
      checklist,
      "review",
      [{ system: "close", type: "review", identifier: "review-1" }],
      { actor, occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00") },
    );
    await store.periods.appendChecklist(complete, checklist.version);
    const submitted = submitPeriodCloseChecklist(complete, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:02:00+08:00"),
    });
    await store.periods.appendChecklist(submitted, complete.version);
    const checklistApproved = approvePeriodCloseChecklist(submitted, "Approved.", {
      actor: { id: "reviewer", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T12:03:00+08:00"),
    });
    await store.periods.appendChecklist(checklistApproved, submitted.version);
    const closed = closeAccountingPeriod(softClosed, {
      actor,
      occurredAt: parseAccountingInstant("2026-12-30T12:04:00+08:00"),
      reason: "Hard close.",
      closeChecklist: checklistApproved,
    });
    await store.periods.appendControl(closed, softClosed.version);

    const batch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:closed-period"),
      idempotencyKey: "closed-period-posting",
      occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
      actor,
      source: { system: "accounting-period-tests", type: "journal", identifier: "closed-period-posting" },
      items: [{ journal: approved, context, chart }],
    });

    await expect(store.journals.commitBatch(batch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
    const persisted = await store.journals.getJournal(context.ledgerBook.id, approved.id);
    expect(persisted?.status).toBe("approved");
  });
});

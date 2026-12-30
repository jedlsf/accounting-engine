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
  softCloseAccountingPeriod,
  submitPeriodCloseChecklist,
} from "../../src/index.js";
import { phase3Audit, phase3CreateApproved, phase3Fixture } from "./phase3-fixtures.js";

const actor = { id: "close-accountant", kind: "user" as const };
const commandTime = parseAccountingInstant("2026-12-30T12:00:00+08:00");

describe("Accounting periods, adjustments, and close", () => {
  it("uses immutable period control transitions and requires a checklist for hard close", () => {
    const { context } = phase3Fixture();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:2026-12"),
      period: context.accountingPeriod,
      audit: phase3Audit("period-control"),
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
      audit: phase3Audit("checklist"),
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
  });

  it("approves a period-scoped authorization for only its named journals", () => {
    const { context } = phase3Fixture();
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
      audit: phase3Audit("adjustment"),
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
      audit: phase3Audit("recurring"),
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

  it("rejects a hard-closed period posting without partially committing the approved journal", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const control = createAccountingPeriodControl({
      id: createAccountingIdentifier("period-control", "period-control:closed-posting"),
      period: context.accountingPeriod,
      audit: phase3Audit("period-control"),
    });
    await store.periods.createControl(control);
    const approved = await phase3CreateApproved(store, {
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
      items: [{ id: "review", description: "Complete close review.", required: true, status: "pending" }],
      audit: phase3Audit("checklist-closed"),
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
      source: { system: "phase4-tests", type: "journal", identifier: "closed-period-posting" },
      items: [{ journal: approved, context, chart }],
    });

    await expect(store.journals.commitBatch(batch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
    const persisted = await store.journals.getJournal(context.ledgerBook.id, approved.id);
    expect(persisted?.status).toBe("approved");
  });
});

import { describe, expect, it } from "vitest";
import {
  AccountingEngineClient,
  AccountingEngineServiceError,
  createAccountingIdentifier,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../../src/index.js";
import { phase3Audit, phase3Fixture } from "../phase3-fixtures.js";

describe("AccountingEngineClient period services", () => {
  it("creates, soft-closes and hard-closes a period using a persisted approved checklist", async () => {
    const client = await AccountingEngineClient.create();
    const { context } = phase3Fixture();
    const controlId = createAccountingIdentifier("period-control", "period-control:engine-close");
    const control = await client.periods.createControl({
      id: controlId,
      period: context.accountingPeriod,
      cutoffs: {},
      audit: phase3Audit("engine-period-control"),
    });
    expect(control.status).toBe("open");

    const checklistId = createAccountingIdentifier("period-checklist", "period-checklist:engine-close");
    const createdChecklist = await client.periods.createChecklist({
      id: checklistId,
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      minimumApprovals: 1,
      items: [{ id: "reconciliations", description: "Complete reconciliations", required: true }],
      audit: phase3Audit("engine-period-checklist"),
    });
    expect(createdChecklist.status).toBe("open");
    const completed = await client.periods.completeChecklistItem(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      checklistId,
      "reconciliations",
      [{ system: "accounting-engine-tests", type: "close-evidence", identifier: "reconciliations:2026-12" }],
      {
        actor: { id: "accountant:preparer", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
      },
    );
    expect(completed.items[0]?.status).toBe("completed");
    const submitted = await client.periods.submitChecklist(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      checklistId,
      {
        actor: { id: "accountant:preparer", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:10:00+08:00"),
      },
    );
    expect(submitted.status).toBe("submitted");
    const approved = await client.periods.approveChecklist(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      checklistId,
      "Reviewed and approved.",
      {
        actor: { id: "accountant:reviewer", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:20:00+08:00"),
      },
    );
    expect(approved.status).toBe("approved");

    const softClosed = await client.periods.softClose(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      {
        actor: { id: "controller:1", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:30:00+08:00"),
        reason: "Ready for hard close.",
      },
    );
    expect(softClosed.status).toBe("soft-closed");
    const closed = await client.periods.close(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      {
        actor: { id: "controller:1", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:40:00+08:00"),
        reason: "Close checklist approved.",
        closeChecklist: approved,
      },
    );
    expect(closed.status).toBe("closed");
    expect(closed.events.at(-1)?.type).toBe("closed");
    await client.dispose();
  });

  it("loads and enforces the persisted adjustment cutoff when approving authorization", async () => {
    const client = await AccountingEngineClient.create();
    const { context } = phase3Fixture();
    await client.periods.createControl({
      id: createAccountingIdentifier("period-control", "period-control:engine-adjustment"),
      period: context.accountingPeriod,
      cutoffs: {
        adjustmentCutoffAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      },
      audit: phase3Audit("engine-adjustment-control"),
    });
    const authorizationId = createAccountingIdentifier("period-authorization", "period-authorization:engine-adjustment");
    await client.periods.createAdjustmentAuthorization({
      id: authorizationId,
      bookId: context.ledgerBook.id,
      periodId: context.accountingPeriod.id,
      kind: "late-entry",
      journalIds: [createAccountingIdentifier("journal", "journal:late-entry")],
      reason: "Record a supported late entry.",
      sourceAccountingDate: parseAccountingDate("2026-12-15"),
      sourcePeriodId: context.accountingPeriod.id,
      evidence: [{
        system: "accounting-engine-tests",
        type: "late-entry-evidence",
        identifier: "late-entry:source-1",
      }],
      audit: phase3Audit("engine-adjustment-authorization"),
    });

    await expect(client.periods.approveAdjustmentAuthorization(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      authorizationId,
      {
        actor: { id: "controller:late", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
        reason: "Approval after cutoff.",
      },
    )).rejects.toThrow();

    const approved = await client.periods.approveAdjustmentAuthorization(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      authorizationId,
      {
        actor: { id: "controller:late", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:59:00+08:00"),
        reason: "Approved before cutoff.",
      },
    );
    expect(approved.status).toBe("approved");
    await client.dispose();
  });

  it("generates bounded recurring occurrences and persists pause/resume lifecycle", async () => {
    const client = await AccountingEngineClient.create();
    const { context } = phase3Fixture();
    const scheduleId = createAccountingIdentifier("recurring-journal-schedule", "recurring-journal-schedule:month-end");
    const schedule = await client.periods.createRecurringSchedule({
      id: scheduleId,
      bookId: context.ledgerBook.id,
      templateReference: "payroll:monthly-template",
      frequency: "monthly",
      interval: 1,
      startDate: parseAccountingDate("2027-01-31"),
      endDateExclusive: parseAccountingDate("2027-04-01"),
      monthEndPolicy: "clamp-to-last-day",
      audit: phase3Audit("engine-recurring-schedule"),
    });
    expect(schedule.status).toBe("active");

    const occurrences = await client.periods.listOccurrences(
      context.ledgerBook.id,
      scheduleId,
      {
        fromDateInclusive: parseAccountingDate("2027-01-01"),
        toDateExclusive: parseAccountingDate("2027-04-01"),
      },
    );
    expect(occurrences.map(item => item.accountingDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);

    const paused = await client.periods.pauseSchedule(
      context.ledgerBook.id,
      scheduleId,
      {
        actor: { id: "schedule-owner", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
        reason: "Pause pending configuration.",
      },
    );
    expect(paused.status).toBe("paused");
    expect(await client.periods.listOccurrences(
      context.ledgerBook.id,
      scheduleId,
      { fromDateInclusive: parseAccountingDate("2027-01-01"), toDateExclusive: parseAccountingDate("2027-04-01") },
    )).toEqual([]);

    const resumed = await client.periods.resumeSchedule(
      context.ledgerBook.id,
      scheduleId,
      {
        actor: { id: "schedule-owner", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:10:00+08:00"),
      },
    );
    expect(resumed.status).toBe("active");
    await client.dispose();
  });

  it("preserves an absent period control for ungoverned legacy periods", async () => {
    const client = await AccountingEngineClient.create();
    const { context } = phase3Fixture();
    await expect(client.periods.getControl(
      context.ledgerBook.id,
      context.accountingPeriod.id,
    )).resolves.toBeUndefined();
    await expect(client.periods.softClose(
      context.ledgerBook.id,
      context.accountingPeriod.id,
      {
        actor: { id: "controller:missing", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
        reason: "No control exists.",
      },
    )).rejects.toBeInstanceOf(AccountingEngineServiceError);
    await client.dispose();
  });
});

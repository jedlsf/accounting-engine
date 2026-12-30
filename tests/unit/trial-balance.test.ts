import { describe, expect, it } from "vitest";
import {
  TrialBalanceValidationError,
  approveJournalEntry,
  commitJournalPostingBatch,
  createAccountingIdentifier,
  createAccountingStore,
  createReversalJournal,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  submitJournalEntry,
} from "../../src/index.js";
import { phase3Audit, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

describe("Trial Balance", () => {
  it("carries forward prior-period balances and applies each reporting stage", async () => {
    const store = createAccountingStore();
    const prior = phase3Fixture({
      id: "period:2026-11",
      start: "2026-11-01",
      end: "2026-12-01",
      date: "2026-11-30",
    });
    const current = phase3Fixture();
    await phase3PostJournal(store, {
      id: "journal:tb-prior-opening",
      context: prior.context,
      chart: prior.chart,
      debitMinor: "100000",
      creditMinor: "100000",
    });
    await phase3PostJournal(store, {
      id: "journal:tb-current-general",
      context: current.context,
      chart: current.chart,
      debitMinor: "50000",
      creditMinor: "50000",
    });
    await phase3PostJournal(store, {
      id: "journal:tb-current-adjusting",
      context: current.context,
      chart: current.chart,
      journalType: "adjusting",
      debitMinor: "25000",
      creditMinor: "25000",
    });
    await phase3PostJournal(store, {
      id: "journal:tb-current-closing",
      context: current.context,
      chart: current.chart,
      journalType: "closing",
      debitMinor: "10000",
      creditMinor: "10000",
    });

    const unadjusted = await store.queryTrialBalance({
      context: current.context,
      chart: current.chart,
      asOfDate: current.context.accountingDate,
      stage: "unadjusted",
    });
    const adjusted = await store.queryTrialBalance({
      context: current.context,
      chart: current.chart,
      asOfDate: current.context.accountingDate,
      stage: "adjusted",
    });
    const postClosing = await store.queryTrialBalance({
      context: current.context,
      chart: current.chart,
      asOfDate: current.context.accountingDate,
      stage: "post-closing",
    });
    const cashId = current.chart.accounts.find((account) => account.code === "1010")?.id;
    if (cashId === undefined) throw new Error("Expected cash account.");

    const unadjustedCash = unadjusted.rows.find((row) => row.accountId === cashId);
    const adjustedCash = adjusted.rows.find((row) => row.accountId === cashId);
    const postClosingCash = postClosing.rows.find((row) => row.accountId === cashId);

    expect(unadjustedCash?.openingDebitBalance.toMinorBigInt()).toBe(100000n);
    expect(unadjustedCash?.periodDebitMovements.toMinorBigInt()).toBe(50000n);
    expect(unadjustedCash?.debitBalance.toMinorBigInt()).toBe(150000n);
    expect(adjustedCash?.periodDebitMovements.toMinorBigInt()).toBe(75000n);
    expect(adjustedCash?.debitBalance.toMinorBigInt()).toBe(175000n);
    expect(postClosingCash?.periodCreditMovements.toMinorBigInt()).toBe(10000n);
    expect(postClosingCash?.debitBalance.toMinorBigInt()).toBe(165000n);
    expect(unadjusted.balanced).toBe(true);
    expect(adjusted.balanced).toBe(true);
    expect(postClosing.balanced).toBe(true);
  });

  it("classifies a reversal using the original adjusting journal", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await phase3PostJournal(store, {
      id: "journal:tb-reversal-general",
      context,
      chart,
      debitMinor: "100000",
      creditMinor: "100000",
    });
    const original = await phase3PostJournal(store, {
      id: "journal:tb-reversal-adjustment",
      context,
      chart,
      journalType: "adjusting",
      debitMinor: "25000",
      creditMinor: "25000",
    });
    const reversalDraft = createReversalJournal(original, {
      id: createAccountingIdentifier("journal", "journal:tb-reversal-adjustment-reversal"),
      lineIds: [
        createAccountingIdentifier("journal-line", "journal:tb-reversal-adjustment-reversal:1"),
        createAccountingIdentifier("journal-line", "journal:tb-reversal-adjustment-reversal:2"),
      ],
      accountingDate: context.accountingDate,
      audit: phase3Audit("journal:tb-reversal-adjustment-reversal"),
    }, { context, chart });
    await store.journals.createDraft(reversalDraft);
    const submitted = submitJournalEntry(reversalDraft, {
      actor: { id: "reviewer-1", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T11:30:00+08:00"),
      reason: "Submit reversal.",
    }, { context, chart });
    await store.journals.appendSnapshot(submitted, reversalDraft.version);
    const approved = approveJournalEntry(submitted, {
      actor: { id: "reviewer-1", kind: "user" },
      occurredAt: parseAccountingInstant("2026-12-30T11:45:00+08:00"),
      reason: "Approve reversal.",
    }, { context, chart });
    await store.journals.appendSnapshot(approved, submitted.version);
    const prepared = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:tb-reversal"),
      idempotencyKey: "key:tb-reversal",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "phase3-tests", type: "reversal", identifier: "tb-reversal" },
      items: [{ journal: approved, context, chart, reversesJournal: original }],
    });
    const committed = await commitJournalPostingBatch(prepared, store.journals);
    await store.projectJournalBatch(committed);

    const unadjusted = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "unadjusted",
    });
    const adjusted = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "adjusted",
    });
    const cashId = chart.accounts.find((account) => account.code === "1010")?.id;
    if (cashId === undefined) throw new Error("Expected cash account.");
    const unadjustedCash = unadjusted.rows.find((row) => row.accountId === cashId);
    const adjustedCash = adjusted.rows.find((row) => row.accountId === cashId);

    expect(unadjustedCash?.periodDebitMovements.toMinorBigInt()).toBe(100000n);
    expect(unadjustedCash?.periodCreditMovements.toMinorBigInt()).toBe(0n);
    expect(adjustedCash?.periodDebitMovements.toMinorBigInt()).toBe(125000n);
    expect(adjustedCash?.periodCreditMovements.toMinorBigInt()).toBe(25000n);
    expect(adjusted.balanced).toBe(true);
  });

  it("retains exact balances above Number.MAX_SAFE_INTEGER", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const large = "900719925474099312345678901234567890";
    await phase3PostJournal(store, {
      id: "journal:tb-large",
      context,
      chart,
      debitMinor: large,
      creditMinor: large,
    });
    const trialBalance = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "unadjusted",
    });
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected cash account.");
    expect(trialBalance.rows.find((row) => row.accountId === cash.id)?.debitBalance.toMinorBigInt())
      .toBe(BigInt(large));
    expect(trialBalance.balanced).toBe(true);
  });

  it("includes zero-balance accounts only when requested", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const withoutZero = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "unadjusted",
    });
    const withZero = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "unadjusted",
      includeZeroBalances: true,
    });

    expect(withoutZero.rows).toHaveLength(0);
    expect(withZero.rows).toHaveLength(2);
    expect(withZero.balanced).toBe(true);
  });

  it("rejects an as-of date at the exclusive period end", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await expect(store.queryTrialBalance({
      context,
      chart,
      asOfDate: parseAccountingDate("2027-01-01"),
      stage: "unadjusted",
    })).rejects.toBeInstanceOf(TrialBalanceValidationError);
  });

  it("reports the complete unfiltered Trial Balance scope", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const trialBalance = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "adjusted",
    });

    expect(trialBalance.queryScope).toEqual({
      accountFilterApplied: false,
      dimensionFilterCount: 0,
      groupByDimensionIds: [],
      includeZeroBalances: false,
    });
  });

  it("records account and dimension filters in query scope", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected cash account.");
    const departmentId = createAccountingIdentifier("dimension", "dimension:department");
    const trialBalance = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "adjusted",
      accountIds: [cash.id],
      dimensionFilters: [{ dimensionId: departmentId, valueCode: "ENGINEERING" }],
    });

    expect(trialBalance.queryScope).toEqual({
      accountFilterApplied: true,
      dimensionFilterCount: 1,
      groupByDimensionIds: [],
      includeZeroBalances: false,
    });
  });

  it("retains grouping dimensions without marking them as filters", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const departmentId = createAccountingIdentifier("dimension", "dimension:department");
    const trialBalance = await store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "adjusted",
      groupByDimensionIds: [departmentId],
      includeZeroBalances: true,
    });

    expect(trialBalance.queryScope).toEqual({
      accountFilterApplied: false,
      dimensionFilterCount: 0,
      groupByDimensionIds: [departmentId],
      includeZeroBalances: true,
    });
  });

});

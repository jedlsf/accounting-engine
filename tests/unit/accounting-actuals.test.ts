import { describe, expect, it } from "vitest";
import {
  AccountingConflictError,
  AccountingActualsValidationError,
  approveJournalEntry,
  commitJournalPostingBatch,
  createAccountingIdentifier,
  createJournalEntry,
  createAccountingStore,
  createReversalJournal,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  readAccountingActuals,
  createAccountingActualsConsumerEnvelope,
  submitJournalEntry,
} from "../../src/index.js";
import {
  phase3CreateApproved,
  phase3Audit,
  phase3Fixture,
  phase3JournalInput,
  phase3PostJournal,
} from "./phase3-fixtures.js";

describe("Accounting Actuals", () => {
  it("returns a complete, revision-pinned actuals snapshot with exact balances and source lineage", async () => {
    const store = createAccountingStore();
    const fixture = phase3Fixture();
    await phase3PostJournal(store, {
      id: "actuals-posted",
      context: fixture.context,
      chart: fixture.chart,
    });
      await phase3PostJournal(store, {
        id: "actuals-adjusting",
        context: fixture.context,
        chart: fixture.chart,
        journalType: "adjusting",
      });

    const actuals = await readAccountingActuals(store, {
      context: fixture.context,
      chart: fixture.chart,
      asOfDate: parseAccountingDate("2026-12-30"),
      stage: "unadjusted",
    });

    expect(actuals.complete).toBe(true);
    expect(actuals.reconciliationStatus).toBe("reconciled");
    expect(actuals.sourceHistoryRevision).toBeGreaterThan(0);
    expect(actuals.projectionRevision).toBeGreaterThan(0);
    expect(actuals.postings).toHaveLength(4);
    expect(actuals.postings.some((posting) => posting.journalType === "adjusting")).toBe(true);
    expect(actuals.trialBalance.includedPostingCount).toBe(2);
    expect(actuals.postings[0]?.sourceJournalRequestFingerprint).toBeTruthy();
    expect(actuals.trialBalance.queryScope).toEqual({
      accountFilterApplied: false,
      dimensionFilterCount: 0,
      groupByDimensionIds: [],
      includeZeroBalances: true,
    });
    expect(actuals.trialBalance.totalDebitBalance.toMinorString()).toBe("10000");
    expect(actuals.trialBalance.totalCreditBalance.toMinorString()).toBe("10000");

    const envelope = createAccountingActualsConsumerEnvelope(actuals);
    expect(envelope.contractId).toBe("majikah.accounting-actuals");
    expect(envelope.contractVersion).toBe(1);
    expect(envelope.scope.chartOfAccountsVersion).toBe(fixture.chart.version);
    expect(envelope.sourceHistory.fingerprint).toBe(actuals.sourceHistoryFingerprint);
    expect(envelope.postings).toHaveLength(actuals.postings.length);
    expect(envelope.postings.every((posting) => /^-?(0|[1-9][0-9]*)$/.test(posting.signedMinorUnits))).toBe(true);
    expect(envelope).not.toHaveProperty("budget");
    expect(() => createAccountingActualsConsumerEnvelope({
      ...actuals,
      complete: false as unknown as true,
    })).toThrow();
  });

  it("rejects a posted journal history whose ledger projection has not been committed", async () => {
    const store = createAccountingStore();
    const fixture = phase3Fixture();
    const journal = await phase3CreateApproved(store, {
      id: "actuals-unprojected",
      context: fixture.context,
      chart: fixture.chart,
    });
    const prepared = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:actuals-unprojected"),
      idempotencyKey: "actuals-unprojected",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "actuals-tests", type: "journal", identifier: journal.id },
      items: [{ journal, context: fixture.context, chart: fixture.chart }],
    });
    await commitJournalPostingBatch(prepared, store.journals);

    await expect(readAccountingActuals(store, {
      context: fixture.context,
      chart: fixture.chart,
      asOfDate: parseAccountingDate("2026-12-30"),
      stage: "unadjusted",
    })).rejects.toBeInstanceOf(AccountingConflictError);
  });

  it("excludes unposted draft journals from a complete actuals snapshot", async () => {
    const store = createAccountingStore();
    const fixture = phase3Fixture();
    const draft = createJournalEntry(
      phase3JournalInput({
        id: "actuals-draft-only",
        context: fixture.context,
        chart: fixture.chart,
      }),
      { context: fixture.context, chart: fixture.chart },
    );
    await store.journals.createDraft(draft);

    const actuals = await readAccountingActuals(store, {
      context: fixture.context,
      chart: fixture.chart,
      asOfDate: parseAccountingDate("2026-12-30"),
      stage: "unadjusted",
    });

    expect(actuals.complete).toBe(true);
    expect(actuals.postings).toHaveLength(0);
    expect(actuals.trialBalance.totalDebitBalance.toMinorString()).toBe("0");
    expect(actuals.trialBalance.totalCreditBalance.toMinorString()).toBe("0");
  });

  it("rejects an as-of date outside the selected period", async () => {
    const store = createAccountingStore();
    const fixture = phase3Fixture();
    let caught: unknown;
    try {
      await readAccountingActuals(store, {
        context: fixture.context,
        chart: fixture.chart,
        asOfDate: parseAccountingDate("2027-01-01"),
        stage: "unadjusted",
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AccountingActualsValidationError);
    if (!(caught instanceof AccountingActualsValidationError)) throw new Error("Expected AccountingActualsValidationError.");
    expect(caught.issues[0]?.path).toBe("asOfDate");
  });

  it("preserves posted reversal lineage in the read model", async () => {
    const store = createAccountingStore();
    const fixture = phase3Fixture();
    const original = await phase3PostJournal(store, {
      id: "actuals-reversed-original",
      context: fixture.context,
      chart: fixture.chart,
    });
    const reversalDraft = createReversalJournal(original, {
      id: createAccountingIdentifier("journal", "journal:actuals-reversal"),
      lineIds: original.lines.map((_, index) =>
        createAccountingIdentifier("journal-line", `journal:actuals-reversal:line-${index + 1}`)),
      accountingDate: fixture.context.accountingDate,
      audit: phase3Audit("actuals-reversal"),
    }, { context: fixture.context, chart: fixture.chart });
    const command = {
      actor: { id: "accountant-1", kind: "user" as const },
      occurredAt: parseAccountingInstant("2026-12-30T14:00:00+08:00"),
    };
    const submitted = submitJournalEntry(reversalDraft, command, {
      context: fixture.context,
      chart: fixture.chart,
    });
    await store.journals.createDraft(reversalDraft);
    await store.journals.appendSnapshot(submitted, reversalDraft.version);
    const approved = approveJournalEntry(submitted, command, {
      context: fixture.context,
      chart: fixture.chart,
    });
    await store.journals.appendSnapshot(approved, submitted.version);
    const batch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:actuals-reversal"),
      idempotencyKey: "actuals-reversal",
      occurredAt: command.occurredAt,
      actor: { id: "posting-service", kind: "service" },
      source: { system: "actuals-tests", type: "journal", identifier: approved.id },
      items: [{
        journal: approved,
        context: fixture.context,
        chart: fixture.chart,
        reversesJournal: original,
      }],
    });
    const committed = await commitJournalPostingBatch(batch, store.journals);
    await store.projectJournalBatch(committed);

    const actuals = await readAccountingActuals(store, {
      context: fixture.context,
      chart: fixture.chart,
      asOfDate: parseAccountingDate("2026-12-30"),
      stage: "unadjusted",
    });
    const reversal = actuals.postings.find((posting) => posting.journalType === "reversal");

    expect(actuals.postings).toHaveLength(4);
    expect(reversal?.reversalOfJournalId).toBe(original.id);
  });
});

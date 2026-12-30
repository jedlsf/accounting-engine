import { describe, expect, it } from "vitest";
import {
  calculateAccountBalance,
  createAccountingStore,
} from "../../src/index.js";
import { phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

describe("General Ledger", () => {
  it("projects one immutable ledger posting per committed journal line", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const posted = await phase3PostJournal(store, {
      id: "journal:gl-projection",
      context,
      chart,
      debitMinor: "123456",
      creditMinor: "123456",
    });

    const page = await store.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
      accountingPeriodId: context.accountingPeriod.id,
    });

    expect(page.items).toHaveLength(2);
    expect(page.items[0]?.journalId).toBe(posted.id);
    expect(page.items[0]?.journalLineId).toBe(posted.lines[0]?.id);
    expect(page.items[0]?.amount.toMinorBigInt()).toBe(123456n);
    expect(page.items[0]?.sourceJournalBatchId).toBe(posted.posting?.batchId);
    expect(Object.isFrozen(page.items[0])).toBe(true);
    expect(Object.isFrozen(page.items[0]?.amount)).toBe(true);
  });

  it("calculates account balances using exact minor-unit arithmetic", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const large = "900719925474099312345678901234567890";
    await phase3PostJournal(store, {
      id: "journal:gl-large",
      context,
      chart,
      debitMinor: large,
      creditMinor: large,
    });

    const page = await store.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
    });
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected cash account.");
    const balance = calculateAccountBalance(
      page.items.filter((posting) => posting.accountId === cash.id),
      context.ledgerBook.functionalCurrencyCode,
    );

    expect(balance.debitTotal.toMinorBigInt()).toBe(BigInt(large));
    expect(balance.creditTotal.toMinorBigInt()).toBe(0n);
    expect(balance.debitBalance.toMinorBigInt()).toBe(BigInt(large));
    expect(balance.netBalanceMinorUnits).toBe(large);
    expect(balance.balanceSide).toBe("debit");

    const queriedBalance = await store.getAccountBalance({
      context,
      accountId: cash.id,
      accountingPeriodId: context.accountingPeriod.id,
    });
    expect(queriedBalance.debitTotal.toMinorBigInt()).toBe(BigInt(large));
    expect(queriedBalance.debitBalance.toMinorBigInt()).toBe(BigInt(large));
    expect(queriedBalance.netBalanceMinorUnits).toBe(large);
  });

  it("rebuilds a book's derived projection from immutable journal history", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const posted = await phase3PostJournal(store, {
      id: "journal:gl-rebuild",
      context,
      chart,
    });

    const before = await store.generalLedger.queryPostings({ bookId: context.ledgerBook.id });
    const rebuild = await store.rebuildGeneralLedger(context.ledgerBook.id);
    const after = await store.generalLedger.queryPostings({ bookId: context.ledgerBook.id });
    const journalAfter = await store.journals.getJournal(context.ledgerBook.id, posted.id);

    expect(rebuild.outcome).toBe("rebuilt");
    expect(rebuild.postingCount).toBe(2);
    expect(after.items.map((posting) => posting.id)).toEqual(before.items.map((posting) => posting.id));
    expect(journalAfter?.status).toBe("posted");
    expect(journalAfter?.version).toBe(posted.version);
  });

  it("uses idempotent append semantics and rejects a reused source batch with changed content", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await phase3PostJournal(store, {
      id: "journal:gl-replay",
      context,
      chart,
    });

    const existing = await store.generalLedger.queryPostings({ bookId: context.ledgerBook.id });
    expect(existing.items).toHaveLength(2);
    await expect(store.generalLedger.appendBatch({
      id: existing.items[0]!.sourceJournalBatchId,
      bookId: context.ledgerBook.id,
      sourceJournalRequestFingerprint: existing.items[0]!.sourceJournalRequestFingerprint,
      requestFingerprint: "different-payload",
      postings: existing.items,
    })).rejects.toMatchObject({ code: "GENERAL_LEDGER_PROJECTION_CONFLICT" });
  });
});

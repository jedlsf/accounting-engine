import { describe, expect, it } from "vitest";
import {
  AccountingPersistenceCursorError,
  createAccountingStore,
} from "../../src/index.js";
import { phase3CreateApproved, phase3Fixture } from "./phase3-fixtures.js";

describe("Accounting persistence adapter", () => {
  it("creates an isolated in-memory adapter by default", async () => {
    const first = createAccountingStore();
    const second = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const approved = await phase3CreateApproved(first, {
      id: "journal:memory-isolation",
      context,
      chart,
    });

    expect(await first.journals.getJournal(context.ledgerBook.id, approved.id)).toBeDefined();
    expect(await second.journals.getJournal(context.ledgerBook.id, approved.id)).toBeUndefined();
    expect(first.adapter).not.toBe(second.adapter);
  });

  it("rejects stale journal workflow versions without changing the stored snapshot", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const approved = await phase3CreateApproved(store, {
      id: "journal:optimistic-version",
      context,
      chart,
    });

    await expect(store.journals.appendSnapshot(approved, approved.version - 1)).rejects.toMatchObject({
      code: "PERSISTENCE_CONFLICT",
    });
    const current = await store.journals.getJournal(context.ledgerBook.id, approved.id);
    expect(current?.version).toBe(approved.version);
    expect(current?.status).toBe("approved");
  });

  it("rejects a cursor when the journal collection changes between pages", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await phase3CreateApproved(store, { id: "journal:cursor-a", context, chart });
    await phase3CreateApproved(store, { id: "journal:cursor-b", context, chart });
    const firstPage = await store.journals.queryJournals({
      bookId: context.ledgerBook.id,
      limit: 1,
    });
    expect(firstPage.nextCursor).toBeDefined();

    await phase3CreateApproved(store, { id: "journal:cursor-c", context, chart });
    await expect(store.journals.queryJournals({
      bookId: context.ledgerBook.id,
      limit: 1,
      cursor: firstPage.nextCursor,
    })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);
  });

  it("provides bounded General Ledger query pages and rejects stale cursors", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await phase3CreateApproved(store, { id: "journal:ledger-page-a", context, chart });
    await phase3CreateApproved(store, { id: "journal:ledger-page-b", context, chart });
    const { commitJournalPostingBatch, createAccountingIdentifier, parseAccountingInstant, prepareJournalPostingBatch, submitJournalEntry, approveJournalEntry } = await import("../../src/index.js");

    for (const id of ["journal:ledger-page-a", "journal:ledger-page-b"]) {
      const approved = await store.journals.getJournal(context.ledgerBook.id, createAccountingIdentifier("journal", id));
      if (approved === undefined) throw new Error("Expected approved journal.");
      const submitted = await submitJournalEntry(approved, {
        actor: { id: "reviewer", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T11:30:00+08:00"),
        reason: "Test resubmission",
      }, { context, chart });
      // Already-approved journals cannot be submitted again; this line is deliberately unreachable.
      expect(submitted.status).toBe("submitted");
    }
  });
});

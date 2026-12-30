import { describe, expect, it } from "vitest";
import {
  AbstractAccountingPersistenceAdapter,
  AccountingPersistenceCursorError,
  commitJournalPostingBatch,
  createAccountingIdentifier,
  createAccountingStore,
  createInMemoryAccountingPersistenceAdapter,
  parseAccountingInstant,
  prepareJournalPostingBatch,
} from "../../src/index.js";
import type { AccountingPeriodRepository, GeneralLedgerRepository, JournalRepository } from "../../src/index.js";
import { phase3CreateApproved, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

class ExtendingPersistenceAdapter extends AbstractAccountingPersistenceAdapter {
  public readonly journals: JournalRepository;
  public readonly generalLedger: GeneralLedgerRepository;
  public readonly periods: AccountingPeriodRepository;

  public constructor() {
    const adapter = createInMemoryAccountingPersistenceAdapter();
    super();
    this.journals = adapter.journals;
    this.generalLedger = adapter.generalLedger;
    this.periods = adapter.periods;
  }
}

describe("Accounting persistence adapter", () => {
  it("allows provider adapters to extend the public abstract base", () => {
    const adapter = new ExtendingPersistenceAdapter();
    const store = createAccountingStore({ adapter });

    expect(store.adapter).toBe(adapter);
    expect(store.journals).toBe(adapter.journals);
    expect(store.generalLedger).toBe(adapter.generalLedger);
    expect(store.periods).toBe(adapter.periods);
  });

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

  it("commits one posting when identical idempotent requests arrive concurrently", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const approved = await phase3CreateApproved(store, {
      id: "journal:concurrent-idempotency",
      context,
      chart,
    });
    const batch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:concurrent-idempotency"),
      idempotencyKey: "key:concurrent-idempotency",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "persistence-tests", type: "journal", identifier: "concurrent-idempotency" },
      items: [{ journal: approved, context, chart }],
    });
    const revisionBeforePosting = await store.journals.getRevision(context.ledgerBook.id);

    const results = await Promise.all([
      store.journals.commitBatch(batch),
      store.journals.commitBatch(batch),
    ]);

    expect(results.map((result) => result.outcome).sort()).toEqual(["committed", "replayed"]);
    expect(await store.journals.getRevision(context.ledgerBook.id)).toBe(revisionBeforePosting + 1);
    const posted = await store.journals.queryJournals({
      bookId: context.ledgerBook.id,
      statuses: ["posted"],
    });
    expect(posted.items.map((journal) => journal.id)).toEqual([approved.id]);
  });

  it("leaves all journals unchanged when a later item invalidates a posting batch", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const first = await phase3CreateApproved(store, {
      id: "journal:atomic-first",
      context,
      chart,
    });
    const conflicting = await phase3CreateApproved(store, {
      id: "journal:atomic-conflicting",
      context,
      chart,
    });
    const existingBatch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:atomic-existing"),
      idempotencyKey: "key:atomic-existing",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "persistence-tests", type: "journal", identifier: "atomic-existing" },
      items: [{ journal: conflicting, context, chart }],
    });
    await store.journals.commitBatch(existingBatch);
    const revisionBeforeConflict = await store.journals.getRevision(context.ledgerBook.id);
    const invalidBatch = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:atomic-invalid"),
      idempotencyKey: "key:atomic-invalid",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "persistence-tests", type: "journal", identifier: "atomic-invalid" },
      items: [
        { journal: first, context, chart },
        { journal: conflicting, context, chart },
      ],
    });

    await expect(store.journals.commitBatch(invalidBatch)).rejects.toMatchObject({
      code: "PERSISTENCE_CONFLICT",
    });
    expect((await store.journals.getJournal(context.ledgerBook.id, first.id))?.status).toBe("approved");
    expect((await store.journals.getJournal(context.ledgerBook.id, conflicting.id))?.status).toBe("posted");
    expect(await store.journals.getRevision(context.ledgerBook.id)).toBe(revisionBeforeConflict);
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
    const cursor = firstPage.nextCursor;
    if (cursor === undefined) throw new Error("Expected a journal query cursor.");

    await phase3CreateApproved(store, { id: "journal:cursor-c", context, chart });
    await expect(store.journals.queryJournals({
      bookId: context.ledgerBook.id,
      limit: 1,
      cursor,
    })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);
  });

  it("rejects a Trial Balance when committed journal lines have not been projected", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    const approved = await phase3CreateApproved(store, {
      id: "journal:missing-projection",
      context,
      chart,
    });
    const prepared = prepareJournalPostingBatch({
      id: createAccountingIdentifier("posting-batch", "batch:missing-projection"),
      idempotencyKey: "key:missing-projection",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "phase3-tests", type: "journal", identifier: "missing-projection" },
      items: [{ journal: approved, context, chart }],
    });
    await commitJournalPostingBatch(prepared, store.journals);

    await expect(store.queryTrialBalance({
      context,
      chart,
      asOfDate: context.accountingDate,
      stage: "unadjusted",
    })).rejects.toMatchObject({ code: "PERSISTENCE_CONFLICT" });
  });

  it("provides bounded General Ledger query pages and rejects stale cursors", async () => {
    const store = createAccountingStore();
    const { context, chart } = phase3Fixture();
    await phase3PostJournal(store, { id: "journal:ledger-page-a", context, chart });
    await phase3PostJournal(store, { id: "journal:ledger-page-b", context, chart });
    const firstPage = await store.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
      limit: 1,
    });
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.nextCursor).toBeDefined();
    const cursor = firstPage.nextCursor;
    if (cursor === undefined) throw new Error("Expected a General Ledger query cursor.");

    await phase3PostJournal(store, { id: "journal:ledger-page-c", context, chart });
    await expect(store.generalLedger.queryPostings({
      bookId: context.ledgerBook.id,
      limit: 1,
      cursor,
    })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);
  });
});

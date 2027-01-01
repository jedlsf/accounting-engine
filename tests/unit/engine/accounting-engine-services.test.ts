import { describe, expect, it } from "vitest";
import {
  AccountingEngineClient,
  AccountingEngineClientError,
  AccountingEnginePostingProjectionError,
  createAccountingIdentifier,
  parseAccountingInstant,
} from "../../../src/index.js";
import { phase3Fixture, phase3JournalInput } from "../phase3-fixtures.js";
import type {
  AccountingPersistenceAdapter,
  GeneralLedgerRepository,
  JournalLifecycleCommand,
  JournalPostingBatchInput,
} from "../../../src/index.js";
import { InMemoryAdapter } from "../../../src/core/persistence/in-memory-adapter.js";

function command(reason?: string): JournalLifecycleCommand {
  return {
    actor: { id: "accountant:engine-test", kind: "user" },
    occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
    ...(reason === undefined ? {} : { reason }),
  };
}

describe("AccountingEngineClient first-party services", () => {
  it("creates, queries and transitions journal snapshots through the journals namespace", async () => {
    const client = await AccountingEngineClient.create();
    const { context, chart } = phase3Fixture();
    client.workspace.set({ context, chart });

    const draft = await client.journals.createDraft(phase3JournalInput({
      id: "journal:engine-service-lifecycle",
      context,
      chart,
    }));
    expect(draft.status).toBe("draft");

    const submitted = await client.journals.submit(context.ledgerBook.id, draft.id, command("Ready for review."));
    expect(submitted.status).toBe("submitted");

    const approved = await client.journals.approve(context.ledgerBook.id, draft.id, command("Reviewed and approved."));
    expect(approved.status).toBe("approved");

    const stored = await client.journals.get(context.ledgerBook.id, draft.id);
    expect(stored.status).toBe("approved");
    expect(stored.version).toBe(3);

    const page = await client.journals.query({ bookId: context.ledgerBook.id });
    expect(page.items.map(journal => journal.id)).toContain(draft.id);
    await client.dispose();
  });

  it("uses workspace context by default and explicit context when supplied", async () => {
    const client = await AccountingEngineClient.create();
    const { context, chart } = phase3Fixture();
    const draft = await client.journals.createDraft(
      phase3JournalInput({ id: "journal:explicit-workspace", context, chart }),
      { context, chart },
    );
    expect(draft.bookId).toBe(context.ledgerBook.id);
    client.workspace.set({ context, chart });
    const another = await client.journals.createDraft(
      phase3JournalInput({ id: "journal:selected-workspace", context, chart }),
    );
    expect(another.accountingPeriodId).toBe(context.accountingPeriod.id);
    await client.dispose();
  });

  it("rejects journal lookups with a stable not-found error", async () => {
    const client = await AccountingEngineClient.create();
    const { context } = phase3Fixture();
    await expect(client.journals.get(
      context.ledgerBook.id,
      createAccountingIdentifier("journal", "journal:missing"),
    )).rejects.toMatchObject({ code: "not-found" });
    await client.dispose();
  });

  it("posts an approved journal and queries General Ledger and Trial Balance namespaces", async () => {
    const client = await AccountingEngineClient.create();
    const { context, chart } = phase3Fixture();
    client.workspace.set({ context, chart });
    const received: string[] = [];
    client.on("operation.completed", event => received.push(event.operation));

    const draft = await client.journals.createDraft(phase3JournalInput({
      id: "journal:engine-service-post",
      context,
      chart,
    }));
    await client.journals.submit(context.ledgerBook.id, draft.id, command("Ready for approval."));
    const approved = await client.journals.approve(context.ledgerBook.id, draft.id, command("Approved for posting."));
    const postingInput: JournalPostingBatchInput = {
      id: createAccountingIdentifier("posting-batch", "batch:engine-service-post"),
      idempotencyKey: "engine-service-post:one",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "accounting-engine-tests", type: "journal", identifier: "engine-service-post" },
      items: [{ journal: approved, context, chart }],
    };

    const posted = await client.journals.postBatch(postingInput);
    expect(posted.journalCommit.journals[0]?.status).toBe("posted");
    expect(posted.ledgerProjection.postings).toHaveLength(2);

    const activity = await client.ledger.queryPostings({
      bookId: context.ledgerBook.id,
      accountingPeriodId: context.accountingPeriod.id,
    });
    expect(activity.items).toHaveLength(2);

    const cash = chart.accounts.find(account => account.code === "1010");
    if (cash === undefined) throw new Error("Expected cash account fixture.");
    const balance = await client.ledger.getAccountBalance({
      accountId: cash.id,
      accountingPeriodId: context.accountingPeriod.id,
    });
    expect(balance.debitTotal.toMinorBigInt()).toBe(10_000n);
    expect(balance.balanceSide).toBe("debit");

    const trialBalance = await client.ledger.queryTrialBalance({
      asOfDate: context.accountingDate,
      stage: "unadjusted",
    });
    expect(trialBalance.balanced).toBe(true);
    expect(trialBalance.includedPostingCount).toBe(2);
    expect(received).toContain("journals.postBatch");
    await client.dispose();
  });

  it("preserves a committed journal result when projection fails and retries projection only", async () => {
    const backing = new InMemoryAdapter();
    let failProjection = true;
    const generalLedger = new Proxy(backing.generalLedger, {
      get(target, property, receiver) {
        if (property === "appendBatch") {
          return async (batch: Parameters<GeneralLedgerRepository["appendBatch"]>[0]) => {
            if (failProjection) {
              failProjection = false;
              throw new Error("projection temporarily unavailable");
            }
            return target.appendBatch(batch);
          };
        }
        const value: unknown = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const adapter = new Proxy(backing, {
      get(target, property, receiver) {
        if (property === "generalLedger") return generalLedger;
        const value: unknown = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as AccountingPersistenceAdapter;
    const client = await AccountingEngineClient.create({
      persistence: { adapter, ownership: "client" },
    });
    const { context, chart } = phase3Fixture();
    client.workspace.set({ context, chart });
    const draft = await client.journals.createDraft(
      phase3JournalInput({ id: "journal:projection-failure", context, chart }),
      { context, chart },
    );
    await client.journals.submit(context.ledgerBook.id, draft.id, command("Submit"));
    const approved = await client.journals.approve(context.ledgerBook.id, draft.id, command("Approve"));
    const input: JournalPostingBatchInput = {
      id: createAccountingIdentifier("posting-batch", "batch:projection-failure"),
      idempotencyKey: "projection-failure:key",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "accounting-engine-tests", type: "journal", identifier: "projection-failure" },
      items: [{ journal: approved, context, chart }],
    };

    let received: unknown;
    try {
      await client.journals.postBatch(input);
    } catch (error: unknown) {
      received = error;
    }
    expect(received).toBeInstanceOf(AccountingEnginePostingProjectionError);
    const projectionError = received as AccountingEnginePostingProjectionError;
    expect(projectionError.journalCommitted).toBe(true);
    expect(projectionError.journalCommit.journals[0]?.status).toBe("posted");

    const recovered = await client.ledger.projectCommittedBatch(projectionError.journalCommit);
    expect(recovered.outcome).toBe("committed");
    expect(recovered.postings).toHaveLength(2);
    const saved = await client.journals.get(context.ledgerBook.id, approved.id);
    expect(saved.status).toBe("posted");
    await client.dispose();
  });

  it("can reproject an already committed batch without committing journals again", async () => {
    const client = await AccountingEngineClient.create();
    const { context, chart } = phase3Fixture();
    client.workspace.set({ context, chart });
    const draft = await client.journals.createDraft(
      phase3JournalInput({ id: "journal:projection-replay", context, chart }),
      { context, chart },
    );
    await client.journals.submit(context.ledgerBook.id, draft.id, command("Submit"));
    const approved = await client.journals.approve(context.ledgerBook.id, draft.id, command("Approve"));
    const input: JournalPostingBatchInput = {
      id: createAccountingIdentifier("posting-batch", "batch:projection-replay"),
      idempotencyKey: "projection-replay:key",
      occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
      actor: { id: "posting-service", kind: "service" },
      source: { system: "accounting-engine-tests", type: "journal", identifier: "projection-replay" },
      items: [{ journal: approved, context, chart }],
    };
    const result = await client.journals.postBatch(input);
    const replay = await client.ledger.projectCommittedBatch(result.journalCommit);
    expect(replay.outcome).toBe("replayed");
    expect(replay.postings).toHaveLength(2);
    await client.dispose();
  });

  it("waits for active service operations before closing client-owned persistence", async () => {
    const backing = new InMemoryAdapter();
    let releaseQuery: () => void = () => undefined;
    let markQueryStarted: () => void = () => undefined;
    const queryGate = new Promise<void>(resolve => { releaseQuery = resolve; });
    const queryStarted = new Promise<void>(resolve => { markQueryStarted = resolve; });
    const journals = new Proxy(backing.journals, {
      get(target, property, receiver) {
        if (property === "queryJournals") {
          return async (filter: Parameters<typeof target.queryJournals>[0]) => {
            markQueryStarted();
            await queryGate;
            return target.queryJournals(filter);
          };
        }
        const value: unknown = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const adapter = new Proxy(backing, {
      get(target, property, receiver) {
        if (property === "journals") return journals;
        const value: unknown = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as AccountingPersistenceAdapter;
    const client = await AccountingEngineClient.create({
      persistence: { adapter, ownership: "client" },
    });
    const { context } = phase3Fixture();
    const query = client.journals.query({ bookId: context.ledgerBook.id });
    await queryStarted;
    let disposed = false;
    const disposal = client.dispose().then(() => { disposed = true; });
    await Promise.resolve();
    expect(disposed).toBe(false);
    releaseQuery();
    await query;
    await disposal;
    expect(disposed).toBe(true);
  });

  it("prevents a service reference from operating after client disposal", async () => {
    const client = await AccountingEngineClient.create();
    const journals = client.journals;
    await client.dispose();
    await expect(journals.query({
      bookId: createAccountingIdentifier("book", "book:disposed"),
    })).rejects.toBeInstanceOf(AccountingEngineClientError);
  });
});

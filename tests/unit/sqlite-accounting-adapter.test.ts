import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createAccountingStore,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
} from "../../src/index.js";
import {
  openNodeSQLiteDatabase,
  SQLiteAdapter,
} from "../../src/core/persistence/providers/sqlite/index.js";
import type { NodeSQLiteDatabase } from "../../src/core/persistence/providers/sqlite/index.js";
import { phase3Audit, phase3CreateApproved, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

let nodeSQLiteAvailable = false;
try {
  await import("node:sqlite");
  nodeSQLiteAvailable = true;
} catch {
  // Node 22.12 needs --experimental-sqlite; the real-provider tests are skipped otherwise.
}

describe.skipIf(!nodeSQLiteAvailable)("SQLite AccountingPersistenceAdapter (real SQLite)", () => {
  it("persists journal and ledger history across connection close and reopen", async () => {
    const directory = await mkdtemp(join(tmpdir(), "accounting-engine-sqlite-"));
    const filename = join(directory, "accounting.sqlite");
    let database: NodeSQLiteDatabase | undefined;
    let adapter: SQLiteAdapter | undefined;

    try {
      database = await openNodeSQLiteDatabase(filename);
      adapter = new SQLiteAdapter(database, {
        namespace: "tenant-a",
        durable: true,
        crossProcessConcurrency: true,
        closeDatabaseOnClose: true,
      });
      const store = createAccountingStore({ adapter });
      const { context, chart } = phase3Fixture();
      const posted = await phase3PostJournal(store, {
        id: "journal:sqlite-persisted",
        context,
        chart,
        debitMinor: "900719925474099312345678901234567890",
        creditMinor: "900719925474099312345678901234567890",
      });

      const beforeClose = await store.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        accountingPeriodId: context.accountingPeriod.id,
      });
      expect(beforeClose.items).toHaveLength(2);
      expect(beforeClose.items[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");
      expect((await store.journals.getJournal(context.ledgerBook.id, posted.id))?.status).toBe("posted");
      await adapter.close();
      adapter = undefined;
      database = undefined;

      database = await openNodeSQLiteDatabase(filename);
      adapter = new SQLiteAdapter(database, {
        namespace: "tenant-a",
        durable: true,
        crossProcessConcurrency: true,
        closeDatabaseOnClose: true,
      });
      const reopenedStore = createAccountingStore({ adapter });
      const persistedJournal = await reopenedStore.journals.getJournal(context.ledgerBook.id, posted.id);
      const persistedLedger = await reopenedStore.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        accountingPeriodId: context.accountingPeriod.id,
      });

      expect(persistedJournal?.status).toBe("posted");
      expect(persistedJournal?.lines[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");
      expect(persistedLedger.items).toHaveLength(2);
      expect(persistedLedger.items[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");
      expect(persistedLedger.items[0]?.amount.currency.code).toBe("PHP");

      const rebuild = await reopenedStore.rebuildGeneralLedger(context.ledgerBook.id);
      expect(rebuild.outcome).toBe("rebuilt");
      expect(rebuild.postingCount).toBe(2);
      expect((await reopenedStore.generalLedger.queryPostings({ bookId: context.ledgerBook.id })).items).toHaveLength(2);
    } finally {
      if (adapter !== undefined) await adapter.close();
      else if (database !== undefined) await database.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("keeps same journal identities isolated by adapter namespace", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const leftAdapter = new SQLiteAdapter(database, { namespace: "tenant-left" });
    const rightAdapter = new SQLiteAdapter(database, { namespace: "tenant-right" });
    try {
      const leftStore = createAccountingStore({ adapter: leftAdapter });
      const rightStore = createAccountingStore({ adapter: rightAdapter });
      const { context, chart } = phase3Fixture();
      await phase3CreateApproved(leftStore, {
        id: "journal:namespace-isolation",
        context,
        chart,
      });

      expect(await leftStore.journals.getJournal(
        context.ledgerBook.id,
        createAccountingIdentifier("journal", "journal:namespace-isolation"),
      )).toBeDefined();
      expect(await rightStore.journals.getJournal(
        context.ledgerBook.id,
        createAccountingIdentifier("journal", "journal:namespace-isolation"),
      )).toBeUndefined();
    } finally {
      await leftAdapter.close();
      await rightAdapter.close();
      await database.close();
    }
  });

  it("enforces period close policy within the journal posting transaction", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const adapter = new SQLiteAdapter(database, { namespace: "tenant-close" });
    try {
      const store = createAccountingStore({ adapter });
      const { context, chart } = phase3Fixture();
      const control = createAccountingPeriodControl({
        id: createAccountingIdentifier("period-control", "period-control:sqlite-close"),
        period: context.accountingPeriod,
        audit: phase3Audit("sqlite-period-control"),
      });
      await store.periods.createControl(control);
      const softClosed = softCloseAccountingPeriod(control, {
        actor: { id: "controller", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
        reason: "The normal posting window has ended.",
      });
      await store.periods.appendControl(softClosed, control.version);

      const approved = await phase3CreateApproved(store, {
        id: "journal:sqlite-soft-close",
        context,
        chart,
      });
      const batch = prepareJournalPostingBatch({
        id: createAccountingIdentifier("posting-batch", "batch:sqlite-soft-close"),
        idempotencyKey: "sqlite-soft-close",
        occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
        actor: { id: "posting-service", kind: "service" },
        source: { system: "sqlite-tests", type: "journal", identifier: "sqlite-soft-close" },
        items: [{ journal: approved, context, chart }],
      });

      await expect(store.journals.commitBatch(batch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
      expect((await store.journals.getJournal(context.ledgerBook.id, approved.id))?.status).toBe("approved");
      expect(await store.journals.getRevision(context.ledgerBook.id)).toBe(3);
      expect((await store.periods.getControl(context.ledgerBook.id, context.accountingPeriod.id))?.status).toBe("soft-closed");
    } finally {
      await adapter.close();
      await database.close();
    }
  });

  it("rolls back native SQLite transactions when the callback fails", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    try {
      await database.exec("CREATE TABLE transaction_rollback_probe (id TEXT PRIMARY KEY)");
      await expect(database.transaction(async (transaction) => {
        await transaction.run(
          "INSERT INTO transaction_rollback_probe (id) VALUES (?)",
          ["probe:rollback"],
        );
        throw new Error("injected rollback");
      }, { mode: "immediate" })).rejects.toThrow("injected rollback");

      const row = await database.get<{ readonly id: string }>(
        "SELECT id FROM transaction_rollback_probe WHERE id = ?",
        ["probe:rollback"],
      );
      expect(row).toBeUndefined();
    } finally {
      await database.close();
    }
  });
});

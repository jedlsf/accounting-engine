import "fake-indexeddb/auto";
import { MajikMoney } from "@thezelijah/majik-money";
import { afterEach, describe, expect, it } from "vitest";
import {
  AccountingPersistenceConflictError,
  AccountingPersistenceCursorError,
  AccountingPeriodPostingError,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createAccountingStore,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
} from "../../src/index.js";
import {
  INDEXEDDB_MIGRATION_CHECKSUM,
  INDEXEDDB_SCHEMA_DEFINITION,
  IndexedDBAdapter,
  IndexedDBPersistenceSnapshotStorageDriver,
  openIndexedDBDatabase,
  runIndexedDBTransaction,
  stableIndexedDBJson,
} from "../../src/core/persistence/providers/indexeddb/index.js";
import { phase3Audit, phase3CreateApproved, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

let databaseSequence = 0;
const openDatabases: IDBDatabase[] = [];

function nextDatabaseName(): string {
  databaseSequence += 1;
  return "accounting-engine-indexeddb-test-" + databaseSequence;
}

async function openTestDatabase(name: string): Promise<IDBDatabase> {
  const database = await openIndexedDBDatabase(name);
  openDatabases.push(database);
  return database;
}

afterEach(() => {
  for (const database of openDatabases.splice(0)) database.close();
});

describe("IndexedDB AccountingPersistenceAdapter", () => {
  it("opens the versioned schema and validates the migration ledger", async () => {
    const name = nextDatabaseName();
    const database = await openTestDatabase(name);
    expect(database.objectStoreNames.contains("domainSnapshots")).toBe(true);
    expect(database.objectStoreNames.contains("generalLedgerPostings")).toBe(true);
    const schemaDigest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(INDEXEDDB_SCHEMA_DEFINITION),
    );
    expect([...new Uint8Array(schemaDigest)]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("")).toBe(INDEXEDDB_MIGRATION_CHECKSUM);

    await runIndexedDBTransaction(database, ["migrations"], "readwrite", async (transaction) => {
      const row = await transaction.get<{
        readonly version: number;
        readonly migrationId: string;
        readonly checksum: string;
      }>("migrations", 1);
      if (row === undefined) throw new Error("Expected the first migration row.");
      await transaction.put("migrations", { ...row, checksum: "tampered" });
    });

    database.close();
    openDatabases.splice(openDatabases.indexOf(database), 1);
    await expect(openIndexedDBDatabase(name)).rejects.toThrow("checksum mismatch");
  });


  it("closes an existing connection when a newer schema version is requested", async () => {
    const name = nextDatabaseName();
    let versionChangeCount = 0;
    const database = await openIndexedDBDatabase(name, {
      onVersionChange: () => {
        versionChangeCount += 1;
      },
    });
    openDatabases.push(database);

    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 2);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("futureSchemaProbe");
      };
      request.onerror = () => reject(request.error ?? new Error("IndexedDB version-change probe failed."));
      request.onsuccess = () => resolve(request.result);
      request.onblocked = () => reject(new Error("The original IndexedDB connection did not close on versionchange."));
    });
    openDatabases.push(upgraded);
    expect(versionChangeCount).toBe(1);
    upgraded.close();
  });

  it("preserves exact MajikMoney values in the shared Wave E/F snapshot driver", async () => {
    const database = await openTestDatabase(nextDatabaseName());
    const driver = new IndexedDBPersistenceSnapshotStorageDriver(database, { namespace: "tenant-snapshots" });
    const amount = MajikMoney.fromMinor("900719925474099312345678901234567890", "PHP");

    await driver.transaction(async (transaction) => {
      await transaction.insert("report-artifacts", "artifact:exact-money", 1, {
        id: "artifact:exact-money",
        version: 1,
        amount,
      });
    });
    const latest = await driver.transaction((transaction) =>
      transaction.readLatest("report-artifacts", "artifact:exact-money"));
    expect(latest).toMatchObject({ id: "artifact:exact-money", version: 1 });
    const stored = latest as { readonly amount: MajikMoney };
    expect(stored.amount).toBeInstanceOf(MajikMoney);
    expect(stored.amount.toMinorString()).toBe("900719925474099312345678901234567890");
    expect(stored.amount.currency.code).toBe("PHP");
  });

  it("commits journal posting and projects the ledger atomically across adapter instances", async () => {
    const name = nextDatabaseName();
    const firstDatabase = await openTestDatabase(name);
    const secondDatabase = await openTestDatabase(name);
    const firstAdapter = new IndexedDBAdapter(firstDatabase, {
      namespace: "tenant-indexeddb",
      closeDatabaseOnClose: true,
    });
    const secondAdapter = new IndexedDBAdapter(secondDatabase, {
      namespace: "tenant-indexeddb",
      closeDatabaseOnClose: true,
    });
    const store = createAccountingStore({ adapter: firstAdapter });
    const secondStore = createAccountingStore({ adapter: secondAdapter });

    try {
      const { context, chart } = phase3Fixture();
      const approved = await phase3CreateApproved(store, {
        id: "journal:indexeddb-concurrent",
        context,
        chart,
        debitMinor: "900719925474099312345678901234567890",
        creditMinor: "900719925474099312345678901234567890",
      });
      const batch = prepareJournalPostingBatch({
        id: createAccountingIdentifier("posting-batch", "batch:indexeddb-concurrent"),
        idempotencyKey: "key:indexeddb-concurrent",
        occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
        actor: { id: "posting-service", kind: "service" },
        source: { system: "indexeddb-tests", type: "journal", identifier: "indexeddb-concurrent" },
        items: [{ journal: approved, context, chart }],
      });

      const [first, replay] = await Promise.all([
        store.journals.commitBatch(batch),
        secondStore.journals.commitBatch(batch),
      ]);
      expect([first.outcome, replay.outcome].sort()).toEqual(["committed", "replayed"]);
      await store.projectJournalBatch(first.outcome === "committed" ? first : replay);

      const persisted = await secondStore.journals.getJournal(context.ledgerBook.id, approved.id);
      expect(persisted?.status).toBe("posted");
      expect(persisted?.lines[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");

      const page = await secondStore.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        accountingPeriodId: context.accountingPeriod.id,
        limit: 1,
      });
      expect(page.items).toHaveLength(1);
      expect(page.items[0]?.amount).toBeInstanceOf(MajikMoney);
      expect(page.items[0]?.amount.toMinorString()).toBe("900719925474099312345678901234567890");
      expect(page.nextCursor).toBeDefined();

      const staleCursor = page.nextCursor;
      if (staleCursor === undefined) {
        throw new Error("Expected the first ledger page to include a continuation cursor.");
      }
      await phase3PostJournal(store, {
        id: "journal:indexeddb-second",
        context,
        chart,
      });
      await expect(secondStore.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        limit: 1,
        cursor: staleCursor,
      })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);

      expect((await secondStore.generalLedger.queryPostings({ bookId: context.ledgerBook.id })).items).toHaveLength(4);
      expect(await secondStore.generalLedger.getProjectionRevision(context.ledgerBook.id)).toBe(2);
      expect(firstAdapter.capabilities.crossProcessConcurrency).toBe(false);
      expect(firstAdapter.capabilities.backupRestore).toBe(true);
    } finally {
      await firstAdapter.close();
      await secondAdapter.close();
    }
  });

  it("enforces period close policy inside the journal posting transaction", async () => {
    const database = await openTestDatabase(nextDatabaseName());
    const adapter = new IndexedDBAdapter(database, { namespace: "tenant-period-close" });
    const store = createAccountingStore({ adapter });

    try {
      const { context, chart } = phase3Fixture();
      const control = createAccountingPeriodControl({
        id: createAccountingIdentifier("period-control", "period-control:indexeddb"),
        period: context.accountingPeriod,
        audit: phase3Audit("indexeddb-period-control"),
      });
      await store.periods.createControl(control);
      const softClosed = softCloseAccountingPeriod(control, {
        actor: { id: "controller", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
        reason: "The normal posting window has ended.",
      });
      await store.periods.appendControl(softClosed, control.version);
      await expect(store.periods.appendControl(softClosed, control.version)).rejects.toBeInstanceOf(AccountingPersistenceConflictError);

      const approved = await phase3CreateApproved(store, {
        id: "journal:indexeddb-soft-close",
        context,
        chart,
      });
      const batch = prepareJournalPostingBatch({
        id: createAccountingIdentifier("posting-batch", "batch:indexeddb-soft-close"),
        idempotencyKey: "key:indexeddb-soft-close",
        occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
        actor: { id: "posting-service", kind: "service" },
        source: { system: "indexeddb-tests", type: "journal", identifier: "indexeddb-soft-close" },
        items: [{ journal: approved, context, chart }],
      });

      await expect(store.journals.commitBatch(batch)).rejects.toBeInstanceOf(AccountingPeriodPostingError);
      expect((await store.journals.getJournal(context.ledgerBook.id, approved.id))?.status).toBe("approved");
      expect(await store.journals.getRevision(context.ledgerBook.id)).toBe(3);
    } finally {
      await adapter.close();
    }
  });

  it("aborts all writes when a native transaction callback fails", async () => {
    const database = await openTestDatabase(nextDatabaseName());
    const error = new Error("injected transaction failure");
    await expect(runIndexedDBTransaction(database, ["revisions"], "readwrite", async (transaction) => {
      await transaction.put("revisions", {
        namespace: "tenant-rollback",
        collection: "journals",
        scopeId: "book:rollback",
        revision: 1,
      });
      throw error;
    })).rejects.toBe(error);

    const row = await runIndexedDBTransaction(database, ["revisions"], "readonly", (transaction) =>
      transaction.get("revisions", ["tenant-rollback", "journals", "book:rollback"]));
    expect(row).toBeUndefined();
  });

  it("backs up and restores one namespace atomically while preserving other tenants", async () => {
    const sourceDatabase = await openTestDatabase(nextDatabaseName());
    const targetDatabase = await openTestDatabase(nextDatabaseName());
    const sourceAdapter = new IndexedDBAdapter(sourceDatabase, {
      namespace: "tenant-backup",
      closeDatabaseOnClose: true,
    });
    const targetAdapter = new IndexedDBAdapter(targetDatabase, {
      namespace: "tenant-backup",
      closeDatabaseOnClose: true,
    });
    const preservedAdapter = new IndexedDBAdapter(targetDatabase, {
      namespace: "tenant-preserved",
    });

    try {
      const sourceStore = createAccountingStore({ adapter: sourceAdapter });
      const targetStore = createAccountingStore({ adapter: targetAdapter });
      const preservedStore = createAccountingStore({ adapter: preservedAdapter });
      const fixture = phase3Fixture();
      await phase3PostJournal(sourceStore, {
        id: "journal:indexeddb-backup",
        context: fixture.context,
        chart: fixture.chart,
      });
      await phase3CreateApproved(preservedStore, {
        id: "journal:indexeddb-preserved",
        context: fixture.context,
        chart: fixture.chart,
      });

      const sourceSnapshotDriver = new IndexedDBPersistenceSnapshotStorageDriver(sourceDatabase, {
        namespace: "tenant-backup",
      });
      await sourceSnapshotDriver.transaction((transaction) =>
        transaction.insert("report-artifacts", "artifact:indexeddb-backup", 1, {
          id: "artifact:indexeddb-backup",
          version: 1,
          createdAt: "2026-12-31T10:00:00.000Z",
        }));

      const backup = await sourceAdapter.createBackup();
      expect(backup.sourceProvider).toBe("indexeddb");
      expect(backup.namespace).toBe("tenant-backup");
      expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);

      await targetAdapter.restoreBackup(backup);
      const restoredSnapshotDriver = new IndexedDBPersistenceSnapshotStorageDriver(targetDatabase, {
        namespace: "tenant-backup",
      });
      const restoredSnapshot = await restoredSnapshotDriver.transaction((transaction) =>
        transaction.readLatest("report-artifacts", "artifact:indexeddb-backup"));
      expect(restoredSnapshot).toMatchObject({ id: "artifact:indexeddb-backup", version: 1 });
      expect((await targetStore.journals.queryJournals({
        bookId: fixture.context.ledgerBook.id,
      })).items).toHaveLength(1);
      const restoredLedger = await targetStore.generalLedger.queryPostings({
        bookId: fixture.context.ledgerBook.id,
      });
      expect(restoredLedger.items).toHaveLength(2);
      expect(restoredLedger.items[0]?.amount.toMinorString()).toBe("10000");
      expect((await preservedStore.journals.queryJournals({
        bookId: fixture.context.ledgerBook.id,
      })).items).toHaveLength(1);

      const tampered = { ...backup, sha256: "0".repeat(64) };
      await expect(targetAdapter.restoreBackup(tampered)).rejects.toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({
            path: "backup.sha256",
            message: expect.stringContaining("checksum"),
          }),
        ]),
      });

      const duplicatePayload = structuredClone(backup.payload) as {
        stores: { snapshots: unknown[] };
      };
      const firstSnapshot = duplicatePayload.stores.snapshots[0];
      if (firstSnapshot === undefined) throw new Error("Expected the backup to contain a snapshot.");
      duplicatePayload.stores.snapshots.push(structuredClone(firstSnapshot));
      const canonicalPayload = stableIndexedDBJson(duplicatePayload);
      const digestBytes = await globalThis.crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(canonicalPayload),
      );
      const duplicateDigest = [...new Uint8Array(digestBytes)]
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("");
      const duplicateSnapshotBackup = {
        ...backup,
        payload: duplicatePayload,
        sha256: duplicateDigest,
      };
      await expect(targetAdapter.restoreBackup(duplicateSnapshotBackup)).rejects.toThrow();

      expect((await targetStore.generalLedger.queryPostings({
        bookId: fixture.context.ledgerBook.id,
      })).items).toHaveLength(2);
      expect((await restoredSnapshotDriver.transaction((transaction) =>
        transaction.readLatest("report-artifacts", "artifact:indexeddb-backup"))))
        .toMatchObject({ id: "artifact:indexeddb-backup", version: 1 });
      expect((await preservedStore.journals.queryJournals({
        bookId: fixture.context.ledgerBook.id,
      })).items).toHaveLength(1);
      await expect(preservedAdapter.restoreBackup(backup)).rejects.toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({
            path: "backup.namespace",
            message: expect.stringContaining("namespace"),
          }),
        ]),
      });
    } finally {
      await sourceAdapter.close();
      await targetAdapter.close();
      await preservedAdapter.close();
    }
  });

});

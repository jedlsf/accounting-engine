import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  AccountingPersistenceCursorError,
  approvePeriodAdjustmentAuthorization,
  approvePeriodCloseChecklist,
  completePeriodCloseChecklistItem,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createPeriodAdjustmentAuthorization,
  createPeriodCloseChecklist,
  createRecurringJournalSchedule,
  createAccountingStore,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
  submitPeriodCloseChecklist,
} from "../../src/index.js";
import {
  applySQLiteMigrations,
  openNodeSQLiteDatabase,
  SQLiteAdapter,
} from "../../src/core/persistence/providers/sqlite/index.js";
import type {
  NodeSQLiteDatabase,
  SQLiteMigration,
  SQLiteTransaction,
} from "../../src/core/persistence/providers/sqlite/index.js";
import { phase3Audit, phase3CreateApproved, phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";
import { reportArtifactInput } from "./report-artifact-fixtures.js";

let nodeSQLiteAvailable = false;
let nodeSQLiteLoadError: unknown;
try {
  await import("node:sqlite");
  nodeSQLiteAvailable = true;
} catch (error) {
  nodeSQLiteLoadError = error;
}

if (process.env.ACCOUNTING_ENGINE_REQUIRE_SQLITE === "1" && !nodeSQLiteAvailable) {
  throw new Error(
    "ACCOUNTING_ENGINE_REQUIRE_SQLITE=1 but node:sqlite is unavailable. " +
    "Use a supported Node.js runtime and enable --experimental-sqlite where required.",
    { cause: nodeSQLiteLoadError },
  );
}

describe.skipIf(!nodeSQLiteAvailable)("SQLite AccountingPersistenceAdapter (real SQLite)", () => {
  it("rolls back an interrupted migration version and resumes safely after reopening the database", async () => {
    const directory = await mkdtemp(join(tmpdir(), "accounting-engine-sqlite-migration-recovery-"));
    const filename = join(directory, "recovery.sqlite");
    let database: NodeSQLiteDatabase | undefined;
    const baseMigration: SQLiteMigration = {
      version: 1,
      id: "recovery-base",
      statements: ["CREATE TABLE ae_recovery_base (id TEXT PRIMARY KEY)"],
    };
    const interruptedMigration: SQLiteMigration = {
      version: 2,
      id: "recovery-v2",
      statements: [
        "CREATE TABLE ae_interrupted_recovery (id TEXT PRIMARY KEY)",
        "CREATE TABL ae_invalid_recovery (id TEXT PRIMARY KEY)",
      ],
    };
    const interruptedPlan = [baseMigration, interruptedMigration];

    try {
      database = await openNodeSQLiteDatabase(filename);
      await expect(applySQLiteMigrations(database, interruptedPlan)).rejects.toThrow();

      const appliedAfterFailure = await database.all<{
        readonly version: number;
        readonly migration_id: string;
      }>(
        "SELECT version, migration_id FROM accounting_engine_schema_migrations ORDER BY version ASC",
      );
      expect(appliedAfterFailure).toEqual([{ version: 1, migration_id: "recovery-base" }]);
      const partialTable = await database.get<{ readonly name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        ["ae_interrupted_recovery"],
      );
      expect(partialTable).toBeUndefined();

      await database.close();
      database = undefined;
      database = await openNodeSQLiteDatabase(filename);

      const recoveredPlan: readonly SQLiteMigration[] = [
        baseMigration,
        {
          version: 2,
          id: "recovery-v2",
          statements: ["CREATE TABLE ae_interrupted_recovery (id TEXT PRIMARY KEY)"],
        },
      ];
      const recovered = await applySQLiteMigrations(database, recoveredPlan);
      expect(recovered.currentVersion).toBe(2);
      expect(recovered.appliedMigrations).toEqual(["recovery-v2"]);
      expect(await database.get<{ readonly name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        ["ae_interrupted_recovery"],
      )).toEqual({ name: "ae_interrupted_recovery" });

      const repeated = await applySQLiteMigrations(database, recoveredPlan);
      expect(repeated.currentVersion).toBe(2);
      expect(repeated.appliedMigrations).toEqual([]);
    } finally {
      await database?.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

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

  it("rejects transaction handles retained after their callback completes", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const escaped: { value?: SQLiteTransaction } = {};
    try {
      await database.transaction(async (transaction) => {
        escaped.value = transaction;
        await transaction.exec("CREATE TABLE transaction_scope_probe (id TEXT PRIMARY KEY)");
      }, { mode: "immediate" });

      const transaction = escaped.value;
      if (transaction === undefined) throw new Error("Expected to retain the callback transaction handle.");
      await expect(transaction.run(
        "INSERT INTO transaction_scope_probe (id) VALUES (?)",
        ["outside-transaction"],
      )).rejects.toThrow("transaction callback has already completed");
    } finally {
      await database.close();
    }
  });

  it("coordinates concurrent async transactions across same-process connections to one file", async () => {
    const directory = await mkdtemp(join(tmpdir(), "accounting-engine-sqlite-lock-"));
    const filename = join(directory, "shared.sqlite");
    const first = await openNodeSQLiteDatabase(filename, { busyTimeoutMs: 50 });
    const second = await openNodeSQLiteDatabase(filename, { busyTimeoutMs: 50 });
    try {
      await first.exec("CREATE TABLE shared_connection_probe (id TEXT PRIMARY KEY)");
      const firstTransaction = first.transaction(async (transaction) => {
        await transaction.run("INSERT INTO shared_connection_probe (id) VALUES (?)", ["first"]);
        await new Promise<void>((resolve) => setTimeout(resolve, 20));
      }, { mode: "immediate" });
      const secondTransaction = second.transaction(async (transaction) => {
        await transaction.run("INSERT INTO shared_connection_probe (id) VALUES (?)", ["second"]);
      }, { mode: "immediate" });

      await Promise.all([firstTransaction, secondTransaction]);
      const rows = await first.all<{ readonly id: string }>(
        "SELECT id FROM shared_connection_probe ORDER BY id ASC",
      );
      expect(rows.map((row) => row.id)).toEqual(["first", "second"]);
    } finally {
      await first.close();
      await second.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("replays journal and General Ledger batches once and invalidates changed-revision cursors", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const adapter = new SQLiteAdapter(database, { namespace: "tenant-idempotency" });
    try {
      const store = createAccountingStore({ adapter });
      const { context, chart } = phase3Fixture();
      const approved = await phase3CreateApproved(store, {
        id: "journal:sqlite-idempotency",
        context,
        chart,
      });
      const batch = prepareJournalPostingBatch({
        id: createAccountingIdentifier("posting-batch", "batch:sqlite-idempotency"),
        idempotencyKey: "sqlite-idempotency-key",
        occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
        actor: { id: "posting-service", kind: "service" },
        source: { system: "sqlite-tests", type: "journal", identifier: "sqlite-idempotency" },
        items: [{ journal: approved, context, chart }],
      });
      const revisionBefore = await store.journals.getRevision(context.ledgerBook.id);
      const [first, replay] = await Promise.all([
        store.journals.commitBatch(batch),
        store.journals.commitBatch(batch),
      ]);

      expect([first.outcome, replay.outcome].sort()).toEqual(["committed", "replayed"]);
      expect(await store.journals.getRevision(context.ledgerBook.id)).toBe(revisionBefore + 1);
      await store.projectJournalBatch(first);
      await store.projectJournalBatch(replay);
      expect(await store.generalLedger.getProjectionRevision(context.ledgerBook.id)).toBe(1);

      const firstPage = await store.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        limit: 1,
      });
      expect(firstPage.nextCursor).toBeDefined();
      const cursor = firstPage.nextCursor;
      if (cursor === undefined) throw new Error("Expected a General Ledger cursor.");
      await store.rebuildGeneralLedger(context.ledgerBook.id);
      await expect(store.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        limit: 1,
        cursor,
      })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);
    } finally {
      await adapter.close();
      await database.close();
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

  it("persists close checklists, adjustment authorizations, and recurring schedules", async () => {
    const database = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const adapter = new SQLiteAdapter(database, { namespace: "tenant-workflows" });
    try {
      const store = createAccountingStore({ adapter });
      const { context } = phase3Fixture();
      const actor = { id: "close-accountant", kind: "user" as const };
      const checklist = createPeriodCloseChecklist({
        id: createAccountingIdentifier("period-checklist", "checklist:sqlite"),
        bookId: context.ledgerBook.id,
        periodId: context.accountingPeriod.id,
        minimumApprovals: 1,
        items: [{ id: "reconcile", description: "Complete reconciliation.", required: true }],
        audit: phase3Audit("sqlite-checklist"),
      });
      await store.periods.createChecklist(checklist);
      const completed = completePeriodCloseChecklistItem(
        checklist,
        "reconcile",
        [{ system: "accounting-engine-tests", type: "reconciliation", identifier: "recon:sqlite" }],
        { actor, occurredAt: parseAccountingInstant("2026-12-30T12:01:00+08:00") },
      );
      await store.periods.appendChecklist(completed, checklist.version);
      const submitted = submitPeriodCloseChecklist(completed, {
        actor,
        occurredAt: parseAccountingInstant("2026-12-30T12:02:00+08:00"),
      });
      await store.periods.appendChecklist(submitted, completed.version);
      const approvedChecklist = approvePeriodCloseChecklist(submitted, "Reviewed.", {
        actor: { id: "independent-reviewer", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:03:00+08:00"),
      });
      await store.periods.appendChecklist(approvedChecklist, submitted.version);
      expect((await store.periods.getChecklist(
        context.ledgerBook.id,
        context.accountingPeriod.id,
        checklist.id,
      ))?.status).toBe("approved");

      const authorization = createPeriodAdjustmentAuthorization({
        id: createAccountingIdentifier("period-authorization", "authorization:sqlite"),
        bookId: context.ledgerBook.id,
        periodId: context.accountingPeriod.id,
        kind: "late-entry",
        journalIds: [createAccountingIdentifier("journal", "journal:sqlite-authorized")],
        reason: "A source document arrived after cutoff.",
        sourceAccountingDate: context.accountingDate,
        sourcePeriodId: context.accountingPeriod.id,
        evidence: [{ system: "documents", type: "invoice", identifier: "invoice:sqlite" }],
        audit: phase3Audit("sqlite-authorization"),
      });
      await store.periods.createAdjustmentAuthorization(authorization);
      const approvedAuthorization = approvePeriodAdjustmentAuthorization(authorization, {
        actor: { id: "controller", kind: "user" },
        occurredAt: parseAccountingInstant("2026-12-30T12:04:00+08:00"),
        reason: "Approved for the adjustment window.",
      }, "2026-12-30T15:00:00+08:00");
      await store.periods.appendAdjustmentAuthorization(approvedAuthorization, authorization.version);
      expect((await store.periods.getAdjustmentAuthorization(
        context.ledgerBook.id,
        context.accountingPeriod.id,
        authorization.id,
      ))?.status).toBe("approved");

      const schedule = createRecurringJournalSchedule({
        id: createAccountingIdentifier("recurring-journal-schedule", "schedule:sqlite"),
        bookId: context.ledgerBook.id,
        templateReference: "templates:monthly-accrual",
        frequency: "monthly",
        interval: 1,
        startDate: parseAccountingDate("2026-01-31"),
        endDateExclusive: parseAccountingDate("2026-05-01"),
        monthEndPolicy: "clamp-to-last-day",
        audit: phase3Audit("sqlite-schedule"),
      });
      await store.periods.createRecurringSchedule(schedule);
      expect((await store.periods.getRecurringSchedule(
        context.ledgerBook.id,
        schedule.id,
      ))?.version).toBe(1);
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

  it("creates a checksummed namespace backup and restores it atomically without touching other namespaces", async () => {
    const sourceDatabase = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const targetDatabase = await openNodeSQLiteDatabase(":memory:", { journalMode: "MEMORY" });
    const sourceAdapter = new SQLiteAdapter(sourceDatabase, { namespace: "tenant-backup" });
    const targetAdapter = new SQLiteAdapter(targetDatabase, { namespace: "tenant-backup" });
    const otherTenantAdapter = new SQLiteAdapter(targetDatabase, { namespace: "tenant-preserved" });

    try {
      const sourceStore = createAccountingStore({ adapter: sourceAdapter });
      const sourceFixture = phase3Fixture();
      const approvedSource = await phase3CreateApproved(sourceStore, {
        id: "journal:backup-source",
        context: sourceFixture.context,
        chart: sourceFixture.chart,
        debitMinor: "123456789012345678901234567890",
        creditMinor: "123456789012345678901234567890",
      });
      const sourceBatch = prepareJournalPostingBatch({
        id: createAccountingIdentifier("posting-batch", "batch:journal:backup-source"),
        idempotencyKey: "key:journal:backup-source",
        occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
        actor: { id: "posting-service", kind: "service" },
        source: { system: "phase3-tests", type: "journal", identifier: "journal:backup-source" },
        items: [{ journal: approvedSource, context: sourceFixture.context, chart: sourceFixture.chart }],
      });
      const sourceCommit = await sourceStore.journals.commitBatch(sourceBatch);
      await sourceStore.projectJournalBatch(sourceCommit);
      const fingerprintRow = await sourceDatabase.get<{ readonly fingerprint_length: number }>(
        "SELECT length(request_fingerprint) AS fingerprint_length FROM accounting_engine_batch_records WHERE namespace = ? AND collection = ? AND scope_id = ? AND idempotency_key = ?",
        ["tenant-backup", "journal-posting-batches", sourceBatch.bookId, sourceBatch.idempotencyKey],
      );
      expect(fingerprintRow?.fingerprint_length).toBeGreaterThan(256);
      const posted = sourceCommit.journals[0];
      if (posted === undefined) throw new Error("Expected the source journal to be posted.");
      const control = createAccountingPeriodControl({
        id: createAccountingIdentifier("period-control", "period-control:backup-source"),
        period: sourceFixture.context.accountingPeriod,
        audit: phase3Audit("sqlite-backup-control"),
      });
      await sourceStore.periods.createControl(control);

      const sourceArtifact = reportArtifactInput();
      const sourceReporting = sourceAdapter.reporting;
      if (sourceReporting === undefined) throw new Error("Expected SQLite reporting snapshot repositories.");
      await sourceReporting.reportArtifacts.create(sourceArtifact);

      const backup = await sourceAdapter.createBackup();
      expect(sourceAdapter.capabilities.backupRestore).toBe(true);
      expect(backup.sourceProvider).toBe("sqlite");
      expect(backup.namespace).toBe("tenant-backup");
      expect(backup.schemaVersion).toBe(2);
      expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);

      const targetStore = createAccountingStore({ adapter: targetAdapter });
      const targetFixture = phase3Fixture();
      const targetOnly = await phase3CreateApproved(targetStore, {
        id: "journal:backup-target-only",
        context: targetFixture.context,
        chart: targetFixture.chart,
      });

      const otherStore = createAccountingStore({ adapter: otherTenantAdapter });
      const otherFixture = phase3Fixture();
      const otherJournal = await phase3CreateApproved(otherStore, {
        id: "journal:backup-other-tenant",
        context: otherFixture.context,
        chart: otherFixture.chart,
      });

      await expect(otherTenantAdapter.restoreBackup(backup)).rejects.toThrow();
      await expect(targetAdapter.restoreBackup({
        ...backup,
        sha256: "0".repeat(64),
      })).rejects.toThrow();
      expect(await targetStore.journals.getJournal(targetFixture.context.ledgerBook.id, targetOnly.id)).toBeDefined();

      // Force a write failure after the restore has begun deleting/replacing namespace rows.
      await targetDatabase.exec(
        "CREATE TRIGGER reject_backup_restore BEFORE INSERT ON accounting_engine_domain_snapshots BEGIN SELECT RAISE(ABORT, 'injected restore failure'); END",
      );
      await expect(targetAdapter.restoreBackup(backup)).rejects.toThrow("injected restore failure");
      await targetDatabase.exec("DROP TRIGGER reject_backup_restore");
      expect(await targetStore.journals.getJournal(targetFixture.context.ledgerBook.id, targetOnly.id)).toBeDefined();
      expect(await targetStore.journals.getJournal(sourceFixture.context.ledgerBook.id, posted.id)).toBeUndefined();

      await targetAdapter.restoreBackup(backup);

      const restoredReplay = await targetStore.journals.commitBatch(sourceBatch);
      expect(restoredReplay.outcome).toBe("replayed");

      const restoredJournal = await targetStore.journals.getJournal(
        sourceFixture.context.ledgerBook.id,
        posted.id,
      );
      const restoredLedger = await targetStore.generalLedger.queryPostings({
        bookId: sourceFixture.context.ledgerBook.id,
      });
      expect(restoredJournal?.status).toBe("posted");
      expect(restoredJournal?.lines[0]?.amount.toMinorString()).toBe("123456789012345678901234567890");
      expect(restoredLedger.items).toHaveLength(2);
      expect(restoredLedger.items[0]?.amount.toMinorString()).toBe("123456789012345678901234567890");
      expect((await targetStore.periods.getControl(
        sourceFixture.context.ledgerBook.id,
        sourceFixture.context.accountingPeriod.id,
      ))?.id).toBe(control.id);
      expect(await targetStore.journals.getJournal(targetFixture.context.ledgerBook.id, targetOnly.id)).toBeUndefined();
      expect((await targetStore.reporting.reportArtifacts.getLatest(sourceArtifact.id))?.content.sha256)
        .toBe(sourceArtifact.content.sha256);
      expect(await otherStore.journals.getJournal(otherFixture.context.ledgerBook.id, otherJournal.id)).toBeDefined();

      const restoredBackup = await targetAdapter.createBackup();
      expect(restoredBackup.sha256).toBe(backup.sha256);
    } finally {
      await sourceAdapter.close();
      await targetAdapter.close();
      await otherTenantAdapter.close();
      await sourceDatabase.close();
      await targetDatabase.close();
    }
  });

});

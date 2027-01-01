import { MajikMoney } from "@thezelijah/majik-money";
import {
  AccountingPersistenceCursorError,
  approveJournalEntry,
  createAccountingBasisDefinition,
  createAccountingContext,
  createAccountingIdentifier,
  createAccountingPeriodReference,
  createAccountingStore,
  createChartOfAccountsDefinition,
  createFiscalCalendarDefinition,
  createJournalEntry,
  createLedgerBookDefinition,
  createLegalEntityReference,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  submitJournalEntry,
} from "/dist/index.js";
import {
  openIndexedDBDatabase,
  runIndexedDBTransaction,
} from "/dist/core/persistence/providers/indexeddb/database.js";
import { IndexedDBAdapter } from "/dist/core/persistence/providers/indexeddb/index.js";
import {
  decodeIndexedDBSnapshot,
  encodeIndexedDBSnapshot,
} from "/dist/core/persistence/providers/indexeddb/serialization.js";

const checks = [];
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function check(name, operation) {
  await operation();
  checks.push(name);
}
function increment(database, namespace, scopeId) {
  return runIndexedDBTransaction(database, ["revisions"], "readwrite", async (transaction) => {
    const key = [namespace, "browser-conformance", scopeId];
    const current = await transaction.get("revisions", key);
    const revision = current === undefined ? 0 : current.revision;
    await transaction.put("revisions", {
      namespace,
      collection: "browser-conformance",
      scopeId,
      revision: revision + 1,
    });
  });
}
async function readRevision(database, namespace, scopeId) {
  return runIndexedDBTransaction(database, ["revisions"], "readonly", (transaction) =>
    transaction.get("revisions", [namespace, "browser-conformance", scopeId]));
}
function waitForWorker(worker, message) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("IndexedDB worker timed out.")), 15000);
    worker.addEventListener("message", (event) => {
      if (event.data?.type === "error") {
        clearTimeout(timeout);
        reject(new Error(event.data.message));
      } else if (event.data?.type === "complete" && event.data.requestId === message.requestId) {
        clearTimeout(timeout);
        resolve(event.data);
      }
    });
    worker.addEventListener("error", (event) => {
      clearTimeout(timeout);
      reject(new Error(event.message || "IndexedDB worker failed."));
    });
    worker.postMessage(message);
  });
}

function createAudit(sourceId) {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "accountant-1", kind: "user" },
    source: { system: "accounting-engine-wave-j-browser", type: "fixture", identifier: sourceId },
  };
}

function createAccountingFixture() {
  const entity = createLegalEntityReference({
    id: createAccountingIdentifier("entity", "entity:wave-j-browser"),
    legalName: "Wave J Browser Test Company",
    jurisdictionCode: "PH",
    audit: createAudit("entity"),
  });
  const basis = createAccountingBasisDefinition({
    id: createAccountingIdentifier("basis", "basis:wave-j-browser"),
    code: "PFRS",
    name: "Philippine Financial Reporting Standards",
    family: "PFRS",
    authority: "FSRSC",
    version: 1,
    jurisdictionCode: "PH",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    sourceReferences: ["https://example.test/pfrs"],
    audit: createAudit("basis"),
  });
  const calendar = createFiscalCalendarDefinition({
    id: createAccountingIdentifier("calendar", "calendar:wave-j-browser"),
    code: "CAL",
    name: "Calendar Year",
    version: 1,
    yearStartMonth: 1,
    yearStartDay: 1,
    periodization: { kind: "monthly" },
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: createAudit("calendar"),
  });
  const book = createLedgerBookDefinition({
    id: createAccountingIdentifier("book", "book:wave-j-browser"),
    entityId: entity.id,
    code: "MAIN",
    name: "Primary Ledger",
    accountingBasisId: basis.id,
    functionalCurrencyCode: "PHP",
    fiscalCalendarId: calendar.id,
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: createAudit("book"),
  });
  const period = createAccountingPeriodReference({
    id: createAccountingIdentifier("period", "period:wave-j-browser-2026-12"),
    bookId: book.id,
    fiscalCalendarId: calendar.id,
    fiscalYearLabel: "2026",
    sequence: 12,
    code: "2026-12",
    name: "December 2026",
    startDateInclusive: parseAccountingDate("2026-12-01"),
    endDateExclusive: parseAccountingDate("2027-01-01"),
    kind: "standard",
    version: 1,
    audit: createAudit("period"),
  });
  const context = createAccountingContext({
    id: createAccountingIdentifier("context", "context:wave-j-browser"),
    entity,
    accountingBasis: basis,
    ledgerBook: book,
    fiscalCalendar: calendar,
    accountingPeriod: period,
    accountingDate: parseAccountingDate("2026-12-30"),
    dimensions: [],
    audit: createAudit("context"),
  });
  const assetsId = createAccountingIdentifier("account", "account:wave-j-assets");
  const cashId = createAccountingIdentifier("account", "account:wave-j-cash");
  const capitalId = createAccountingIdentifier("account", "account:wave-j-capital");
  const chart = createChartOfAccountsDefinition({
    id: createAccountingIdentifier("chart", "chart:wave-j-v1"),
    bookId: book.id,
    code: "MAIN-COA",
    name: "Main Chart",
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    accounts: [
      {
        id: assetsId,
        code: "1000",
        name: "Assets",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "header",
      },
      {
        id: cashId,
        code: "1010",
        name: "Cash",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "postable",
        parentAccountId: assetsId,
      },
      {
        id: capitalId,
        code: "3000",
        name: "Capital",
        accountType: "equity",
        normalBalance: "credit",
        postingBehavior: "postable",
      },
    ],
    mappings: [],
    audit: createAudit("chart"),
  }, book);
  return { context, chart };
}

async function createApprovedJournal(store, context, chart, id, amountMinor) {
  const cash = chart.accounts.find((account) => account.code === "1010");
  const capital = chart.accounts.find((account) => account.code === "3000");
  assert(cash !== undefined && capital !== undefined, "Browser accounting fixture has missing chart accounts.");
  const draft = createJournalEntry({
    id: createAccountingIdentifier("journal", id),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    accountingPeriodId: context.accountingPeriod.id,
    chartOfAccountsId: chart.id,
    journalType: "general",
    accountingDate: context.accountingDate,
    documentDate: context.accountingDate,
    transactionDate: context.accountingDate,
    memo: "Wave J native IndexedDB journal.",
    reference: id,
    lines: [
      {
        id: createAccountingIdentifier("journal-line", id + ":line-1"),
        lineNumber: 1,
        accountId: cash.id,
        side: "debit",
        amount: MajikMoney.fromMinor(amountMinor, "PHP"),
        description: "Cash movement",
      },
      {
        id: createAccountingIdentifier("journal-line", id + ":line-2"),
        lineNumber: 2,
        accountId: capital.id,
        side: "credit",
        amount: MajikMoney.fromMinor(amountMinor, "PHP"),
        description: "Capital movement",
      },
    ],
    audit: createAudit(id),
  }, { context, chart });
  await store.journals.createDraft(draft);
  const submitted = submitJournalEntry(draft, {
    actor: { id: "accountant-1", kind: "user" },
    occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
    reason: "Ready for approval.",
  }, { context, chart });
  await store.journals.appendSnapshot(submitted, draft.version);
  const approved = approveJournalEntry(submitted, {
    actor: { id: "accountant-1", kind: "user" },
    occurredAt: parseAccountingInstant("2026-12-30T11:05:00+08:00"),
    reason: "Approved for posting.",
  }, { context, chart });
  await store.journals.appendSnapshot(approved, submitted.version);
  return approved;
}

function createPostingBatch(approved, context, chart, id, idempotencyKey) {
  return prepareJournalPostingBatch({
    id: createAccountingIdentifier("posting-batch", "batch:" + id),
    idempotencyKey,
    occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    actor: { id: "posting-service", kind: "service" },
    source: {
      system: "accounting-engine-wave-j-browser",
      type: "journal",
      identifier: id,
    },
    items: [{ journal: approved, context, chart }],
  });
}

async function run() {
  const databaseName = "accounting-engine-wave-j-" + crypto.randomUUID();
  const namespace = "wave-j-browser-" + crypto.randomUUID();
  let first;
  let second;
  let worker;
  let sourceAdapter;
  let secondAdapter;
  let firstStore;
  let secondStore;
  try {
    await check("native schema and migration ledger", async () => {
      first = await openIndexedDBDatabase(databaseName, {
        onVersionChange: () => { globalThis.__waveJVersionChanged = true; },
      });
      sourceAdapter = new IndexedDBAdapter(first, { namespace });
      await sourceAdapter.initialize();
      firstStore = createAccountingStore({ adapter: sourceAdapter });
      const health = await sourceAdapter.healthCheck();
      const migration = await sourceAdapter.migrate();
      assert(health.status === "healthy", "IndexedDB adapter health check did not report healthy.");
      assert(migration.currentVersion === 1 && migration.appliedMigrations.length === 0,
        "IndexedDB adapter migration report did not match the current schema.");
      assert(sourceAdapter.capabilities.atomicTransactions === true, "Native atomic transaction capability is missing.");
      assert(sourceAdapter.capabilities.durable === false, "Browser durability must remain conservatively disabled.");
      assert(sourceAdapter.capabilities.crossProcessConcurrency === false,
        "Uncertified cross-context concurrency capability must remain disabled.");
      assert(first.version === 1, "Expected the provider's current schema version.");
      for (const name of [
        "migrations",
        "snapshots",
        "domainSnapshots",
        "domainHeads",
        "revisions",
        "batchRecords",
        "generalLedgerPostings",
      ]) assert(first.objectStoreNames.contains(name), "Missing IndexedDB store: " + name);
    });

    await check("independent connection visibility", async () => {
      second = await openIndexedDBDatabase(databaseName);
      secondAdapter = new IndexedDBAdapter(second, { namespace });
      await secondAdapter.initialize();
      secondStore = createAccountingStore({ adapter: secondAdapter });
      await runIndexedDBTransaction(first, ["revisions"], "readwrite", (transaction) =>
        transaction.put("revisions", {
          namespace,
          collection: "browser-conformance",
          scopeId: "connection-visibility",
          revision: 7,
        }));
      const visible = await readRevision(second, namespace, "connection-visibility");
      assert(visible?.revision === 7, "A second native connection did not observe the committed record.");
    });

    await check("real journal posting races across independent IndexedDB adapters and persists exact General Ledger values", async () => {
      const { context, chart } = createAccountingFixture();
      const amountMinor = "900719925474099312345678901234567890";
      const approved = await createApprovedJournal(
        firstStore,
        context,
        chart,
        "journal:wave-j-browser-primary",
        amountMinor,
      );
      const batch = createPostingBatch(
        approved,
        context,
        chart,
        "wave-j-browser-primary",
        "key:wave-j-browser-primary",
      );
      const [left, right] = await Promise.all([
        firstStore.journals.commitBatch(batch),
        secondStore.journals.commitBatch(batch),
      ]);
      assert(
        [left.outcome, right.outcome].sort().join(",") === "committed,replayed",
        "Two independent browser adapters did not produce one posting commit and one replay.",
      );
      const committed = left.outcome === "committed" ? left : right;
      await firstStore.projectJournalBatch(committed);

      const persisted = await secondStore.journals.getJournal(context.ledgerBook.id, approved.id);
      assert(persisted?.status === "posted", "The committed journal was not visible as posted through the second adapter.");
      assert(
        persisted.lines[0]?.amount.toMinorString() === amountMinor,
        "The real journal repository did not preserve exact MajikMoney minor units.",
      );
      const ledger = await secondStore.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        limit: 10,
      });
      assert(ledger.items.length === 2, "The real General Ledger projection did not contain both journal lines.");
      assert(
        ledger.items.every((posting) => posting.amount.toMinorString() === amountMinor && posting.amount.currency.code === "PHP"),
        "The real General Ledger projection changed the amount or currency.",
      );

      const firstPage = await firstStore.generalLedger.queryPostings({
        bookId: context.ledgerBook.id,
        limit: 1,
      });
      assert(firstPage.nextCursor !== undefined, "The first General Ledger page did not return a continuation cursor.");

      const conflictingApproved = await createApprovedJournal(
        firstStore,
        context,
        chart,
        "journal:wave-j-browser-conflicting",
        "12000",
      );
      const changedBatch = createPostingBatch(
        conflictingApproved,
        context,
        chart,
        "wave-j-browser-conflicting",
        batch.idempotencyKey,
      );
      let changedReplayRejected = false;
      try {
        await secondStore.journals.commitBatch(changedBatch);
      } catch {
        changedReplayRejected = true;
      }
      assert(changedReplayRejected, "A changed posting request reused an idempotency key without conflict.");

      const secondApproved = await createApprovedJournal(
        firstStore,
        context,
        chart,
        "journal:wave-j-browser-second",
        "25000",
      );
      const secondBatch = createPostingBatch(
        secondApproved,
        context,
        chart,
        "wave-j-browser-second",
        "key:wave-j-browser-second",
      );
      const secondCommit = await firstStore.journals.commitBatch(secondBatch);
      assert(secondCommit.outcome === "committed", "A new journal did not commit after the first posting.");
      await firstStore.projectJournalBatch(secondCommit);
      let staleCursorRejected = false;
      try {
        await secondStore.generalLedger.queryPostings({
          bookId: context.ledgerBook.id,
          limit: 1,
          cursor: firstPage.nextCursor,
        });
      } catch (error) {
        staleCursorRejected = error instanceof AccountingPersistenceCursorError;
      }
      assert(staleCursorRejected, "A General Ledger cursor was not invalidated after a concurrent posting.");
    });

    await check("serialized concurrent native read-modify-write transactions", async () => {
      const scopeId = "concurrent-increments";
      await Promise.all([
        ...Array.from({ length: 12 }, () => increment(first, namespace, scopeId)),
        ...Array.from({ length: 12 }, () => increment(second, namespace, scopeId)),
      ]);
      const finalValue = await readRevision(first, namespace, scopeId);
      assert(finalValue?.revision === 24, "Concurrent IndexedDB increments lost an update.");
    });

    await check("native transaction abort rollback", async () => {
      const scopeId = "aborted-write";
      let rejected = false;
      try {
        await runIndexedDBTransaction(first, ["revisions"], "readwrite", async (transaction) => {
          await transaction.put("revisions", {
            namespace,
            collection: "browser-conformance",
            scopeId,
            revision: 99,
          });
          throw new Error("wave-j injected transaction abort");
        });
      } catch (error) {
        rejected = error instanceof Error && error.message === "wave-j injected transaction abort";
      }
      assert(rejected, "The transaction callback failure was not propagated.");
      assert((await readRevision(first, namespace, scopeId)) === undefined,
        "A failed native transaction retained a partial write.");
    });

    await check("exact MajikMoney serialization through the provider codec", async () => {
      const amount = MajikMoney.fromMinor("900719925474099312345678901234567890", "PHP");
      const encoded = encodeIndexedDBSnapshot({ amount, label: "browser-exact-money" });
      const decoded = decodeIndexedDBSnapshot(encoded);
      assert(decoded.amount instanceof MajikMoney, "Decoded money value was not rehydrated as MajikMoney.");
      assert(decoded.amount.toMinorString() === "900719925474099312345678901234567890",
        "IndexedDB codec changed the exact integer minor-unit value.");
      assert(decoded.amount.currency.code === "PHP", "IndexedDB codec changed the money currency.");
    });

    await check("dedicated module worker shares native IndexedDB state", async () => {
      worker = new Worker("/tests/browser/fixtures/indexeddb-worker.js", { type: "module" });
      const workerResult = waitForWorker(worker, {
        type: "increment",
        requestId: "wave-j-worker",
        databaseName,
        namespace,
        scopeId: "worker-shared-state",
        count: 8,
      });
      const mainThreadWrites = Promise.all(
        Array.from({ length: 8 }, () => increment(first, namespace, "worker-shared-state")),
      );
      const [result] = await Promise.all([workerResult, mainThreadWrites]);
      assert(result.count === 8, "Worker did not complete the requested writes.");
      const finalValue = await readRevision(first, namespace, "worker-shared-state");
      assert(finalValue?.revision === 16, "Concurrent main-thread and worker writes lost an update.");
    });

    await check("namespace backup/restore validates checksums and preserves other namespaces", async () => {
      const amount = MajikMoney.fromMinor("900719925474099312345678901234567890", "PHP");
      const payloadJson = encodeIndexedDBSnapshot({ amount, source: "browser-backup" });
      await runIndexedDBTransaction(first, ["snapshots"], "readwrite", (transaction) =>
        transaction.add("snapshots", {
          namespace,
          collection: "browser-test",
          snapshotId: "exact-money",
          version: 1,
          payloadJson,
          createdAt: new Date().toISOString(),
        }));

      const backup = await sourceAdapter.createBackup();
      assert(/^[a-f0-9]{64}$/.test(backup.sha256), "Backup digest is not a SHA-256 hex string.");

      const restoreName = "accounting-engine-wave-j-restore-" + crypto.randomUUID();
      const target = await openIndexedDBDatabase(restoreName);
      const targetAdapter = new IndexedDBAdapter(target, { namespace });
      try {
        await targetAdapter.initialize();
        const preservedNamespace = namespace + "-preserved";
        await runIndexedDBTransaction(target, ["revisions"], "readwrite", (transaction) =>
          transaction.put("revisions", {
            namespace: preservedNamespace,
            collection: "browser-conformance",
            scopeId: "preserved",
            revision: 41,
          }));
        await targetAdapter.restoreBackup(backup);
        const restoredRows = await runIndexedDBTransaction(target, ["snapshots", "revisions"], "readonly", async (transaction) => ({
          snapshots: await transaction.getAll("snapshots"),
          moneyRevision: await transaction.get("revisions", [namespace, "browser-conformance", "concurrent-increments"]),
          preserved: await transaction.get("revisions", [preservedNamespace, "browser-conformance", "preserved"]),
        }));
        const restoredSnapshot = restoredRows.snapshots.find((row) => row.snapshotId === "exact-money");
        const restoredMoney = decodeIndexedDBSnapshot(restoredSnapshot.payloadJson);
        assert(restoredMoney.amount.toMinorString() === "900719925474099312345678901234567890",
          "Backup/restore did not preserve exact MajikMoney minor units.");
        assert(restoredRows.moneyRevision?.revision === 24, "Backup/restore omitted namespace revision state.");
        assert(restoredRows.preserved?.revision === 41, "Restore modified an unrelated namespace.");

        let checksumRejected = false;
        try {
          await targetAdapter.restoreBackup({ ...backup, sha256: "0".repeat(64) });
        } catch {
          checksumRejected = true;
        }
        assert(checksumRejected, "A backup with a mismatched checksum was accepted.");
        const afterRejectedRestore = await readRevision(target, namespace, "concurrent-increments");
        assert(afterRejectedRestore?.revision === 24, "Rejected restore modified existing namespace data.");
      } finally {
        target.close();
        await new Promise((resolve) => {
          const deletion = indexedDB.deleteDatabase(restoreName);
          deletion.onsuccess = () => resolve();
          deletion.onerror = () => resolve();
          deletion.onblocked = () => resolve();
        });
      }
    });

    await check("versionchange closes the old connection and permits an upgrade", async () => {
      globalThis.__waveJVersionChanged = false;
      const upgrade = await new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 2);
        request.onupgradeneeded = () => request.result.createObjectStore("waveJUpgradeProbe");
        request.onerror = () => reject(request.error || new Error("Version upgrade failed."));
        request.onblocked = () => reject(new Error("Library connection did not close on versionchange."));
        request.onsuccess = () => resolve(request.result);
      });
      assert(globalThis.__waveJVersionChanged === true, "The provider versionchange callback was not invoked.");
      assert(upgrade.objectStoreNames.contains("waveJUpgradeProbe"), "The version-two upgrade did not commit.");
      upgrade.close();
    });

    await check("blocked upgrade notifies while another native connection remains open", async () => {
      const blockerRequest = indexedDB.open(databaseName, 2);
      const blocker = await new Promise((resolve, reject) => {
        blockerRequest.onerror = () => reject(blockerRequest.error || new Error("Could not open upgrade blocker."));
        blockerRequest.onsuccess = () => resolve(blockerRequest.result);
      });
      let blockedObserved = false;
      const upgradeRequest = indexedDB.open(databaseName, 3);
      const upgraded = new Promise((resolve, reject) => {
        upgradeRequest.onupgradeneeded = () => upgradeRequest.result.createObjectStore("waveJUpgradeProbeV3");
        upgradeRequest.onblocked = () => {
          blockedObserved = true;
          blocker.close();
        };
        upgradeRequest.onerror = () => reject(upgradeRequest.error || new Error("Blocked upgrade failed."));
        upgradeRequest.onsuccess = () => resolve(upgradeRequest.result);
      });
      const upgradedDatabase = await upgraded;
      assert(blockedObserved, "The native blocked-upgrade event was not observed.");
      assert(upgradedDatabase.objectStoreNames.contains("waveJUpgradeProbeV3"), "The unblocked upgrade did not finish.");
      upgradedDatabase.close();
    });

    await check("native database close and upgrade completion", async () => {
      second.close();
      second = undefined;
      first.close();
      first = undefined;
      const probe = await new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName);
        request.onerror = () => reject(request.error || new Error("Could not reopen upgraded database."));
        request.onsuccess = () => resolve(request.result);
      });
      assert(probe.version === 3, "The final native schema version did not persist.");
      probe.close();
    });

    return { ok: true, checks };
  } finally {
    worker?.terminate();
    if (secondAdapter !== undefined) await secondAdapter.close();
    if (sourceAdapter !== undefined) await sourceAdapter.close();
    second?.close();
    first?.close();
    await new Promise((resolve) => {
      const deletion = indexedDB.deleteDatabase(databaseName);
      deletion.onsuccess = () => resolve();
      deletion.onerror = () => resolve();
      deletion.onblocked = () => resolve();
    });
  }
}

run().then(async (result) => {
  document.body.dataset.status = "passed";
  document.body.textContent = "Wave J IndexedDB browser checks passed: " + result.checks.join(", ");
  await fetch("/__wave-j-result", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(result),
  });
}).catch(async (error) => {
  const result = { ok: false, checks, error: error instanceof Error ? error.stack || error.message : String(error) };
  document.body.dataset.status = "failed";
  document.body.textContent = result.error;
  await fetch("/__wave-j-result", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(result),
  });
});

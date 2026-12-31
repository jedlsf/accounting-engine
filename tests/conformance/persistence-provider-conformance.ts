import { describe, expect, it } from "vitest";
import {
  AccountingPeriodPostingError,
  AccountingPersistenceConflictError,
  AccountingPersistenceCursorError,
  approveJournalEntry,
  createAccountingIdentifier,
  createAccountingPeriodControl,
  createReversalJournal,
  parseAccountingInstant,
  prepareGeneralLedgerRebuild,
  prepareJournalPostingBatch,
  softCloseAccountingPeriod,
  submitJournalEntry,
} from "../../src/index.js";
import type {
  AccountingPersistenceAdapter,
  AccountingStore,
  PersistenceAdapterCapabilities,
  PersistenceAdapterDescriptor,
  PersistenceAdapterHealth,
  PersistenceBackup,
  PersistenceMigrationResult,
  ReportingPersistenceAdapter,
} from "../../src/index.js";
import { phase3Audit, phase3CreateApproved, phase3Fixture, phase3PostJournal } from "../unit/phase3-fixtures.js";
import { reportArtifactInput } from "../unit/report-artifact-fixtures.js";

/** Runtime surface required from each concrete provider in the conformance suite. */
export type PersistenceProviderUnderTest = AccountingPersistenceAdapter & {
  readonly descriptor: PersistenceAdapterDescriptor;
  readonly capabilities: PersistenceAdapterCapabilities;
  readonly reporting?: ReportingPersistenceAdapter;
  initialize(): Promise<void>;
  close(): Promise<void>;
  healthCheck(): Promise<PersistenceAdapterHealth>;
  migrate(): Promise<PersistenceMigrationResult>;
  createBackup(): Promise<PersistenceBackup>;
  restoreBackup(backup: PersistenceBackup): Promise<void>;
};

/** One concrete adapter instance and its composed Accounting Store. */
export interface PersistenceProviderTestHandle {
  readonly adapter: PersistenceProviderUnderTest;
  readonly store: AccountingStore;
  close(): Promise<void>;
}

/**
 * Creates two independent provider instances that address the same logical
 * namespace and physical backing store. For SQL providers, they must use
 * separate connections/pools; for IndexedDB, they must use separate database
 * connections. A process-local shared mock is not a valid implementation.
 */
export interface PersistenceProviderConformanceFactory {
  createIndependentPair(namespace: string): Promise<readonly [
    PersistenceProviderTestHandle,
    PersistenceProviderTestHandle,
  ]>;
}

let suiteSequence = 0;

function nextNamespace(provider: string): string {
  suiteSequence += 1;
  return "conformance-" + provider + "-" + String(suiteSequence);
}

/**
 * Registers the shared provider contract against a concrete database/runtime.
 * The suite deliberately checks repository effects through independent adapter
 * instances rather than merely inspecting provider-specific types or flags.
 */
export function registerPersistenceProviderConformance(
  providerName: string,
  factory: PersistenceProviderConformanceFactory,
): void {
  describe(providerName + " AccountingPersistenceAdapter conformance", () => {
    it("initializes idempotently and reports only the capabilities implemented by its provider hooks", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);

        expect(first.adapter.descriptor.provider).toBe(providerName.toLowerCase());
        expect(first.adapter.capabilities).toMatchObject({
          atomicTransactions: true,
          crossProcessConcurrency: false,
          durable: false,
          schemaMigrations: true,
          backupRestore: true,
        });
        expect(second.adapter.capabilities).toEqual(first.adapter.capabilities);

        const migration = await first.adapter.migrate();
        expect(migration.currentVersion).toBeGreaterThan(0);
        expect(migration.appliedMigrations).toEqual([]);

        expect((await first.adapter.healthCheck()).status).toBe("healthy");
        expect((await second.adapter.healthCheck()).status).toBe("healthy");

        const backup = await second.adapter.createBackup();
        expect(backup.sourceProvider).toBe(providerName.toLowerCase());
        expect(backup.namespace).toBe(first.adapter.descriptor.namespace);
        expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);
      } finally {
        await closePair(first, second);
      }
    });

    it("serializes a cross-connection posting race, preserves exact money, rejects changed replay, and invalidates stale cursors", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);
        const { context, chart } = phase3Fixture();
        const exactMinor = "900719925474099312345678901234567890";
        const approved = await phase3CreateApproved(first.store, {
          id: "journal:conformance-primary",
          context,
          chart,
          debitMinor: exactMinor,
          creditMinor: exactMinor,
        });
        const batch = prepareJournalPostingBatch({
          id: createAccountingIdentifier("posting-batch", "batch:conformance-primary"),
          idempotencyKey: "key:conformance-primary",
          occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
          actor: { id: "posting-service", kind: "service" },
          source: {
            system: "provider-conformance",
            type: "journal",
            identifier: "conformance-primary",
          },
          items: [{ journal: approved, context, chart }],
        });

        const [firstResult, secondResult] = await Promise.all([
          first.store.journals.commitBatch(batch),
          second.store.journals.commitBatch(batch),
        ]);
        expect([firstResult.outcome, secondResult.outcome].sort()).toEqual(["committed", "replayed"]);

        const committed = firstResult.outcome === "committed" ? firstResult : secondResult;
        await second.store.projectJournalBatch(committed);

        const persisted = await first.store.journals.getJournal(context.ledgerBook.id, approved.id);
        expect(persisted?.status).toBe("posted");
        expect(persisted?.lines[0]?.amount.toMinorString()).toBe(exactMinor);
        expect(persisted?.lines[0]?.amount.currency.code).toBe("PHP");

        const page = await first.store.generalLedger.queryPostings({
          bookId: context.ledgerBook.id,
          accountingPeriodId: context.accountingPeriod.id,
          limit: 1,
        });
        expect(page.items).toHaveLength(1);
        expect(page.items[0]?.amount.toMinorString()).toBe(exactMinor);
        expect(page.nextCursor).toBeDefined();
        const cursor = page.nextCursor;
        if (cursor === undefined) throw new Error("Expected a revision-bound General Ledger cursor.");

        const changedJournal = await phase3CreateApproved(second.store, {
          id: "journal:conformance-changed-replay",
          context,
          chart,
        });
        const changedBatch = prepareJournalPostingBatch({
          id: createAccountingIdentifier("posting-batch", "batch:conformance-changed-replay"),
          idempotencyKey: batch.idempotencyKey,
          occurredAt: parseAccountingInstant("2026-12-30T13:05:00+08:00"),
          actor: { id: "posting-service", kind: "service" },
          source: {
            system: "provider-conformance",
            type: "journal",
            identifier: "conformance-changed-replay",
          },
          items: [{ journal: changedJournal, context, chart }],
        });
        await expect(second.store.journals.commitBatch(changedBatch))
          .rejects.toThrow("already been used for a different posting request");

        await phase3PostJournal(first.store, {
          id: "journal:conformance-second",
          context,
          chart,
        });
        await expect(second.store.generalLedger.queryPostings({
          bookId: context.ledgerBook.id,
          limit: 1,
          cursor,
        })).rejects.toBeInstanceOf(AccountingPersistenceCursorError);

        const rebuilt = await second.store.rebuildGeneralLedger(context.ledgerBook.id);
        expect(rebuilt.outcome).toBe("rebuilt");
        expect(rebuilt.postingCount).toBe(4);
        const fullLedger = await first.store.generalLedger.queryPostings({ bookId: context.ledgerBook.id });
        expect(fullLedger.items).toHaveLength(4);
        expect(fullLedger.items.every((posting) => posting.amount.currency.code === "PHP")).toBe(true);
      } finally {
        await closePair(first, second);
      }
    });

    it("rejects a General Ledger rebuild when its source journal history changes after preparation", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);
        const { context, chart } = phase3Fixture();
        await phase3PostJournal(first.store, {
          id: "journal:conformance-projection-source",
          context,
          chart,
        });

        const sourceRevision = await first.store.journals.getRevision(context.ledgerBook.id);
        const sourcePage = await first.store.journals.queryJournals({
          bookId: context.ledgerBook.id,
        });
        const staleRebuild = prepareGeneralLedgerRebuild(
          sourcePage.items,
          context.ledgerBook.id,
          sourceRevision,
        );

        await phase3PostJournal(second.store, {
          id: "journal:conformance-projection-race",
          context,
          chart,
        });
        const projectionRevision = await first.store.generalLedger.getProjectionRevision(context.ledgerBook.id);
        await expect(first.store.generalLedger.replaceProjection({
          rebuild: staleRebuild,
          expectedProjectionRevision: projectionRevision,
        })).rejects.toBeInstanceOf(AccountingPersistenceConflictError);

        expect(await second.store.generalLedger.getProjectionRevision(context.ledgerBook.id))
          .toBe(projectionRevision);
        expect((await first.store.generalLedger.queryPostings({
          bookId: context.ledgerBook.id,
        })).items).toHaveLength(4);
      } finally {
        await closePair(first, second);
      }
    });

    it("shares immutable Wave E/F snapshot replay, conflict, and sequential-version semantics across connections", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);
        const repositoryOne = first.store.reporting.reportArtifacts;
        const repositoryTwo = second.store.reporting.reportArtifacts;
        const snapshot = reportArtifactInput();

        const [created, replay] = await Promise.all([
          repositoryOne.create(snapshot),
          repositoryTwo.create(snapshot),
        ]);
        expect(created).toMatchObject(snapshot);
        expect(replay).toMatchObject(snapshot);

        const changed = {
          ...snapshot,
          content: { ...snapshot.content, sha256: "b".repeat(64) },
        };
        await expect(repositoryTwo.create(changed))
          .rejects.toBeInstanceOf(AccountingPersistenceConflictError);

        const nextVersion = { ...snapshot, version: 2 };
        const appended = await repositoryTwo.create(nextVersion);
        expect(appended.version).toBe(2);
        expect(await repositoryOne.getLatest(snapshot.id)).toMatchObject({ id: snapshot.id, version: 2 });
      } finally {
        await closePair(first, second);
      }
    });

    it("commits reversal journals and original-journal status atomically across independent connections", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);
        const { context, chart } = phase3Fixture();
        const postedOriginal = await phase3PostJournal(first.store, {
          id: "journal:conformance-reversal-original",
          context,
          chart,
        });
        const original = await second.store.journals.getJournal(context.ledgerBook.id, postedOriginal.id);
        if (original === undefined) throw new Error("The original posted journal must be persisted.");

        const reversalDraft = createReversalJournal(original, {
          id: createAccountingIdentifier("journal", "journal:conformance-reversal-entry"),
          lineIds: original.lines.map((_line, index) =>
            createAccountingIdentifier("journal-line", "line:conformance-reversal:" + String(index + 1))),
          accountingDate: context.accountingDate,
          audit: phase3Audit("conformance-reversal"),
          memo: "Cross-provider atomic reversal conformance.",
        }, { context, chart });
        await first.store.journals.createDraft(reversalDraft);

        const submitted = submitJournalEntry(reversalDraft, {
          actor: { id: "accountant-1", kind: "user" },
          occurredAt: parseAccountingInstant("2026-12-30T13:10:00+08:00"),
        }, { context, chart });
        await first.store.journals.appendSnapshot(submitted, reversalDraft.version);
        const approved = approveJournalEntry(submitted, {
          actor: { id: "accountant-1", kind: "user" },
          occurredAt: parseAccountingInstant("2026-12-30T13:20:00+08:00"),
        }, { context, chart });
        await first.store.journals.appendSnapshot(approved, submitted.version);

        const batch = prepareJournalPostingBatch({
          id: createAccountingIdentifier("posting-batch", "batch:conformance-reversal"),
          idempotencyKey: "key:conformance-reversal",
          occurredAt: parseAccountingInstant("2026-12-30T13:30:00+08:00"),
          actor: { id: "posting-service", kind: "service" },
          source: {
            system: "provider-conformance",
            type: "journal-reversal",
            identifier: "conformance-reversal",
          },
          items: [{ journal: approved, context, chart, reversesJournal: original }],
        });
        const [committed, replayed] = await Promise.all([
          first.store.journals.commitBatch(batch),
          second.store.journals.commitBatch(batch),
        ]);
        expect([committed.outcome, replayed.outcome].sort()).toEqual(["committed", "replayed"]);

        const storedOriginal = await second.store.journals.getJournal(context.ledgerBook.id, original.id);
        const storedReversal = await first.store.journals.getJournal(context.ledgerBook.id, approved.id);
        expect(storedOriginal).toMatchObject({
          status: "reversed",
          reversedByJournalId: approved.id,
          version: original.version + 1,
        });
        expect(storedReversal).toMatchObject({
          status: "posted",
          reversalOfJournalId: original.id,
        });

        await first.store.projectJournalBatch(committed.outcome === "committed" ? committed : replayed);
        const postings = (await second.store.generalLedger.queryPostings({
          bookId: context.ledgerBook.id,
        })).items;
        expect(postings).toHaveLength(4);
        for (const originalLine of original.lines) {
          const originalPosting = postings.find((posting) =>
            posting.journalId === original.id && posting.journalLineId === originalLine.id);
          const reversalPosting = postings.find((posting) =>
            posting.journalId === approved.id && posting.reversalOfJournalId === original.id &&
            posting.reversalOfJournalId !== undefined &&
            posting.journalLineId === approved.lines.find((line) =>
              line.reversesLineId === originalLine.id)?.id);
          expect(originalPosting).toBeDefined();
          expect(reversalPosting).toBeDefined();
          expect(reversalPosting?.side).toBe(originalPosting?.side === "debit" ? "credit" : "debit");
          expect(reversalPosting?.amount.toMinorString()).toBe(originalLine.amount.toMinorString());
          expect(reversalPosting?.amount.currency.code).toBe(originalLine.amount.currency.code);
        }

        const rebuilt = await second.store.rebuildGeneralLedger(context.ledgerBook.id);
        expect(rebuilt.postingCount).toBe(4);
      } finally {
        await closePair(first, second);
      }
    });

    it("enforces period-close posting policy through an independent transaction and leaves no partial journal commit", async () => {
      const [first, second] = await factory.createIndependentPair(nextNamespace(providerName));
      try {
        await Promise.all([first.adapter.initialize(), second.adapter.initialize()]);
        const { context, chart } = phase3Fixture();
        const control = createAccountingPeriodControl({
          id: createAccountingIdentifier("period-control", "period-control:" + nextNamespace(providerName)),
          period: context.accountingPeriod,
          audit: phase3Audit("provider-conformance-period-control"),
        });
        await first.store.periods.createControl(control);
        const softClosed = softCloseAccountingPeriod(control, {
          actor: { id: "period-controller", kind: "user" },
          occurredAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
          reason: "The normal posting window has ended.",
        });
        await second.store.periods.appendControl(softClosed, control.version);

        const approved = await phase3CreateApproved(first.store, {
          id: "journal:conformance-period-closed",
          context,
          chart,
        });
        const batch = prepareJournalPostingBatch({
          id: createAccountingIdentifier("posting-batch", "batch:conformance-period-closed"),
          idempotencyKey: "key:conformance-period-closed",
          occurredAt: parseAccountingInstant("2026-12-30T12:10:00+08:00"),
          actor: { id: "posting-service", kind: "service" },
          source: {
            system: "provider-conformance",
            type: "journal",
            identifier: "conformance-period-closed",
          },
          items: [{ journal: approved, context, chart }],
        });

        const revisionBefore = await second.store.journals.getRevision(context.ledgerBook.id);
        await expect(second.store.journals.commitBatch(batch))
          .rejects.toBeInstanceOf(AccountingPeriodPostingError);

        expect(await first.store.journals.getRevision(context.ledgerBook.id)).toBe(revisionBefore);
        expect((await second.store.journals.getJournal(context.ledgerBook.id, approved.id))?.status)
          .toBe("approved");
        expect((await first.store.periods.getControl(
          context.ledgerBook.id,
          context.accountingPeriod.id,
        ))?.status).toBe("soft-closed");
      } finally {
        await closePair(first, second);
      }
    });
  });
}

async function closePair(
  first: PersistenceProviderTestHandle,
  second: PersistenceProviderTestHandle,
): Promise<void> {
  await Promise.all([first.close(), second.close()]);
}

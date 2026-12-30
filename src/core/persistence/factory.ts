import {
  prepareGeneralLedgerProjectionBatch,
  prepareGeneralLedgerRebuild,
  commitGeneralLedgerProjectionBatch,
} from "../general-ledger/projection.js";
import { GeneralLedgerValidationError } from "../general-ledger/errors.js";
import { calculateTrialBalance } from "../trial-balance/calculation.js";
import { AccountingPersistenceConflictError, AccountingPersistenceValidationError } from "./errors.js";
import { createInMemoryAccountingPersistenceAdapter } from "./in-memory.js";
import type {
  AccountingPersistenceAdapter,
  AccountingStore,
  AccountingStoreOptions,
  AccountingPage,
} from "./types.js";
import type { JournalEntry, JournalPostingCommitResult } from "../journal-accounting/types.js";
import type { GeneralLedgerPosting, GeneralLedgerProjectionCommitResult, GeneralLedgerRebuildResult } from "../general-ledger/types.js";
import type { TrialBalance, TrialBalanceQuery } from "../trial-balance/types.js";
import type { LedgerBookId } from "../accounting-foundations/types.js";

const STORE_PAGE_SIZE = 500;
const MAX_STORE_JOURNAL_HISTORY = 500_000;
const MAX_STORE_LEDGER_POSTINGS = 1_000_000;

/**
 * Creates an Accounting Store over a caller-supplied provider or a fresh in-memory adapter.
 *
 * The returned store exposes provider-neutral journal and General Ledger repositories
 * plus safe orchestration for projection, rebuild, and Trial Balance queries. Each
 * call without an adapter creates isolated memory; there is no process-global singleton.
 *
 * @param options Optional custom composite persistence adapter.
 */
export function createAccountingStore(options: AccountingStoreOptions = {}): AccountingStore {
  const adapter = options.adapter ?? createInMemoryAccountingPersistenceAdapter();

  const projectJournalBatch = async (
    result: JournalPostingCommitResult,
  ): Promise<GeneralLedgerProjectionCommitResult> => {
    const firstJournal = result.journals[0];
    if (firstJournal === undefined) {
      throw new GeneralLedgerValidationError([{
        code: "required",
        path: "journals",
        message: "A journal commit result must contain at least one posted journal to project.",
      }]);
    }
    const bookId = firstJournal.bookId;
    const sourceRevision = await adapter.journals.getRevision(bookId);
    const history = await readAllJournals(adapter, bookId);
    const revisionAfterRead = await adapter.journals.getRevision(bookId);
    if (sourceRevision !== revisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history changed while the General Ledger projection was being prepared.", {
        bookId,
        sourceRevision,
        revisionAfterRead,
      });
    }
    const batch = prepareGeneralLedgerProjectionBatch(result, history);
    return commitGeneralLedgerProjectionBatch(batch, adapter.generalLedger);
  };

  const rebuildGeneralLedger = async (
    bookId: LedgerBookId,
  ): Promise<GeneralLedgerRebuildResult> => {
    const sourceRevision = await adapter.journals.getRevision(bookId);
    const projectionRevision = await adapter.generalLedger.getProjectionRevision(bookId);
    const history = await readAllJournals(adapter, bookId);
    const revisionAfterRead = await adapter.journals.getRevision(bookId);
    if (sourceRevision !== revisionAfterRead) {
      throw new AccountingPersistenceConflictError("Journal history changed while the General Ledger rebuild was being prepared.", {
        bookId,
        sourceRevision,
        revisionAfterRead,
      });
    }
    const rebuild = prepareGeneralLedgerRebuild(history, bookId, sourceRevision);
    return adapter.generalLedger.replaceProjection({
      rebuild,
      expectedProjectionRevision: projectionRevision,
    });
  };

  const queryTrialBalance = async (
    input: TrialBalanceQuery,
  ): Promise<TrialBalance> => {
    const bookId = input.context.ledgerBook.id;
    const revision = await adapter.generalLedger.getProjectionRevision(bookId);
    const postings = await readAllPostings(adapter, bookId);
    const revisionAfterRead = await adapter.generalLedger.getProjectionRevision(bookId);
    if (revision !== revisionAfterRead) {
      throw new AccountingPersistenceConflictError("General Ledger changed while the Trial Balance history was being read.", {
        bookId,
        revision,
        revisionAfterRead,
      });
    }
    return calculateTrialBalance({ ...input, postings });
  };

  return Object.freeze({
    adapter,
    journals: adapter.journals,
    generalLedger: adapter.generalLedger,
    projectJournalBatch,
    rebuildGeneralLedger,
    queryTrialBalance,
  });
}

async function readAllJournals(
  adapter: AccountingPersistenceAdapter,
  bookId: LedgerBookId,
): Promise<readonly JournalEntry[]> {
  const items: JournalEntry[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingPage<JournalEntry> = await adapter.journals.queryJournals({
      bookId,
      limit: STORE_PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > MAX_STORE_JOURNAL_HISTORY) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "journalHistory",
        message: `Full General Ledger projection history may contain at most ${MAX_STORE_JOURNAL_HISTORY} journals per store operation.`,
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

async function readAllPostings(
  adapter: AccountingPersistenceAdapter,
  bookId: LedgerBookId,
): Promise<readonly GeneralLedgerPosting[]> {
  const items: GeneralLedgerPosting[] = [];
  let cursor: string | undefined;
  do {
    const page: AccountingPage<GeneralLedgerPosting> = await adapter.generalLedger.queryPostings({
      bookId,
      limit: STORE_PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...page.items);
    if (items.length > MAX_STORE_LEDGER_POSTINGS) {
      throw new AccountingPersistenceValidationError([{
        code: "resource-limit",
        path: "generalLedgerHistory",
        message: `Trial Balance history may contain at most ${MAX_STORE_LEDGER_POSTINGS} postings per store operation.`,
      }]);
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return Object.freeze(items);
}

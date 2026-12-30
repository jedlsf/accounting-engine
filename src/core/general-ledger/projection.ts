import { MajikMoney } from "@thezelijah/majik-money";
import { GeneralLedgerProjectionContractError, GeneralLedgerValidationError } from "./errors.js";
import type {
  GeneralLedgerPosting,
  LedgerAccountBalance,
  PreparedGeneralLedgerProjectionBatch,
  PreparedGeneralLedgerRebuild,
} from "./types.js";
import type { JournalPostingCommitResult } from "../journal-accounting/types.js";
import type { GeneralLedgerProjectionPort, GeneralLedgerProjectionCommitResult } from "./types.js";
import type { JournalEntry, JournalEntryType } from "../journal-accounting/types.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { LedgerBookId } from "../accounting-foundations/types.js";

/** Maximum number of ledger postings accepted in one projection batch. */
export const MAX_GENERAL_LEDGER_PROJECTION_POSTINGS = 5_000;

/** Maximum number of historical postings accepted in one full-book rebuild. */
export const MAX_GENERAL_LEDGER_REBUILD_POSTINGS = 1_000_000;

/** Maximum number of reversal links traversed while resolving effective journal classification. */
export const MAX_REVERSAL_CHAIN_DEPTH = 128;

/**
 * Prepares one General Ledger posting for every line in a committed journal batch.
 *
 * Complete journal history may be supplied to resolve reversals of reversals.
 * The current commit's journal and reversed-original snapshots are always included.
 *
 * @param result Durable journal posting result returned by JournalPostingPort.
 * @param journalHistory Previously committed journal snapshots for the same book.
 * @returns Detached, immutable, deterministic projection batch.
 * @throws GeneralLedgerValidationError If source data is incomplete or inconsistent.
 */
export function prepareGeneralLedgerProjectionBatch(
  result: JournalPostingCommitResult,
  journalHistory: readonly JournalEntry[] = [],
): PreparedGeneralLedgerProjectionBatch {
  const history = [
    ...journalHistory,
    ...result.reversedOriginals,
    ...result.journals,
  ];
  const bookId = result.journals[0]?.bookId;
  const issues: AccountingValidationIssue[] = [];
  if (bookId === undefined || result.journals.length === 0) {
    issues.push(issue("journals", "A committed journal batch must contain at least one posted journal."));
  }

  const byId = indexJournalHistory(history, bookId, issues);
  const postings: GeneralLedgerPosting[] = [];
  for (const [journalIndex, journal] of result.journals.entries()) {
    const posting = journal.posting;
    if (journal.status !== "posted" || posting === undefined ||
        posting.batchId !== result.batchId ||
        posting.requestFingerprint !== result.requestFingerprint ||
        journal.bookId !== bookId) {
      issues.push(issue(
        `journals[${journalIndex}]`,
        "Every projected journal must be posted in the committed source batch and the same book.",
      ));
      continue;
    }
    const effectiveType = resolveEffectiveJournalType(journal, byId, new Set<string>(), issues);
    if (effectiveType === undefined) continue;
    const firstLineAmount = journal.lines[0]?.amount;
    if (!(firstLineAmount instanceof MajikMoney)) {
      issues.push(issue(`journals[${journalIndex}].lines[0].amount`, "The first projected line must contain a MajikMoney amount."));
      continue;
    }
    const expectedCurrencyCode = firstLineAmount.currency.code;
    for (const [lineIndex, line] of journal.lines.entries()) {
      if (!(line.amount instanceof MajikMoney) || line.amount.toMinorBigInt() <= 0n ||
          line.amount.currency.code !== expectedCurrencyCode) {
        issues.push(issue(
          `journals[${journalIndex}].lines[${lineIndex}].amount`,
          "Ledger projection requires positive MajikMoney amounts in one journal currency.",
        ));
        continue;
      }
      const amount = cloneMoney(line.amount);
      postings.push(Object.freeze({
        id: Object.freeze({ journalId: journal.id, journalLineId: line.id }),
        entityId: journal.entityId,
        bookId: journal.bookId,
        accountingBasisId: journal.accountingBasisId,
        accountingPeriodId: journal.accountingPeriodId,
        chartOfAccountsId: journal.chartOfAccountsId,
        journalId: journal.id,
        journalLineId: line.id,
        journalType: journal.journalType,
        ...(journal.reversalOfJournalId === undefined ? {} : { reversalOfJournalId: journal.reversalOfJournalId }),
        accountingDate: journal.accountingDate,
        accountId: line.accountId,
        lineNumber: line.lineNumber,
        side: line.side,
        amount,
        currencyCode: amount.currency.code,
        ...(line.description === undefined ? {} : { description: line.description }),
        dimensions: Object.freeze((line.dimensions ?? []).map((assignment) => Object.freeze({ ...assignment }))),
        sourceJournalBatchId: posting.batchId,
        sourceJournalRequestFingerprint: posting.requestFingerprint,
        postedAt: posting.postedAt,
        postedBy: Object.freeze({ ...posting.postedBy }),
        effectiveJournalType: effectiveType,
      }) as GeneralLedgerPosting);
    }
  }
  if (postings.length > MAX_GENERAL_LEDGER_PROJECTION_POSTINGS) {
    issues.push(issue("postings", `A projection may contain at most ${MAX_GENERAL_LEDGER_PROJECTION_POSTINGS} postings.`));
  }
  if (issues.length > 0) throw new GeneralLedgerValidationError(issues);
  if (bookId === undefined) throw new GeneralLedgerValidationError([issue("bookId", "A ledger book is required.")]);
  postings.sort(comparePostings);

  const fingerprint = createGeneralLedgerProjectionFingerprint({
    id: result.batchId,
    bookId,
    sourceJournalRequestFingerprint: result.requestFingerprint,
    postings,
  });
  return Object.freeze({
    id: result.batchId,
    bookId,
    sourceJournalRequestFingerprint: result.requestFingerprint,
    requestFingerprint: fingerprint,
    postings: Object.freeze(postings),
  });
}

/**
 * Rebuilds the complete derived General Ledger projection from posted journal history.
 *
 * This function never writes or mutates journals. A persistence adapter must compare
 * sourceHistoryRevision and replace a book's derived rows atomically.
 *
 * @param journalHistory Complete posted/reversed journal snapshots for one book.
 * @param bookId Target ledger book.
 * @param sourceHistoryRevision Revision read from the journal repository before the query.
 * @returns Complete, deterministically ordered rebuild payload.
 */
export function prepareGeneralLedgerRebuild(
  journalHistory: readonly JournalEntry[],
  bookId: LedgerBookId,
  sourceHistoryRevision: number,
): PreparedGeneralLedgerRebuild {
  const issues: AccountingValidationIssue[] = [];
  if (!Number.isSafeInteger(sourceHistoryRevision) || sourceHistoryRevision < 0) {
    issues.push(issue("sourceHistoryRevision", "Journal history revision must be a non-negative safe integer."));
  }
  const byId = indexJournalHistory(journalHistory, bookId, issues);
  const currentJournals = [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
  const postings: GeneralLedgerPosting[] = [];
  for (const [journalIndex, journal] of currentJournals.entries()) {
    if (journal.posting === undefined) {
      issues.push(issue(`journals[${journalIndex}].posting`, "Posted journal history must include posting metadata."));
      continue;
    }
    const effectiveType = resolveEffectiveJournalType(journal, byId, new Set<string>(), issues);
    if (effectiveType === undefined) continue;
    const firstLineAmount = journal.lines[0]?.amount;
    if (!(firstLineAmount instanceof MajikMoney)) {
      issues.push(issue(`journals[${journalIndex}].lines[0].amount`, "The first rebuilt line must contain a MajikMoney amount."));
      continue;
    }
    const expectedCurrencyCode = firstLineAmount.currency.code;
    for (const [lineIndex, line] of journal.lines.entries()) {
      if (!(line.amount instanceof MajikMoney) || line.amount.toMinorBigInt() <= 0n ||
          line.amount.currency.code !== expectedCurrencyCode) {
        issues.push(issue(`journals[${journalIndex}].lines[${lineIndex}].amount`, "Invalid posted MajikMoney amount."));
        continue;
      }
      const amount = cloneMoney(line.amount);
      postings.push(Object.freeze({
        id: Object.freeze({ journalId: journal.id, journalLineId: line.id }),
        entityId: journal.entityId,
        bookId: journal.bookId,
        accountingBasisId: journal.accountingBasisId,
        accountingPeriodId: journal.accountingPeriodId,
        chartOfAccountsId: journal.chartOfAccountsId,
        journalId: journal.id,
        journalLineId: line.id,
        journalType: journal.journalType,
        ...(journal.reversalOfJournalId === undefined ? {} : { reversalOfJournalId: journal.reversalOfJournalId }),
        accountingDate: journal.accountingDate,
        accountId: line.accountId,
        lineNumber: line.lineNumber,
        side: line.side,
        amount,
        currencyCode: amount.currency.code,
        ...(line.description === undefined ? {} : { description: line.description }),
        dimensions: Object.freeze((line.dimensions ?? []).map((assignment) => Object.freeze({ ...assignment }))),
        sourceJournalBatchId: journal.posting.batchId,
        sourceJournalRequestFingerprint: journal.posting.requestFingerprint,
        postedAt: journal.posting.postedAt,
        postedBy: Object.freeze({ ...journal.posting.postedBy }),
        effectiveJournalType: effectiveType,
      }) as GeneralLedgerPosting);
    }
  }
  if (postings.length > MAX_GENERAL_LEDGER_REBUILD_POSTINGS) {
    issues.push(issue("postings", "Rebuild projection exceeds the supported bounded history size."));
  }
  if (issues.length > 0) throw new GeneralLedgerValidationError(issues);
  postings.sort(comparePostings);
  const sourceHistoryFingerprint = stableJson({
    bookId,
    journals: currentJournals.map(fullJournalSnapshotPayload),
  });
  return Object.freeze({
    bookId,
    sourceHistoryRevision,
    sourceHistoryFingerprint,
    postings: Object.freeze(postings),
  });
}

/**
 * Calculates exact debit, credit, and net balance values for a set of account postings.
 * @param postings Ledger postings for one account.
 * @param functionalCurrencyCode Expected ledger-book functional currency.
 */
export function calculateAccountBalance(
  postings: readonly GeneralLedgerPosting[],
  functionalCurrencyCode: GeneralLedgerPosting["currencyCode"],
): LedgerAccountBalance {
  let debitMinor = 0n;
  let creditMinor = 0n;
  let accountId: string | undefined;
  let bookId: LedgerBookId | undefined;
  for (const posting of postings) {
    if (!(posting.amount instanceof MajikMoney)) {
      throw new GeneralLedgerValidationError([
        issue("postings.amount", "Every account posting must contain a MajikMoney instance."),
      ]);
    }
    if (posting.currencyCode !== functionalCurrencyCode ||
        posting.amount.currency.code !== functionalCurrencyCode) {
      throw new GeneralLedgerValidationError([
        issue("postings", "Every account posting must use the ledger book functional currency."),
      ]);
    }
    if (accountId === undefined) {
      accountId = posting.accountId;
      bookId = posting.bookId;
    } else if (posting.accountId !== accountId || posting.bookId !== bookId) {
      throw new GeneralLedgerValidationError([
        issue("postings", "Account balance calculation accepts postings for one account in one ledger book."),
      ]);
    }
    const amount = posting.amount.toMinorBigInt();
    if (amount <= 0n) {
      throw new GeneralLedgerValidationError([
        issue("postings", "General Ledger postings must contain positive amounts."),
      ]);
    }
    if (posting.side === "debit") debitMinor += amount;
    else if (posting.side === "credit") creditMinor += amount;
    else throw new GeneralLedgerValidationError([issue("postings.side", "Posting side must be debit or credit.")]);
  }
  const net = debitMinor - creditMinor;
  return Object.freeze({
    currencyCode: functionalCurrencyCode,
    debitTotal: MajikMoney.fromMinor(debitMinor.toString(), functionalCurrencyCode),
    creditTotal: MajikMoney.fromMinor(creditMinor.toString(), functionalCurrencyCode),
    debitBalance: MajikMoney.fromMinor((net > 0n ? net : 0n).toString(), functionalCurrencyCode),
    creditBalance: MajikMoney.fromMinor((net < 0n ? -net : 0n).toString(), functionalCurrencyCode),
    netBalanceMinorUnits: net.toString(),
    balanceSide: net > 0n ? "debit" : net < 0n ? "credit" : "zero",
  });
}

function fullJournalSnapshotPayload(journal: JournalEntry) {
  return {
    id: journal.id,
    version: journal.version,
    status: journal.status,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    documentDate: journal.documentDate ?? null,
    transactionDate: journal.transactionDate ?? null,
    effectiveDate: journal.effectiveDate ?? null,
    memo: journal.memo,
    reference: journal.reference ?? null,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      description: line.description ?? null,
      dimensions: line.dimensions ?? [],
      reversesLineId: line.reversesLineId ?? null,
    })),
    sourceTransactionReference: journal.sourceTransactionReference ?? null,
    reversalOfJournalId: journal.reversalOfJournalId ?? null,
    reversedByJournalId: journal.reversedByJournalId ?? null,
    audit: journal.audit,
    lifecycleEvents: journal.lifecycleEvents,
    posting: journal.posting ?? null,
  };
}

function indexJournalHistory(
  history: readonly JournalEntry[],
  bookId: LedgerBookId | undefined,
  issues: AccountingValidationIssue[],
): Map<string, JournalEntry> {
  const result = new Map<string, JournalEntry>();
  for (const [index, journal] of history.entries()) {
    if (bookId !== undefined && journal.bookId !== bookId) continue;
    if (journal.status !== "posted" && journal.status !== "reversed") continue;
    const existing = result.get(journal.id);
    if (existing === undefined || journal.version > existing.version) {
      result.set(journal.id, journal);
      continue;
    }
    if (journal.version === existing.version &&
        stableJson(fullJournalSnapshotPayload(journal)) !== stableJson(fullJournalSnapshotPayload(existing))) {
      issues.push(issue(`journalHistory[${index}].id`, "Journal history contains conflicting snapshots at the same version."));
    }
  }
  return result;
}

function resolveEffectiveJournalType(
  journal: JournalEntry,
  history: ReadonlyMap<string, JournalEntry>,
  visiting: Set<string>,
  issues: AccountingValidationIssue[],
): JournalEntryType | undefined {
  if (journal.journalType !== "reversal") return journal.journalType;
  if (visiting.has(journal.id)) {
    issues.push(issue(`journalHistory[${journal.id}].reversalOfJournalId`, "Reversal lineage contains a cycle."));
    return undefined;
  }
  if (visiting.size >= MAX_REVERSAL_CHAIN_DEPTH) {
    issues.push(issue(`journalHistory[${journal.id}].reversalOfJournalId`, `Reversal lineage exceeds the maximum depth of ${MAX_REVERSAL_CHAIN_DEPTH}.`));
    return undefined;
  }
  if (journal.reversalOfJournalId === undefined) {
    issues.push(issue(`journalHistory[${journal.id}].reversalOfJournalId`, "Reversal journal is missing its original journal reference."));
    return undefined;
  }
  const original = history.get(journal.reversalOfJournalId);
  if (original === undefined || original.bookId !== journal.bookId || original.status !== "reversed") {
    issues.push(issue(`journalHistory[${journal.id}].reversalOfJournalId`, "Reversal lineage must resolve to the original reversed journal."));
    return undefined;
  }
  visiting.add(journal.id);
  const effective = resolveEffectiveJournalType(original, history, visiting, issues);
  visiting.delete(journal.id);
  return effective;
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  const clone = MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code);
  Object.freeze(clone);
  return clone;
}

function comparePostings(left: GeneralLedgerPosting, right: GeneralLedgerPosting): number {
  return left.accountingDate.localeCompare(right.accountingDate) ||
    left.journalId.localeCompare(right.journalId) ||
    left.lineNumber - right.lineNumber;
}

function postingPayload(posting: GeneralLedgerPosting) {
  return {
    id: posting.id,
    entityId: posting.entityId,
    bookId: posting.bookId,
    accountingBasisId: posting.accountingBasisId,
    accountingPeriodId: posting.accountingPeriodId,
    chartOfAccountsId: posting.chartOfAccountsId,
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    journalType: posting.journalType,
    effectiveJournalType: posting.effectiveJournalType,
    reversalOfJournalId: posting.reversalOfJournalId ?? null,
    accountingDate: posting.accountingDate,
    accountId: posting.accountId,
    lineNumber: posting.lineNumber,
    side: posting.side,
    amount: posting.amount.toJSON(),
    currencyCode: posting.currencyCode,
    description: posting.description ?? null,
    dimensions: posting.dimensions,
    sourceJournalBatchId: posting.sourceJournalBatchId,
    sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
    postedAt: posting.postedAt,
    postedBy: posting.postedBy,
  };
}

function stableJson(value: unknown): string {
  const serialized = JSON.stringify(sortKeys(value));
  if (serialized === undefined) {
    throw new TypeError("Accounting persistence payload could not be serialized as JSON.");
  }
  return serialized;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const target: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) target[key] = sortKeys(source[key]);
    return target;
  }
  return value;
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}


/**
 * Creates the canonical fingerprint for a complete General Ledger projection batch.
 * The adapter recomputes this value before persistence so a caller cannot reuse a
 * source batch identity with altered postings and an unchanged caller-supplied hash.
 */
export function createGeneralLedgerProjectionFingerprint(input: {
  readonly id: import("../journal-accounting/types.js").JournalPostingBatchId;
  readonly bookId: LedgerBookId;
  readonly sourceJournalRequestFingerprint: string;
  readonly postings: readonly GeneralLedgerPosting[];
}): string {
  return stableJson({
    bookId: input.bookId,
    sourceJournalBatchId: input.id,
    sourceJournalRequestFingerprint: input.sourceJournalRequestFingerprint,
    postings: input.postings.map(postingPayload),
  });
}

/**
 * Commits a prepared General Ledger projection and validates the adapter read-back.
 *
 * Durable idempotency and transactionality remain responsibilities of the adapter.
 * This function verifies that the adapter returned the complete prepared rows in the
 * same order, not merely matching batch identifiers or row counts.
 *
 * @param batch Complete immutable projection payload.
 * @param port Provider-neutral General Ledger projection port.
 */
export async function commitGeneralLedgerProjectionBatch(
  batch: PreparedGeneralLedgerProjectionBatch,
  port: GeneralLedgerProjectionPort,
): Promise<GeneralLedgerProjectionCommitResult> {
  const result = await port.appendBatch(batch);
  if ((result.outcome !== "committed" && result.outcome !== "replayed") ||
      result.batchId !== batch.id ||
      result.requestFingerprint !== batch.requestFingerprint ||
      result.postings.length !== batch.postings.length ||
      result.postings.some((posting, index) => {
        const expected = batch.postings[index];
        return expected === undefined ||
          stableJson(postingPayload(posting)) !== stableJson(postingPayload(expected));
      })) {
    throw new GeneralLedgerProjectionContractError(batch.id);
  }
  const postings = result.postings.map((posting) => clonePosting(posting));
  return Object.freeze({
    ...result,
    postings: Object.freeze(postings),
  });
}

function clonePosting(posting: GeneralLedgerPosting): GeneralLedgerPosting {
  const amount = MajikMoney.fromMinor(posting.amount.toMinorString(), posting.currencyCode);
  Object.freeze(amount);
  return Object.freeze({
    ...posting,
    id: Object.freeze({ ...posting.id }),
    amount,
    dimensions: Object.freeze(posting.dimensions.map((assignment) => Object.freeze({ ...assignment }))),
    postedBy: Object.freeze({ ...posting.postedBy }),
  });
}

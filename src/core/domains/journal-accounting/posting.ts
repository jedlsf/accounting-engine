import { parseAccountingInstant } from "../common/audit.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { validateAuditMetadata } from "../common/validation.js";
import { JournalPostingPortContractError, JournalValidationError } from "./errors.js";
import { markJournalReversed } from "./lifecycle.js";
import { freezeJournalEntry, transitionJournalSnapshot } from "./snapshot.js";
import { validateJournalEntry, MAX_JOURNAL_LINES } from "./validation.js";
import type { JournalPostingPort } from "./interfaces.js";
import type {
  JournalEntry,
  JournalLifecycleEvent,
  JournalPostingBatchInput,
  JournalPostingCommitResult,
  JournalPostingMetadata,
  JournalPostingItem,
  PreparedJournalPostingBatch,
} from "./types.js";
import type { AccountingValidationIssue } from "../common/types.js";

/** Maximum number of journals accepted in one atomic posting batch. */
export const MAX_JOURNALS_PER_POSTING_BATCH = 100;

/** Maximum total number of lines accepted across one posting batch. */
export const MAX_LINES_PER_POSTING_BATCH = 5_000;

/** Maximum length of a ledger-book-scoped idempotency key. */
export const MAX_POSTING_IDEMPOTENCY_KEY_LENGTH = 128;

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;

/**
 * Creates the canonical request representation used for idempotent posting.
 *
 * The returned value is a stable JSON representation, not a cryptographic hash.
 * An adapter may hash it for indexing, but must compare the canonical payload or
 * an equivalently collision-resistant digest before replaying a prior result.
 *
 * @param input Posting batch command supplied by the caller.
 * @returns Deterministic request fingerprint.
 */
export function createJournalPostingRequestFingerprint(
  input: JournalPostingBatchInput,
): string {
  const canonical = {
    id: input.id,
    occurredAt: input.occurredAt,
    actor: {
      id: input.actor.id,
      kind: input.actor.kind,
      ...(input.actor.displayName === undefined ? {} : { displayName: input.actor.displayName }),
    },
    source: {
      system: input.source.system,
      type: input.source.type,
      identifier: input.source.identifier,
      ...(input.source.version === undefined ? {} : { version: input.source.version }),
    },
    items: input.items.map((item) => journalFingerprintPayload(item)),
  };
  return stableCanonicalJson(canonical);
}

/**
 * Validates an approved batch and prepares immutable posted journal snapshots.
 *
 * The function is deterministic and performs no I/O. It does not claim a journal
 * is durably posted until commitJournalPostingBatch succeeds through a compliant
 * JournalPostingPort.
 *
 * @param input Caller batch ID, idempotency key, actor/source metadata, and approved journals.
 * @returns Prepared, immutable posting batch for an adapter transaction.
 * @throws JournalValidationError If the batch, any journal, or any shared context is invalid.
 */
export function prepareJournalPostingBatch(
  input: JournalPostingBatchInput,
): PreparedJournalPostingBatch {
  const issues: AccountingValidationIssue[] = [];
  const idempotencyKey = typeof input.idempotencyKey === "string"
    ? input.idempotencyKey.trim()
    : "";

  if (!isAccountingIdentifier(input.id)) {
    issues.push({
      code: "invalid-format",
      path: "id",
      message: "Posting batch identifier is malformed.",
    });
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    issues.push({
      code: "invalid-format",
      path: "idempotencyKey",
      message: "Idempotency key must be 1–128 characters and use letters, digits, dot, underscore, colon, slash, or hyphen.",
    });
  }
  if (!isAccountingIdentifier(input.actor.id)) {
    issues.push({
      code: "invalid-format",
      path: "actor.id",
      message: "Posting actor identifier is malformed.",
    });
  }
  if (!["user", "system", "service", "integration"].includes(input.actor.kind)) {
    issues.push({
      code: "unsupported-value",
      path: "actor.kind",
      message: "Posting actor kind is not supported.",
    });
  }
  if (!isAccountingIdentifier(input.source.system) ||
      !isAccountingIdentifier(input.source.type) ||
      !isAccountingIdentifier(input.source.identifier)) {
    issues.push({
      code: "invalid-format",
      path: "source",
      message: "Posting source system, type, and identifier must be valid stable identifiers.",
    });
  }

  const createdAt = parseOccurredAt(input.occurredAt, "occurredAt", issues);
  issues.push(...validateAuditMetadata({
    createdAt,
    createdBy: input.actor,
    source: input.source,
  }).map((issue) => ({ ...issue, path: `batch.${issue.path}` })));

  if (input.items.length === 0) {
    issues.push({
      code: "required",
      path: "items",
      message: "A posting batch must contain at least one journal.",
    });
  }
  if (input.items.length > MAX_JOURNALS_PER_POSTING_BATCH) {
    issues.push({
      code: "resource-limit",
      path: "items",
      message: `A posting batch may contain at most ${MAX_JOURNALS_PER_POSTING_BATCH} journals.`,
    });
  }

  const firstItem = input.items[0];
  const bookId = firstItem?.journal.bookId;
  const accountingPeriodId = firstItem?.journal.accountingPeriodId;
  const seenJournalIds = new Set<string>();
  const seenReversalOriginalIds = new Set<string>();
  let totalLines = 0;

  if (input.items.length <= MAX_JOURNALS_PER_POSTING_BATCH) {
    input.items.forEach((item, index) => {
      const journal = item.journal;
      const prefix = `items[${index}]`;
      if (journal.status !== "approved") {
        issues.push({
          code: "inconsistent",
          path: `${prefix}.journal.status`,
          message: "Only approved journals may be included in a posting batch.",
        });
      }
      if (seenJournalIds.has(journal.id)) {
        issues.push({
          code: "duplicate",
          path: `${prefix}.journal.id`,
          message: "A journal may appear only once in a posting batch.",
        });
      }
      seenJournalIds.add(journal.id);
      if (journal.bookId !== bookId) {
        issues.push({
          code: "inconsistent",
          path: `${prefix}.journal.bookId`,
          message: "Every journal in a posting batch must belong to the same ledger book.",
        });
      }
      if (journal.accountingPeriodId !== accountingPeriodId) {
        issues.push({
          code: "inconsistent",
          path: `${prefix}.journal.accountingPeriodId`,
          message: "Every journal in a posting batch must belong to the same accounting period.",
        });
      }
      if (item.context.ledgerBook.id !== journal.bookId ||
          item.context.accountingPeriod.id !== journal.accountingPeriodId) {
        issues.push({
          code: "inconsistent",
          path: `${prefix}.context`,
          message: "Journal and validation context must identify the same book and accounting period.",
        });
      }
      const journalIssues = validateJournalEntry(
        journal,
        {
          context: item.context,
          chart: item.chart,
          ...(item.dimensionDefinitions === undefined
            ? {}
            : { dimensionDefinitions: item.dimensionDefinitions }),
        },
        { requireMinimumLines: true, requireBalanced: true },
      );
      issues.push(...journalIssues.map((issue) => ({
        ...issue,
        path: `${prefix}.journal.${issue.path}`,
      })));
      if (journal.journalType === "reversal") {
        const original = item.reversesJournal;
        if (original === undefined) {
          issues.push({
            code: "required",
            path: `${prefix}.reversesJournal`,
            message: "A reversal posting item must include the original posted journal for atomic lifecycle update.",
          });
        } else {
          if (original.id !== journal.reversalOfJournalId ||
              original.status !== "posted" ||
              original.bookId !== journal.bookId ||
              original.reversedByJournalId !== undefined) {
            issues.push({
              code: "inconsistent",
              path: `${prefix}.reversesJournal`,
              message: "The referenced original must be posted, unreversed, and match the reversal journal and ledger book.",
            });
          }
          if (seenReversalOriginalIds.has(original.id)) {
            issues.push({
              code: "duplicate",
              path: `${prefix}.reversesJournal`,
              message: "A posting batch may reverse a given original journal only once.",
            });
          }
          seenReversalOriginalIds.add(original.id);
        }
      } else if (item.reversesJournal !== undefined) {
        issues.push({
          code: "inconsistent",
          path: `${prefix}.reversesJournal`,
          message: "Only a reversal journal may include an original journal to update.",
        });
      }
      totalLines += journal.lines.length;
    });
  }

  if (totalLines > MAX_LINES_PER_POSTING_BATCH) {
    issues.push({
      code: "resource-limit",
      path: "items",
      message: `A posting batch may contain at most ${MAX_LINES_PER_POSTING_BATCH} journal lines in total.`,
    });
  }
  if (issues.length > 0) throw new JournalValidationError(issues);
  if (firstItem === undefined) {
    throw new JournalValidationError([{
      code: "required",
      path: "items",
      message: "A posting batch must contain at least one journal.",
    }]);
  }

  const fingerprint = createJournalPostingRequestFingerprint({
    ...input,
    idempotencyKey,
  });

  const journals = input.items.map((item) => {
    const journal = item.journal;
    const posting: JournalPostingMetadata = Object.freeze({
      batchId: input.id,
      idempotencyKey,
      requestFingerprint: fingerprint,
      postedAt: createdAt,
      postedBy: Object.freeze({ ...input.actor }),
    });
    const event: JournalLifecycleEvent = {
      type: "posted",
      fromStatus: "approved",
      toStatus: "posted",
      occurredAt: createdAt,
      actor: input.actor,
      postingBatchId: input.id,
    };
    return transitionJournalSnapshot(journal, event, { posting });
  });

  const reversedOriginals: JournalEntry[] = [];
  input.items.forEach((item, index) => {
    if (item.reversesJournal === undefined) return;
    const postedReversal = journals[index];
    if (postedReversal === undefined) {
      throw new JournalPostingPortContractError(
        "Prepared reversal journal was missing from its posting batch.",
        { batchId: input.id, journalIndex: index },
      );
    }
    reversedOriginals.push(markJournalReversed(
      item.reversesJournal,
      postedReversal,
      {
        actor: input.actor,
        occurredAt: createdAt,
        reason: `Reversal journal ${postedReversal.id} posted in batch ${input.id}.`,
      },
    ));
  });

  return Object.freeze({
    id: input.id,
    bookId: firstItem.journal.bookId,
    accountingPeriodId: firstItem.journal.accountingPeriodId,
    idempotencyKey,
    requestFingerprint: fingerprint,
    occurredAt: createdAt,
    actor: Object.freeze({ ...input.actor }),
    source: Object.freeze({ ...input.source }),
    journals: Object.freeze(journals),
    reversedOriginals: Object.freeze(reversedOriginals),
    periodPostingReferences: Object.freeze(input.items.map((item) => Object.freeze({
      journalId: item.journal.id,
      ...(item.periodAdjustmentAuthorizationId === undefined
        ? {}
        : { adjustmentAuthorizationId: item.periodAdjustmentAuthorizationId }),
      ...(item.periodCloseChecklistId === undefined
        ? {}
        : { closeChecklistId: item.periodCloseChecklistId }),
    }))),
  });
}

/**
 * Commits a prepared batch through the atomic adapter port and validates its response.
 *
 * Idempotency durability is provided by the port's unique key and transaction contract.
 * This function rejects adapter responses that do not match the prepared batch, but it
 * cannot replace the adapter's persistence-level uniqueness or locking.
 *
 * @param batch Fully prepared posting batch.
 * @param port Atomic posting adapter.
 * @returns Persisted result with committed or replayed outcome.
 * @throws JournalIdempotencyConflictError If the adapter reports a key/payload conflict.
 * @throws JournalPostingPortContractError If the adapter result contradicts the request.
 */
export async function commitJournalPostingBatch(
  batch: PreparedJournalPostingBatch,
  port: JournalPostingPort,
): Promise<JournalPostingCommitResult> {
  const result = await port.commitBatch(batch);
  assertPostingResultMatches(batch, result);

  return Object.freeze({
    ...result,
    journals: Object.freeze(result.journals.map((journal) => freezeJournalEntry(journal))),
    reversedOriginals: Object.freeze(result.reversedOriginals.map((journal) => freezeJournalEntry(journal))),
  });
}

function parseOccurredAt(
  value: string,
  path: string,
  issues: AccountingValidationIssue[],
) {
  try {
    return parseAccountingInstant(value);
  } catch {
    issues.push({
      code: "invalid-format",
      path,
      message: "Timestamp must be a valid RFC 3339 value with an explicit timezone.",
    });
    return value as ReturnType<typeof parseAccountingInstant>;
  }
}

function journalFingerprintPayload(item: JournalPostingItem) {
  const journal = item.journal;
  return {
    id: journal.id,
    version: journal.version,
    entityId: journal.entityId,
    bookId: journal.bookId,
    accountingBasisId: journal.accountingBasisId,
    accountingPeriodId: journal.accountingPeriodId,
    chartOfAccountsId: journal.chartOfAccountsId,
    journalType: journal.journalType,
    accountingDate: journal.accountingDate,
    ...(journal.documentDate === undefined ? {} : { documentDate: journal.documentDate }),
    ...(journal.transactionDate === undefined ? {} : { transactionDate: journal.transactionDate }),
    ...(journal.effectiveDate === undefined ? {} : { effectiveDate: journal.effectiveDate }),
    memo: journal.memo,
    ...(journal.reference === undefined ? {} : { reference: journal.reference }),
    ...(journal.reversalOfJournalId === undefined ? {} : { reversalOfJournalId: journal.reversalOfJournalId }),
    audit: journal.audit,
    lifecycleEvents: journal.lifecycleEvents,
    lines: journal.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      side: line.side,
      amount: line.amount.toJSON(),
      ...(line.description === undefined ? {} : { description: line.description }),
      dimensions: line.dimensions ?? [],
      ...(line.reversesLineId === undefined ? {} : { reversesLineId: line.reversesLineId }),
    })),
    context: item.context,
    chart: item.chart,
    dimensionDefinitions: item.dimensionDefinitions ?? [],
    periodAdjustmentAuthorizationId: item.periodAdjustmentAuthorizationId ?? null,
    periodCloseChecklistId: item.periodCloseChecklistId ?? null,
    reversesJournal: item.reversesJournal === undefined
      ? null
      : {
          id: item.reversesJournal.id,
          version: item.reversesJournal.version,
          status: item.reversesJournal.status,
          reversedByJournalId: item.reversesJournal.reversedByJournalId ?? null,
          posting: item.reversesJournal.posting ?? null,
          lifecycleEvents: item.reversesJournal.lifecycleEvents,
          lines: item.reversesJournal.lines.map((line) => ({
            id: line.id,
            accountId: line.accountId,
            side: line.side,
            amount: line.amount.toJSON(),
            dimensions: line.dimensions ?? [],
          })),
        },
  };
}

function assertPostingResultMatches(
  expected: PreparedJournalPostingBatch,
  result: JournalPostingCommitResult,
): void {
  if ((result.outcome !== "committed" && result.outcome !== "replayed") ||
      result.batchId !== expected.id ||
      result.requestFingerprint !== expected.requestFingerprint ||
      result.journals.length !== expected.journals.length ||
      result.reversedOriginals.length !== expected.reversedOriginals.length) {
    throw new JournalPostingPortContractError(
      "Posting adapter returned a batch identifier, fingerprint, or journal count that does not match the prepared batch.",
      { batchId: expected.id },
    );
  }

  result.journals.forEach((journal, index) => {
    const expectedJournal = expected.journals[index];
    const posting = journal.posting;
    if (expectedJournal === undefined ||
        journal.id !== expectedJournal.id ||
        journal.bookId !== expected.bookId ||
        journal.status !== "posted" ||
        journalSnapshotFingerprint(journal) !== journalSnapshotFingerprint(expectedJournal) ||
        posting === undefined ||
        posting.batchId !== expected.id ||
        posting.idempotencyKey !== expected.idempotencyKey ||
        posting.requestFingerprint !== expected.requestFingerprint) {
      throw new JournalPostingPortContractError(
        "Posting adapter returned a journal that does not match the prepared posted snapshot.",
        { batchId: expected.id, journalIndex: index },
      );
    }
  });
  result.reversedOriginals.forEach((journal, index) => {
    const expectedOriginal = expected.reversedOriginals[index];
    if (expectedOriginal === undefined ||
        journal.id !== expectedOriginal.id ||
        journal.status !== "reversed" ||
        journalSnapshotFingerprint(journal) !== journalSnapshotFingerprint(expectedOriginal)) {
      throw new JournalPostingPortContractError(
        "Posting adapter did not atomically persist an expected original-journal reversal update.",
        { batchId: expected.id, reversalIndex: index },
      );
    }
  });
}

/** Produces a stable JSON view of every immutable journal field for adapter read-back checks. */
function journalSnapshotFingerprint(journal: JournalEntry): string {
  return stableCanonicalJson({
    id: journal.id,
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
    status: journal.status,
    version: journal.version,
    audit: journal.audit,
    lifecycleEvents: journal.lifecycleEvents,
    posting: journal.posting ?? null,
  });
}

/** Serializes JSON-compatible accounting payloads with stable object-key ordering. */
function stableCanonicalJson(value: unknown): string {
  const serialized = JSON.stringify(sortObjectKeys(value));
  if (serialized === undefined) {
    throw new TypeError("Accounting request fingerprint could not be serialized as JSON.");
  }
  return serialized;
}

/** Recursively sorts object keys while preserving array order and scalar values. */
function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => sortObjectKeys(item));
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record).sort()) {
      sorted[key] = sortObjectKeys(record[key]);
    }
    return sorted;
  }
  return value;
}

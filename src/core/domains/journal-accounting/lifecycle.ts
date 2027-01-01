import { parseAccountingInstant } from "../common/audit.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isValidAccountingInstant } from "../common/validation.js";
import { JournalTransitionError, JournalValidationError } from "./errors.js";
import { createJournalEntry } from "./factory.js";
import { freezeJournalEntry, transitionJournalSnapshot } from "./snapshot.js";
import { validateJournalEntry } from "./validation.js";
import type {
  CreateReversalJournalInput,
  JournalEntry,
  JournalEntryInput,
  JournalLifecycleCommand,
  JournalLifecycleEvent,
  JournalStatus,
  JournalValidationContext,
} from "./types.js";
import type { AccountingValidationIssue } from "../common/types.js";

/**
 * Moves a valid draft journal into submitted review.
 * Submission requires at least two lines and exactly balanced functional-currency totals.
 */
export function submitJournalEntry(
  journal: JournalEntry,
  command: JournalLifecycleCommand,
  context: JournalValidationContext,
): JournalEntry {
  assertStatus(journal, "draft");
  validateLifecycleCommand(command, "Submission");
  assertEventChronology(journal, command);
  assertJournalValid(journal, context, true);

  return transitionJournalSnapshot(journal, createEvent(journal, "submitted", command));
}

/** Approves a submitted journal after revalidating its context and exact balance. */
export function approveJournalEntry(
  journal: JournalEntry,
  command: JournalLifecycleCommand,
  context: JournalValidationContext,
): JournalEntry {
  assertStatus(journal, "submitted");
  validateLifecycleCommand(command, "Approval");
  assertEventChronology(journal, command);
  assertJournalValid(journal, context, true);

  return transitionJournalSnapshot(journal, createEvent(journal, "approved", command));
}

/** Rejects a submitted journal and retains a required explanation in lifecycle history. */
export function rejectJournalEntry(
  journal: JournalEntry,
  command: JournalLifecycleCommand,
): JournalEntry {
  assertStatus(journal, "submitted");
  validateLifecycleCommand(command, "Rejection", true);
  assertEventChronology(journal, command);

  return transitionJournalSnapshot(journal, createEvent(journal, "rejected", command));
}

/** Reopens a rejected journal as a new draft snapshot while preserving the rejection event. */
export function reopenRejectedJournal(
  journal: JournalEntry,
  command: JournalLifecycleCommand,
): JournalEntry {
  assertStatus(journal, "rejected");
  validateLifecycleCommand(command, "Reopening", true);
  assertEventChronology(journal, command);

  return transitionJournalSnapshot(journal, createEvent(journal, "reopened", command));
}

/**
 * Creates a new reversing draft for a posted journal.
 *
 * Each new line points to its original line and carries the opposite debit/credit
 * side with the same MajikMoney amount. The original journal is not modified.
 *
 * @param original Previously posted journal to reverse.
 * @param input New journal ID, line IDs, accounting date, and audit metadata.
 * @param validationContext Current accounting context and chart for the reversal date.
 */
export function createReversalJournal(
  original: JournalEntry,
  input: CreateReversalJournalInput,
  validationContext: JournalValidationContext,
): JournalEntry {
  if (original.status !== "posted" || original.posting === undefined) {
    throw new JournalTransitionError(
      "Only a posted journal can be reversed.",
      { journalId: original.id, status: original.status },
    );
  }
  if (original.reversedByJournalId !== undefined) {
    throw new JournalTransitionError(
      "This journal already has a posted reversal.",
      { journalId: original.id, reversedByJournalId: original.reversedByJournalId },
    );
  }
  if (validationContext.context.ledgerBook.id !== original.bookId ||
      validationContext.context.entity.id !== original.entityId ||
      validationContext.context.accountingBasis.id !== original.accountingBasisId) {
    throw new JournalValidationError([{
      code: "inconsistent",
      path: "context",
      message: "A reversal must use the original journal's entity, ledger book, and accounting basis.",
    }]);
  }
  if (input.lineIds.length !== original.lines.length) {
    throw new JournalValidationError([{
      code: "inconsistent",
      path: "lineIds",
      message: "A reversal must provide exactly one new line identifier for every original line.",
    }]);
  }
  const uniqueLineIds = new Set(input.lineIds);
  if (uniqueLineIds.size !== input.lineIds.length ||
      input.lineIds.some((id) => !isAccountingIdentifier(id))) {
    throw new JournalValidationError([{
      code: "duplicate",
      path: "lineIds",
      message: "Reversal line identifiers must be valid and unique.",
    }]);
  }

  const lines = original.lines.map((line, index) => ({
    id: input.lineIds[index]!,
    lineNumber: line.lineNumber,
    accountId: line.accountId,
    side: line.side === "debit" ? "credit" as const : "debit" as const,
    amount: line.amount,
    ...(line.description === undefined ? {} : { description: line.description }),
    ...(line.dimensions === undefined ? {} : { dimensions: line.dimensions }),
    reversesLineId: line.id,
  }));

  const reversalInput: JournalEntryInput = {
    id: input.id,
    entityId: original.entityId,
    bookId: original.bookId,
    accountingBasisId: original.accountingBasisId,
    accountingPeriodId: validationContext.context.accountingPeriod.id,
    chartOfAccountsId: validationContext.chart.id,
    journalType: "reversal",
    accountingDate: input.accountingDate,
    ...(input.documentDate === undefined ? {} : { documentDate: input.documentDate }),
    memo: input.memo ?? `Reversal of journal ${original.id}`,
    ...(input.reference === undefined ? {} : { reference: input.reference }),
    lines,
    reversalOfJournalId: original.id,
    sourceTransactionReference: {
      system: "accounting-engine",
      type: "journal-reversal",
      identifier: original.id,
    },
    audit: input.audit,
  };

  return createJournalEntry(reversalInput, validationContext);
}

/**
 * Records that a posted journal has been reversed by a matching posted reversal journal.
 *
 * The original journal lines and posting metadata are preserved. Only an append-only
 * lifecycle event and the reversal reference are added to the returned snapshot.
 */
export function markJournalReversed(
  original: JournalEntry,
  reversal: JournalEntry,
  command: JournalLifecycleCommand,
): JournalEntry {
  if (original.status !== "posted" || original.posting === undefined) {
    throw new JournalTransitionError("Only a posted original journal can be marked reversed.", {
      journalId: original.id,
      status: original.status,
    });
  }
  if (original.reversedByJournalId !== undefined) {
    throw new JournalTransitionError("The original journal already has a posted reversal.", {
      journalId: original.id,
      reversedByJournalId: original.reversedByJournalId,
    });
  }
  if (reversal.status !== "posted" || reversal.posting === undefined ||
      reversal.journalType !== "reversal" ||
      reversal.reversalOfJournalId !== original.id ||
      reversal.bookId !== original.bookId) {
    throw new JournalValidationError([{
      code: "inconsistent",
      path: "reversal",
      message: "A reversal must be a posted reversal journal linked to the original journal in the same ledger book.",
    }]);
  }

  const issues = validateReversalLines(original, reversal);
  if (issues.length > 0) throw new JournalValidationError(issues);
  validateLifecycleCommand(command, "Marking as reversed");
  assertEventChronology(original, command);

  const event: JournalLifecycleEvent = {
    type: "reversed",
    fromStatus: "posted",
    toStatus: "reversed",
    occurredAt: parseAccountingInstant(command.occurredAt),
    actor: command.actor,
    ...(command.reason === undefined ? {} : { reason: command.reason }),
    relatedJournalId: reversal.id,
  };
  return transitionJournalSnapshot(original, event, { reversedByJournalId: reversal.id });
}

function assertStatus(journal: JournalEntry, expected: JournalStatus): void {
  if (journal.status !== expected) {
    throw new JournalTransitionError(
      `Journal must be in ${expected} status before this transition.`,
      { journalId: journal.id, currentStatus: journal.status, expectedStatus: expected },
    );
  }
}

function validateLifecycleCommand(
  command: JournalLifecycleCommand,
  operation: string,
  requireReason = false,
): void {
  const issues: AccountingValidationIssue[] = [];
  if (!isValidAccountingInstant(command.occurredAt)) {
    issues.push({
      code: "invalid-format",
      path: "occurredAt",
      message: `${operation} timestamp must be a valid RFC 3339 value with an explicit timezone.`,
    });
  }
  if (!isAccountingIdentifier(command.actor.id)) {
    issues.push({
      code: "invalid-format",
      path: "actor.id",
      message: "Lifecycle actor identifier is malformed.",
    });
  }
  if (!["user", "system", "service", "integration"].includes(command.actor.kind)) {
    issues.push({
      code: "unsupported-value",
      path: "actor.kind",
      message: "Lifecycle actor kind is not supported.",
    });
  }
  if (requireReason && (command.reason === undefined || command.reason.trim().length === 0)) {
    issues.push({
      code: "required",
      path: "reason",
      message: `${operation} requires a non-empty reason.`,
    });
  }
  if (command.reason !== undefined && command.reason.length > 1_000) {
    issues.push({
      code: "out-of-range",
      path: "reason",
      message: "Lifecycle reason cannot exceed 1,000 characters.",
    });
  }
  if (issues.length > 0) throw new JournalValidationError(issues);
}

function assertEventChronology(
  journal: JournalEntry,
  command: JournalLifecycleCommand,
): void {
  const latest = journal.lifecycleEvents[journal.lifecycleEvents.length - 1];
  if (latest !== undefined &&
      Date.parse(command.occurredAt) < Date.parse(latest.occurredAt)) {
    throw new JournalValidationError([{
      code: "out-of-range",
      path: "occurredAt",
      message: "Lifecycle timestamps must not precede the latest recorded journal event.",
    }]);
  }
}

function assertJournalValid(
  journal: JournalEntry,
  context: JournalValidationContext,
  requireBalanced: boolean,
): void {
  const issues = validateJournalEntry(journal, context, {
    requireMinimumLines: true,
    requireBalanced,
  });
  if (issues.length > 0) throw new JournalValidationError(issues);
}

function createEvent(
  journal: JournalEntry,
  type: Exclude<JournalLifecycleEvent["type"], "created" | "posted" | "reversed">,
  command: JournalLifecycleCommand,
): JournalLifecycleEvent {
  const toStatus: JournalStatus = type === "submitted"
    ? "submitted"
    : type === "approved"
      ? "approved"
      : type === "rejected"
        ? "rejected"
        : "draft";
  return {
    type,
    fromStatus: journal.status,
    toStatus,
    occurredAt: parseAccountingInstant(command.occurredAt),
    actor: command.actor,
    ...(command.reason === undefined ? {} : { reason: command.reason }),
  };
}

function validateReversalLines(
  original: JournalEntry,
  reversal: JournalEntry,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (original.lines.length !== reversal.lines.length) {
    return [{
      code: "inconsistent",
      path: "lines",
      message: "Reversal must contain exactly the same number of lines as the original journal.",
    }];
  }

  const originalById = new Map(original.lines.map((line) => [line.id, line] as const));
  const reversedIds = new Set<string>();
  reversal.lines.forEach((line, index) => {
    const path = `lines[${index}]`;
    if (line.reversesLineId === undefined) {
      issues.push({
        code: "required",
        path: `${path}.reversesLineId`,
        message: "Every reversal line must identify the original line it counteracts.",
      });
      return;
    }
    if (reversedIds.has(line.reversesLineId)) {
      issues.push({
        code: "duplicate",
        path: `${path}.reversesLineId`,
        message: "An original journal line may be reversed only once in a reversal journal.",
      });
      return;
    }
    reversedIds.add(line.reversesLineId);
    const originalLine = originalById.get(line.reversesLineId);
    if (originalLine === undefined) {
      issues.push({
        code: "missing-reference",
        path: `${path}.reversesLineId`,
        message: "Reversal line references an unknown original journal line.",
      });
      return;
    }
    const expectedSide = originalLine.side === "debit" ? "credit" : "debit";
    if (line.accountId !== originalLine.accountId ||
        line.side !== expectedSide ||
        !line.amount.equals(originalLine.amount) ||
        JSON.stringify(line.dimensions ?? []) !== JSON.stringify(originalLine.dimensions ?? [])) {
      issues.push({
        code: "inconsistent",
        path,
        message: "Reversal line must use the same account, exact amount, opposite side, and dimensions as its original line.",
      });
    }
  });

  for (const line of original.lines) {
    if (!reversedIds.has(line.id)) {
      issues.push({
        code: "missing-reference",
        path: "lines",
        message: `Original line ${line.id} is not referenced by the reversal.`,
      });
    }
  }
  return Object.freeze(issues);
}

import { parseAccountingInstant } from "../common/audit.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { JournalValidationError } from "./errors.js";
import { freezeJournalEntry } from "./snapshot.js";
import { validateJournalEntry } from "./validation.js";
import type {
  JournalEntry,
  JournalEntryInput,
  JournalValidationContext,
} from "./types.js";

/**
 * Validates a new journal draft and returns a detached, immutable snapshot.
 *
 * A draft may be incomplete or temporarily unbalanced. Submission, approval,
 * and posting boundaries require at least two lines and exact debit/credit balance.
 *
 * @param input Caller-supplied immutable journal identity, context references, lines, and audit provenance.
 * @param validationContext Resolved accounting context and selected chart version.
 * @returns Version-one draft journal with a creation lifecycle event.
 * @throws JournalValidationError If required references, dates, amounts, accounts, or bounds are invalid.
 */
export function createJournalEntry(
  input: JournalEntryInput,
  validationContext: JournalValidationContext,
): JournalEntry {
  const occurredAt = parseAccountingInstant(input.audit.createdAt);
  const draft: JournalEntry = {
    ...input,
    status: "draft",
    version: 1,
    lifecycleEvents: [{
      type: "created",
      toStatus: "draft",
      occurredAt,
      actor: input.audit.createdBy,
    }],
  };

  const issues: readonly AccountingValidationIssue[] = validateJournalEntry(
    draft,
    validationContext,
    { requireMinimumLines: false, requireBalanced: false },
  );
  if (issues.length > 0) throw new JournalValidationError(issues);
  return freezeJournalEntry(draft);
}

/** Confirms whether a value is a syntactically valid journal identifier. */
export function isJournalEntryId(value: string): boolean {
  return isAccountingIdentifier(value);
}

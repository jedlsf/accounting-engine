import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import {
  isAccountingDateInRange,
  parseAccountingDate,
} from "../common/dates.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  addValidationIssue,
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  validateAuditMetadata,
} from "../common/validation.js";
import {
  validateAccountingContext,
  validateAccountingDimensionDefinition,
} from "../accounting-foundations/validation.js";
import { validateChartOfAccountsDefinition } from "../chart-of-accounts/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type {
  AccountingContext,
  AccountingDimensionDefinition,
} from "../accounting-foundations/types.js";
import type { ChartOfAccountsDefinition } from "../chart-of-accounts/types.js";
import type {
  JournalBalanceSummary,
  JournalEntry,
  JournalEntryType,
  JournalLine,
  JournalLineSide,
  JournalValidationContext,
  JournalValidationOptions,
} from "./types.js";
import { JournalValidationError } from "./errors.js";

/** Maximum journal lines accepted in one draft or posted journal. */
export const MAX_JOURNAL_LINES = 1_000;

/** Maximum dimension assignments accepted on one journal line. */
export const MAX_JOURNAL_LINE_DIMENSIONS = 100;

/** Maximum size of a journal memo. */
export const MAX_JOURNAL_MEMO_LENGTH = 512;

/** Maximum size of a journal reference. */
export const MAX_JOURNAL_REFERENCE_LENGTH = 128;

/** Maximum size of a journal line description. */
export const MAX_JOURNAL_LINE_DESCRIPTION_LENGTH = 512;

const JOURNAL_TYPES: readonly JournalEntryType[] = [
  "general",
  "adjusting",
  "opening",
  "closing",
  "reversal",
  "system",
];

const JOURNAL_SIDES: readonly JournalLineSide[] = ["debit", "credit"];
const JOURNAL_STATUSES = ["draft", "submitted", "approved", "posted", "rejected", "reversed"] as const;

/**
 * Calculates debit and credit totals with MajikMoney's exact currency-aware arithmetic.
 *
 * Every line amount must be a positive MajikMoney amount in the supplied functional
 * currency. Values are summed with MajikMoney.add and compared using exact minor-unit
 * BigInt values; no JavaScript number arithmetic is used for money.
 *
 * @param journal Journal or draft-like object exposing journal lines.
 * @param currencyCode Functional currency selected by the ledger book.
 * @returns Exact debit and credit totals, plus the balance result.
 * @throws JournalValidationError If a line amount is not MajikMoney, is non-positive, or uses another currency.
 */
export function calculateJournalBalance(
  journal: Pick<JournalEntry, "lines">,
  currencyCode: JournalBalanceSummary["currencyCode"],
): JournalBalanceSummary {
  if (journal.lines.length > MAX_JOURNAL_LINES) {
    throw new JournalValidationError([{
      code: "resource-limit",
      path: "lines",
      message: `A journal may contain at most ${MAX_JOURNAL_LINES} lines.`,
    }]);
  }

  let debitTotal = MajikMoney.zero(currencyCode);
  let creditTotal = MajikMoney.zero(currencyCode);

  for (const [index, line] of journal.lines.entries()) {
    if (!(line.amount instanceof MajikMoney)) {
      throw new JournalValidationError([{
        code: "invalid-value",
        path: `lines[${index}].amount`,
        message: "Journal line amount must be a MajikMoney instance.",
      }]);
    }
    const registeredCurrency = CURRENCIES[currencyCode];
    if (line.amount.currency.code !== currencyCode ||
        registeredCurrency === undefined ||
        line.amount.currency.minorUnits !== registeredCurrency.minorUnits) {
      throw new JournalValidationError([{
        code: "inconsistent",
        path: `lines[${index}].amount.currency`,
        message: "Journal line currency must match the ledger book functional currency. Currency conversion is not implicit.",
      }]);
    }
    if (line.amount.toMinorBigInt() <= 0n) {
      throw new JournalValidationError([{
        code: "out-of-range",
        path: `lines[${index}].amount`,
        message: "Journal line amount must be greater than zero.",
      }]);
    }

    if (line.side === "debit") {
      debitTotal = debitTotal.add(line.amount);
    } else if (line.side === "credit") {
      creditTotal = creditTotal.add(line.amount);
    } else {
      throw new JournalValidationError([{
        code: "unsupported-value",
        path: `lines[${index}].side`,
        message: "Journal line side must be debit or credit.",
      }]);
    }
  }

  return Object.freeze({
    currencyCode,
    debitTotal,
    creditTotal,
    balanced: journal.lines.length >= 2 &&
      debitTotal.toMinorBigInt() === creditTotal.toMinorBigInt(),
  });
}

/**
 * Validates a journal against its resolved accounting context and selected chart version.
 *
 * Drafts may be temporarily unbalanced and may have fewer than two lines. Set
 * requireMinimumLines and requireBalanced at workflow boundaries such as submission,
 * approval, and posting. Any non-draft status is checked as a balanced journal by default.
 *
 * @param journal Journal snapshot to validate.
 * @param validationContext Matching accounting context and chart.
 * @param options Optional stricter workflow checks.
 * @returns Frozen, deterministic, path-addressable validation issues.
 */
export function validateJournalEntry(
  journal: JournalEntry,
  validationContext: JournalValidationContext,
  options: JournalValidationOptions = {},
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  const { context, chart } = validationContext;
  const requireBalanced = options.requireBalanced ?? journal.status !== "draft";
  const requireMinimumLines = options.requireMinimumLines ?? journal.status !== "draft";

  if (!isAccountingIdentifier(journal.id)) {
    addValidationIssue(issues, "invalid-format", "id", "Journal identifier is malformed.");
  }
  if (!isAccountingIdentifier(journal.entityId)) {
    addValidationIssue(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  }
  if (!isAccountingIdentifier(journal.bookId)) {
    addValidationIssue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  }
  if (!isAccountingIdentifier(journal.accountingBasisId)) {
    addValidationIssue(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  }
  if (!isAccountingIdentifier(journal.accountingPeriodId)) {
    addValidationIssue(issues, "invalid-format", "accountingPeriodId", "Accounting-period identifier is malformed.");
  }
  if (!isAccountingIdentifier(journal.chartOfAccountsId)) {
    addValidationIssue(issues, "invalid-format", "chartOfAccountsId", "Chart-of-accounts identifier is malformed.");
  }
  if (!JOURNAL_TYPES.includes(journal.journalType)) {
    addValidationIssue(issues, "unsupported-value", "journalType", "Journal type is not supported.");
  }
  if (!JOURNAL_STATUSES.includes(journal.status)) {
    addValidationIssue(issues, "unsupported-value", "status", "Journal status is not supported.");
  }
  if (!isNonEmptyString(journal.memo, MAX_JOURNAL_MEMO_LENGTH)) {
    addValidationIssue(issues, "required", "memo", "Journal memo is required and must not exceed 512 characters.");
  }
  if (journal.reference !== undefined &&
      !isNonEmptyString(journal.reference, MAX_JOURNAL_REFERENCE_LENGTH)) {
    addValidationIssue(issues, "invalid-value", "reference", "Journal reference must be non-empty and at most 128 characters.");
  }
  if (!isPositiveSafeInteger(journal.version)) {
    addValidationIssue(issues, "out-of-range", "version", "Journal version must be a positive safe integer.");
  }
  if (!isValidAccountingDate(journal.accountingDate)) {
    addValidationIssue(issues, "invalid-format", "accountingDate", "Accounting date must be a valid ISO calendar date.");
  }
  validateOptionalDate(journal.documentDate, "documentDate", issues);
  validateOptionalDate(journal.transactionDate, "transactionDate", issues);
  validateOptionalDate(journal.effectiveDate, "effectiveDate", issues);
  issues.push(...validateAuditMetadata(journal.audit));
  if (journal.sourceTransactionReference !== undefined) {
    if (!isNonEmptyString(journal.sourceTransactionReference.system, 128)) {
      addValidationIssue(issues, "required", "sourceTransactionReference.system", "Source system is required and must not exceed 128 characters.");
    }
    if (!isNonEmptyString(journal.sourceTransactionReference.type, 128)) {
      addValidationIssue(issues, "required", "sourceTransactionReference.type", "Source type is required and must not exceed 128 characters.");
    }
    if (!isNonEmptyString(journal.sourceTransactionReference.identifier, 256)) {
      addValidationIssue(issues, "required", "sourceTransactionReference.identifier", "Source identifier is required and must not exceed 256 characters.");
    }
    if (journal.sourceTransactionReference.version !== undefined &&
        !isNonEmptyString(journal.sourceTransactionReference.version, 128)) {
      addValidationIssue(issues, "invalid-value", "sourceTransactionReference.version", "Source version must be non-empty and at most 128 characters.");
    }
  }

  if (journal.journalType === "reversal" && journal.reversalOfJournalId === undefined) {
    addValidationIssue(issues, "required", "reversalOfJournalId", "A reversal journal must reference the original journal.");
  }
  if (journal.journalType !== "reversal" && journal.reversalOfJournalId !== undefined) {
    addValidationIssue(issues, "inconsistent", "reversalOfJournalId", "Only a reversal journal may reference an original journal.");
  }
  if (journal.reversalOfJournalId !== undefined && !isAccountingIdentifier(journal.reversalOfJournalId)) {
    addValidationIssue(issues, "invalid-format", "reversalOfJournalId", "Original journal identifier is malformed.");
  }

  issues.push(...validateAccountingContext(context).map((issue) => ({
    ...issue,
    path: `context.${issue.path}`,
  })));
  issues.push(...validateChartOfAccountsDefinition(chart, context.ledgerBook).map((issue) => ({
    ...issue,
    path: `chart.${issue.path}`,
  })));
  const dimensionDefinitions = validationContext.dimensionDefinitions ?? [];
  const seenDimensionDefinitionIds = new Set<string>();
  dimensionDefinitions.forEach((definition, index) => {
    if (seenDimensionDefinitionIds.has(definition.id)) {
      addValidationIssue(issues, "duplicate", `dimensionDefinitions[${index}].id`, "Dimension definition identifiers must be unique.");
    }
    seenDimensionDefinitionIds.add(definition.id);
    issues.push(...validateAccountingDimensionDefinition(definition).map((issue) => ({
      ...issue,
      path: `dimensionDefinitions[${index}].${issue.path}`,
    })));
  });

  if (journal.entityId !== context.entity.id) {
    addValidationIssue(issues, "inconsistent", "entityId", "Journal entity does not match the resolved accounting context.");
  }
  if (journal.bookId !== context.ledgerBook.id) {
    addValidationIssue(issues, "inconsistent", "bookId", "Journal book does not match the resolved ledger book.");
  }
  if (journal.accountingDate !== context.accountingDate) {
    addValidationIssue(issues, "inconsistent", "accountingDate", "Journal accounting date must match the date resolved in the accounting context.");
  }
  if (journal.accountingBasisId !== context.accountingBasis.id) {
    addValidationIssue(issues, "inconsistent", "accountingBasisId", "Journal accounting basis does not match the resolved context.");
  }
  if (journal.accountingPeriodId !== context.accountingPeriod.id) {
    addValidationIssue(issues, "inconsistent", "accountingPeriodId", "Journal accounting period does not match the resolved context.");
  }
  if (journal.chartOfAccountsId !== chart.id) {
    addValidationIssue(issues, "inconsistent", "chartOfAccountsId", "Journal chart identifier does not match the supplied chart.");
  }
  if (chart.bookId !== journal.bookId) {
    addValidationIssue(issues, "inconsistent", "chartOfAccountsId", "The selected chart belongs to another ledger book.");
  }
  if (isValidAccountingDate(journal.accountingDate) &&
      isValidAccountingDate(context.accountingPeriod.startDateInclusive) &&
      isValidAccountingDate(context.accountingPeriod.endDateExclusive) &&
      !isAccountingDateInRange(
        parseAccountingDate(journal.accountingDate),
        parseAccountingDate(context.accountingPeriod.startDateInclusive),
        parseAccountingDate(context.accountingPeriod.endDateExclusive),
      )) {
    addValidationIssue(issues, "out-of-range", "accountingDate", "Journal accounting date must fall within the selected accounting period.");
  }
  if (isValidAccountingDate(journal.accountingDate) &&
      isValidAccountingDate(chart.effectiveFrom) &&
      journal.accountingDate < chart.effectiveFrom) {
    addValidationIssue(issues, "out-of-range", "accountingDate", "Selected chart version is not yet effective for this journal.");
  }
  if (journal.accountingDate !== undefined &&
      chart.effectiveToExclusive !== undefined &&
      isValidAccountingDate(journal.accountingDate) &&
      isValidAccountingDate(chart.effectiveToExclusive) &&
      journal.accountingDate >= chart.effectiveToExclusive) {
    addValidationIssue(issues, "out-of-range", "accountingDate", "Selected chart version is no longer effective for this journal.");
  }

  if (journal.lines.length > MAX_JOURNAL_LINES) {
    addValidationIssue(issues, "resource-limit", "lines", `A journal may contain at most ${MAX_JOURNAL_LINES} lines.`);
    return Object.freeze(issues);
  }
  if (requireMinimumLines && journal.lines.length < 2) {
    addValidationIssue(issues, "out-of-range", "lines", "A journal must contain at least two lines before submission or posting.");
  }

  const accountById = new Map(chart.accounts.map((account) => [account.id, account] as const));
  const lineIds = new Set<string>();
  const lineNumbers = new Set<number>();
  let moneyLinesValid = true;

  journal.lines.forEach((line, index) => {
    const path = `lines[${index}]`;
    if (!isAccountingIdentifier(line.id)) {
      addValidationIssue(issues, "invalid-format", `${path}.id`, "Journal line identifier is malformed.");
    }
    if (lineIds.has(line.id)) {
      addValidationIssue(issues, "duplicate", `${path}.id`, "Journal line identifiers must be unique within a journal.");
    }
    lineIds.add(line.id);
    if (!isPositiveSafeInteger(line.lineNumber)) {
      addValidationIssue(issues, "out-of-range", `${path}.lineNumber`, "Line number must be a positive safe integer.");
    }
    if (lineNumbers.has(line.lineNumber)) {
      addValidationIssue(issues, "duplicate", `${path}.lineNumber`, "Journal line numbers must be unique.");
    }
    lineNumbers.add(line.lineNumber);
    if (!isAccountingIdentifier(line.accountId)) {
      addValidationIssue(issues, "invalid-format", `${path}.accountId`, "Account identifier is malformed.");
    }
    if (!JOURNAL_SIDES.includes(line.side)) {
      moneyLinesValid = false;
      addValidationIssue(issues, "unsupported-value", `${path}.side`, "Journal line side must be debit or credit.");
    }
    if (line.description !== undefined &&
        !isNonEmptyString(line.description, MAX_JOURNAL_LINE_DESCRIPTION_LENGTH)) {
      addValidationIssue(issues, "invalid-value", `${path}.description`, "Line description must be non-empty and at most 512 characters.");
    }

    const account = accountById.get(line.accountId);
    if (account === undefined) {
      addValidationIssue(issues, "missing-reference", `${path}.accountId`, "Account does not exist in the selected chart version.");
    } else if (account.postingBehavior !== "postable") {
      addValidationIssue(issues, "inconsistent", `${path}.accountId`, "Journal lines may target only postable accounts; header accounts are not posting targets.");
    }

    if (!(line.amount instanceof MajikMoney)) {
      moneyLinesValid = false;
      addValidationIssue(issues, "invalid-value", `${path}.amount`, "Journal line amount must be a MajikMoney instance.");
    } else {
      const functionalCurrency = CURRENCIES[context.ledgerBook.functionalCurrencyCode];
      if (line.amount.currency.code !== context.ledgerBook.functionalCurrencyCode ||
          functionalCurrency === undefined ||
          line.amount.currency.minorUnits !== functionalCurrency.minorUnits) {
        moneyLinesValid = false;
        addValidationIssue(issues, "inconsistent", `${path}.amount.currency`, "Journal line currency must match the ledger book functional currency. Foreign-currency posting and conversion are not part of this phase.");
      }
      if (line.amount.toMinorBigInt() <= 0n) {
        moneyLinesValid = false;
        addValidationIssue(issues, "out-of-range", `${path}.amount`, "Journal line amount must be greater than zero.");
      }
    }

    validateLineDimensions(
      line,
      index,
      dimensionDefinitions,
      issues,
    );
    if (line.reversesLineId !== undefined && !isAccountingIdentifier(line.reversesLineId)) {
      addValidationIssue(issues, "invalid-format", `${path}.reversesLineId`, "Original journal line identifier is malformed.");
    }
    if (line.reversesLineId !== undefined && journal.reversalOfJournalId === undefined) {
      addValidationIssue(issues, "inconsistent", `${path}.reversesLineId`, "A line may reference a reversed line only inside a reversal journal.");
    }
  });

  if (requireBalanced && moneyLinesValid && journal.lines.length <= MAX_JOURNAL_LINES) {
    const summary = calculateJournalBalance(journal, context.ledgerBook.functionalCurrencyCode);
    if (!summary.balanced) {
      addValidationIssue(issues, "inconsistent", "lines", "Total debits must equal total credits exactly in the ledger book functional currency.");
    }
  }
  return Object.freeze(issues);
}

function validateOptionalDate(
  value: string | undefined,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (value !== undefined && !isValidAccountingDate(value)) {
    addValidationIssue(issues, "invalid-format", path, "Date must be a valid ISO calendar date.");
  }
}

function validateLineDimensions(
  line: JournalLine,
  lineIndex: number,
  definitions: readonly AccountingDimensionDefinition[],
  issues: AccountingValidationIssue[],
): void {
  const assignments = line.dimensions ?? [];
  if (assignments.length > MAX_JOURNAL_LINE_DIMENSIONS) {
    addValidationIssue(issues, "resource-limit", `lines[${lineIndex}].dimensions`, `A line may contain at most ${MAX_JOURNAL_LINE_DIMENSIONS} dimension assignments.`);
    return;
  }

  const definitionById = new Map(definitions.map((definition) => [definition.id, definition] as const));
  const seen = new Set<string>();
  assignments.forEach((assignment, assignmentIndex) => {
    const path = `lines[${lineIndex}].dimensions[${assignmentIndex}]`;
    if (!isAccountingIdentifier(assignment.dimensionId)) {
      addValidationIssue(issues, "invalid-format", `${path}.dimensionId`, "Dimension identifier is malformed.");
    }
    if (!isNonEmptyString(assignment.valueCode, 64)) {
      addValidationIssue(issues, "required", `${path}.valueCode`, "Dimension value code is required and must not exceed 64 characters.");
    }
    if (seen.has(assignment.dimensionId)) {
      addValidationIssue(issues, "duplicate", `${path}.dimensionId`, "A line may assign a dimension only once.");
    }
    seen.add(assignment.dimensionId);
    if (definitions.length > 0) {
      const definition = definitionById.get(assignment.dimensionId);
      if (definition === undefined) {
        addValidationIssue(issues, "missing-reference", `${path}.dimensionId`, "Dimension definition was not supplied.");
      } else if (definition.allowedValues !== undefined &&
          !definition.allowedValues.some((allowed) => allowed.code === assignment.valueCode)) {
        addValidationIssue(issues, "unsupported-value", `${path}.valueCode`, "Dimension value is not allowed by its definition.");
      }
    }
  });

  definitions.forEach((definition) => {
    if (definition.isRequired === true && !seen.has(definition.id)) {
      addValidationIssue(
        issues,
        "required",
        `lines[${lineIndex}].dimensions`,
        `Required dimension ${definition.code} has no assignment on this journal line.`,
      );
    }
  });
}

/** Prefixes validation issue paths while preserving their stable codes and messages. */
export function prefixJournalIssues(
  issues: readonly AccountingValidationIssue[],
  prefix: string,
): readonly AccountingValidationIssue[] {
  return Object.freeze(issues.map((issue) => Object.freeze({
    ...issue,
    path: issue.path.length > 0 ? `${prefix}.${issue.path}` : prefix,
  })));
}

/** Convenience predicate for callers that need to display draft balance status. */
export function isJournalBalanced(
  journal: Pick<JournalEntry, "lines">,
  context: Pick<AccountingContext, "ledgerBook">,
): boolean {
  try {
    return calculateJournalBalance(journal, context.ledgerBook.functionalCurrencyCode).balanced;
  } catch {
    return false;
  }
}

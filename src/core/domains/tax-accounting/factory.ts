import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { TaxAccountingValidationError } from "./errors.js";
import type { RecordedTaxAssessmentResult, TaxAssessmentEvent, TaxAssessmentResult } from "./types.js";

const MAX_TAX_JOURNAL_LINKS = 50;

function addIssue(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  const copy = MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code);
  Object.freeze(copy);
  return copy;
}

function validateProvenanceRecord(input: SubledgerProvenance, path: string, issues: AccountingValidationIssue[]): void {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    addIssue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(input, path, issues);
  } catch {
    addIssue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function cloneJournalLink(link: SubledgerJournalLink): SubledgerJournalLink {
  return Object.freeze({
    ...link,
    amount: cloneMoney(link.amount),
    journal: cloneAndFreeze(link.journal),
    provenance: cloneAndFreeze(link.provenance),
    postedBy: cloneAndFreeze(link.postedBy),
  });
}

/**
 * Validates external tax-assessment facts and their already-posted journal evidence.
 * This validator does not calculate tax, choose classification or determine legal applicability.
 *
 * @param assessment Externally determined tax-assessment facts.
 * @param event Source event and posted journal links.
 * @param recordedAt Accounting date on which the result is recorded.
 * @returns Immutable, deterministic validation findings.
 */
export function validateTaxAssessmentResult(assessment: TaxAssessmentResult, event: TaxAssessmentEvent, recordedAt: string): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (assessment === null || typeof assessment !== "object" || Array.isArray(assessment)) {
    return Object.freeze([{ code: "required", path: "assessment", message: "Tax assessment must be an object." }]);
  }
  if (event === null || typeof event !== "object" || Array.isArray(event)) {
    return Object.freeze([{ code: "required", path: "event", message: "Tax assessment event must be an object." }]);
  }

  if (!isNonEmptyString(assessment.id, 256)) addIssue(issues, "required", "id", "Assessment identifier is required and bounded.");
  if (!isNonEmptyString(assessment.jurisdictionCode, 32)) addIssue(issues, "required", "jurisdictionCode", "Jurisdiction code is required and bounded.");
  if (!["current-income", "deferred-income", "withholding", "other"].includes(assessment.taxType)) addIssue(issues, "unsupported-value", "taxType", "Tax assessment category is unsupported.");
  if (!isValidAccountingDate(assessment.periodStartDateInclusive)) addIssue(issues, "invalid-format", "periodStartDateInclusive", "Assessment period start must be valid.");
  if (!isValidAccountingDate(assessment.periodEndDateExclusive)) addIssue(issues, "invalid-format", "periodEndDateExclusive", "Assessment period end must be valid.");
  if (isValidAccountingDate(assessment.periodStartDateInclusive) && isValidAccountingDate(assessment.periodEndDateExclusive) && assessment.periodStartDateInclusive >= assessment.periodEndDateExclusive) {
    addIssue(issues, "inconsistent", "periodEndDateExclusive", "Assessment period end must follow its start.");
  }
  if (!isValidAccountingDate(assessment.accountingDate)) addIssue(issues, "invalid-format", "accountingDate", "Accounting date must be valid.");
  else if (isValidAccountingDate(assessment.periodStartDateInclusive) && isValidAccountingDate(assessment.periodEndDateExclusive) &&
    (assessment.accountingDate < assessment.periodStartDateInclusive || assessment.accountingDate >= assessment.periodEndDateExclusive)) {
    addIssue(issues, "inconsistent", "accountingDate", "Accounting date must fall inside the assessment period.");
  }
  if (!isValidAccountingDate(recordedAt)) addIssue(issues, "invalid-format", "recordedAt", "Recording date must be valid.");
  else if (isValidAccountingDate(assessment.accountingDate) && recordedAt < assessment.accountingDate) addIssue(issues, "inconsistent", "recordedAt", "A tax result cannot be recorded before its accounting date.");
  if (!isNonEmptyString(assessment.entityId, 256)) addIssue(issues, "required", "entityId", "Entity identifier is required.");
  if (!isNonEmptyString(assessment.bookId, 256)) addIssue(issues, "required", "bookId", "Ledger-book identifier is required.");
  if (!isNonEmptyString(assessment.accountingBasisId, 256)) addIssue(issues, "required", "accountingBasisId", "Accounting-basis identifier is required.");
  if (!isNonEmptyString(assessment.resultFingerprint, 256)) addIssue(issues, "required", "resultFingerprint", "External result fingerprint is required.");
  if (!(assessment.taxExpense instanceof MajikMoney)) addIssue(issues, "invalid-value", "taxExpense", "Tax expense must be a MajikMoney instance.");
  else if (assessment.taxExpense.toMinorBigInt() <= 0n) addIssue(issues, "out-of-range", "taxExpense", "Tax expense must be positive.");
  validateProvenanceRecord(assessment.sourceReference, "sourceReference", issues);

  if (!isNonEmptyString(event.eventId, 256)) addIssue(issues, "required", "eventId", "Tax assessment event identifier is required and bounded.");
  if (!Array.isArray(event.journalLinks) || event.journalLinks.length === 0 || event.journalLinks.length > MAX_TAX_JOURNAL_LINKS) {
    addIssue(issues, "out-of-range", "journalLinks", "Between one and 50 posted journal links are required.");
    return Object.freeze(issues);
  }

  let debits = 0n;
  let credits = 0n;
  const journalLineIdentities = new Set<string>();
  for (const [index, link] of event.journalLinks.entries()) {
    const path = `journalLinks[${index}]`;
    if (link === null || typeof link !== "object" || Array.isArray(link)) {
      addIssue(issues, "invalid-value", path, "Journal link must be an object.");
      continue;
    }
    if (link.domain !== "tax-accounting") addIssue(issues, "inconsistent", `${path}.domain`, "Journal-link domain must be tax-accounting.");
    if (link.entityId !== assessment.entityId) addIssue(issues, "inconsistent", `${path}.entityId`, "Journal-link entity must match the assessment.");
    if (link.bookId !== assessment.bookId) addIssue(issues, "inconsistent", `${path}.bookId`, "Journal-link book must match the assessment.");
    if (link.accountingBasisId !== assessment.accountingBasisId) addIssue(issues, "inconsistent", `${path}.accountingBasisId`, "Journal-link basis must match the assessment.");
    if (!isNonEmptyString(link.accountId, 256)) addIssue(issues, "required", `${path}.accountId`, "Posted account identifier is required.");
    if (link.side !== "debit" && link.side !== "credit") addIssue(issues, "unsupported-value", `${path}.side`, "Journal-link side must be debit or credit.");
    if (!isValidAccountingDate(link.accountingDate) || link.accountingDate !== assessment.accountingDate) addIssue(issues, "inconsistent", `${path}.accountingDate`, "Journal-link date must match the assessment accounting date.");
    if (!(link.amount instanceof MajikMoney)) addIssue(issues, "invalid-value", `${path}.amount`, "Journal-link amount must be a MajikMoney instance.");
    else {
      if (link.amount.toMinorBigInt() <= 0n) addIssue(issues, "out-of-range", `${path}.amount`, "Posted journal-link amount must be positive.");
      if (assessment.taxExpense instanceof MajikMoney && link.amount.currency.code !== assessment.taxExpense.currency.code) addIssue(issues, "inconsistent", `${path}.amount`, "Journal-link currency must match the assessed expense.");
      if (link.currencyCode !== link.amount.currency.code) addIssue(issues, "inconsistent", `${path}.currencyCode`, "Journal-link currency code must match its monetary amount.");
      if (link.side === "debit") debits += link.amount.toMinorBigInt();
      if (link.side === "credit") credits += link.amount.toMinorBigInt();
    }
    if (link.provenance === null || typeof link.provenance !== "object" || link.provenance.eventId !== event.eventId) {
      addIssue(issues, "inconsistent", `${path}.provenance`, "Journal-link provenance must identify the supplied source event.");
    }
    validateProvenanceRecord(link.provenance, `${path}.provenance`, issues);
    if (link.journal === null || typeof link.journal !== "object" ||
      !isNonEmptyString(link.journal.journalId, 256) || !isNonEmptyString(link.journal.journalLineId, 256) || !isNonEmptyString(link.journal.postingBatchId, 256)) {
      addIssue(issues, "invalid-value", `${path}.journal`, "Posted journal, line and posting-batch identifiers are required.");
    } else {
      const journalLineIdentity = `${link.journal.journalId}:${link.journal.journalLineId}`;
      if (journalLineIdentities.has(journalLineIdentity)) addIssue(issues, "duplicate", `${path}.journal.journalLineId`, "A posted journal line cannot support the same assessment more than once.");
      else journalLineIdentities.add(journalLineIdentity);
    }
    if (!isValidAccountingInstant(link.postedAt)) addIssue(issues, "invalid-format", `${path}.postedAt`, "Posted timestamp must be a valid RFC 3339 instant.");
    if (link.postedBy === null || typeof link.postedBy !== "object" || !isNonEmptyString(link.postedBy.id, 128) ||
      !["user", "system", "service", "integration"].includes(link.postedBy.kind)) {
      addIssue(issues, "invalid-value", `${path}.postedBy`, "Posting actor evidence is required.");
    }
    if (!isNonEmptyString(link.journalRequestFingerprint, 256)) addIssue(issues, "required", `${path}.journalRequestFingerprint`, "Posted journal request fingerprint is required.");
  }
  if (assessment.taxExpense instanceof MajikMoney && (debits !== assessment.taxExpense.toMinorBigInt() || credits !== debits)) {
    addIssue(issues, "inconsistent", "journalLinks", "Posted journal links must balance and debit the assessed tax expense exactly.");
  }
  return Object.freeze(issues);
}

/**
 * Records an externally calculated tax assessment against matching balanced, already-posted journal links.
 * The function preserves evidence only; it does not calculate tax or create journals.
 *
 * @param assessment Externally determined tax-assessment facts.
 * @param event Source event and posted journal links.
 * @param recordedAt Accounting date on which the result is recorded.
 * @returns Detached immutable assessment and journal evidence.
 * @throws {TaxAccountingValidationError} When assessment or posted evidence is invalid.
 */
export function recordTaxAssessmentResult(assessment: TaxAssessmentResult, event: TaxAssessmentEvent, recordedAt: string): RecordedTaxAssessmentResult {
  const issues = validateTaxAssessmentResult(assessment, event, recordedAt);
  if (issues.length > 0) throw new TaxAccountingValidationError(issues);
  return Object.freeze({
    assessment: Object.freeze({ ...assessment, taxExpense: cloneMoney(assessment.taxExpense), sourceReference: cloneAndFreeze(assessment.sourceReference) }),
    journalLinks: Object.freeze(event.journalLinks.map(cloneJournalLink)),
    recordedAt,
  });
}

import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { ProjectAccountingView, ProjectAccountingViewInput, ProjectSourceLine } from "./types.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import { validateProvenance } from "../subledger-accounting/factory.js";

/** Maximum General Ledger lines accepted by one project view. */
export const MAX_PROJECT_ACCOUNTING_POSTINGS = 1_000_000;

/**
 * Calculates a provenance-preserving project view from actual General Ledger facts.
 *
 * Project inclusion requires an exact project dimension assignment and matching
 * book/entity/basis. Account category and positive side are explicit caller mappings.
 * The result does not calculate budgets, forecasts, percent complete, contract estimates,
 * allocation drivers, or construction revenue recognition.
 *
 * @param input Project mapping, reporting window, account classifications, and ledger history.
 * @returns Immutable project financial summary retaining every included source line.
 * @throws SubledgerValidationError For invalid project mappings, scope, or source history.
 */
export function calculateProjectAccountingView(input: ProjectAccountingViewInput): ProjectAccountingView {
  const issues: AccountingValidationIssue[] = [];
  const project = input.project;
  if (!isNonEmptyString(project.id, 256) || !isNonEmptyString(project.code, 128) ||
      !isNonEmptyString(project.name, 256) || !isNonEmptyString(project.dimensionValueCode, 128) ||
      !isPositiveSafeInteger(project.version)) {
    issues.push(issue("project", "Project identity, dimension value, and positive mapping version are required."));
  }
  if (!isValidAccountingDate(input.periodStartDateInclusive) ||
      !isValidAccountingDate(input.periodEndDateExclusive) ||
      !isValidAccountingDate(input.asOfDate) ||
      input.periodStartDateInclusive >= input.periodEndDateExclusive ||
      input.asOfDate < input.periodStartDateInclusive ||
      input.asOfDate >= input.periodEndDateExclusive) {
    issues.push(issue("period", "Project view requires valid half-open period boundaries and an in-period as-of date."));
  }
  if (input.postings.length > MAX_PROJECT_ACCOUNTING_POSTINGS) issues.push(issue("postings", "Project view exceeds the supported General Ledger history limit."));
  validateProvenance(project.provenance, "project.provenance", issues);
  const classifications = new Map<string, ProjectAccountingViewInput["classifications"][number]>();
  for (const [index, classification] of input.classifications.entries()) {
    validateProvenance(classification.provenance, `classifications[${index}].provenance`, issues);
    if (classifications.has(classification.accountId)) issues.push(issue(`classifications[${index}].accountId`, "Project account classification must be unique."));
    classifications.set(classification.accountId, classification);
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);

  let revenue = 0n;
  let directCost = 0n;
  let indirectCost = 0n;
  let workInProgress = 0n;
  const currencyCode = input.currencyCode;
  const sources: ProjectSourceLine[] = [];
  const seen = new Set<string>();
  for (const [index, posting] of input.postings.entries()) {
    if (posting.bookId !== project.bookId || posting.entityId !== project.entityId ||
        posting.accountingBasisId !== project.accountingBasisId ||
        posting.accountingDate < input.periodStartDateInclusive ||
        posting.accountingDate > input.asOfDate ||
        posting.accountingDate >= input.periodEndDateExclusive) continue;
    const identity = `${posting.journalId}\u0000${posting.journalLineId}`;
    if (seen.has(identity)) {
      issues.push(issue(`postings[${index}]`, "Project view source history contains a duplicate journal-line identity."));
      continue;
    }
    seen.add(identity);
    const dimension = posting.dimensions.find((assignment) =>
      assignment.dimensionId === project.dimensionId && assignment.valueCode === project.dimensionValueCode);
    if (dimension === undefined) continue;
    const classification = classifications.get(posting.accountId);
    if (classification === undefined) continue;
    if (posting.currencyCode !== currencyCode || posting.amount.currency.code !== posting.currencyCode ||
        posting.amount.toMinorBigInt() <= 0n) {
      issues.push(issue(`postings[${index}].amount`, "Project view postings must use one functional currency and positive MajikMoney amounts."));
      continue;
    }
    const raw = posting.amount.toMinorBigInt();
    const signed = posting.side === classification.positiveSide ? raw : -raw;
    switch (classification.category) {
      case "revenue": revenue += signed; break;
      case "direct-cost": directCost += signed; break;
      case "indirect-cost": indirectCost += signed; break;
      case "work-in-progress": workInProgress += signed; break;
    }
    sources.push(Object.freeze({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      postingBatchId: posting.sourceJournalBatchId,
      accountingDate: posting.accountingDate,
      accountId: posting.accountId,
      category: classification.category,
      side: posting.side,
      signedAmountMinorUnits: signed.toString(),
      sourceFingerprint: posting.sourceJournalRequestFingerprint,
    }));
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  sources.sort((left, right) => left.accountingDate.localeCompare(right.accountingDate) ||
    left.journalId.localeCompare(right.journalId) || left.journalLineId.localeCompare(right.journalLineId));
  return Object.freeze({
    project,
    periodStartDateInclusive: input.periodStartDateInclusive,
    periodEndDateExclusive: input.periodEndDateExclusive,
    asOfDate: input.asOfDate,
    currencyCode,
    revenueMinorUnits: revenue.toString(),
    directCostMinorUnits: directCost.toString(),
    indirectCostMinorUnits: indirectCost.toString(),
    workInProgressMinorUnits: workInProgress.toString(),
    contributionMinorUnits: (revenue - directCost - indirectCost).toString(),
    sources: Object.freeze(sources),
  });
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

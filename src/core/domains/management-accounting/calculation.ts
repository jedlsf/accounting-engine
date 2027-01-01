import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { ManagementAccountingRow, ManagementAccountingView, ManagementAccountingViewInput, ManagementSourceLine } from "./types.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import { validateProvenance } from "../subledger-accounting/factory.js";

/** Maximum center definitions accepted in one management view. */
export const MAX_MANAGEMENT_CENTERS = 5_000;
/** Maximum General Ledger postings accepted in one management view. */
export const MAX_MANAGEMENT_POSTINGS = 1_000_000;

/**
 * Projects posted General Ledger activity into caller-defined management centers.
 *
 * Account classification, dimension assignment, period boundaries, and positive-side
 * conventions are explicit inputs. Every row retains the source journal lines and
 * source request fingerprints. This is a historical accounting view, not a budget,
 * forecast, operational KPI, or enterprise cost-allocation model.
 *
 * @param input Selected context, centers, account classifications, and ledger history.
 * @returns Immutable management rows with source lineage.
 * @throws SubledgerValidationError When scope, classifications, source lines, or bounds are invalid.
 */
export function calculateManagementAccountingView(input: ManagementAccountingViewInput): ManagementAccountingView {
  const issues: AccountingValidationIssue[] = [];
  validateWindow(input.periodStartDateInclusive, input.periodEndDateExclusive, input.asOfDate, "period", issues);
  if (input.centers.length > MAX_MANAGEMENT_CENTERS) issues.push(issue("centers", "Management view exceeds the supported center limit."));
  if (input.postings.length > MAX_MANAGEMENT_POSTINGS) issues.push(issue("postings", "Management view exceeds the supported posting limit."));
  const centers = new Map<string, ManagementAccountingViewInput["centers"][number]>();
  for (const [index, center] of input.centers.entries()) {
    if (!isNonEmptyString(center.id, 256) || !isNonEmptyString(center.code, 128) ||
        !isNonEmptyString(center.name, 256) || !isNonEmptyString(center.dimensionValueCode, 128) ||
        center.dimensionId !== input.dimensionId || !isPositiveSafeInteger(center.version)) {
      issues.push(issue(`centers[${index}]`, "Center identity, dimension assignment, and positive version must be valid."));
    }
    validateProvenance(center.provenance, `centers[${index}].provenance`, issues);
    if (centers.has(center.dimensionValueCode)) issues.push(issue(`centers[${index}].dimensionValueCode`, "A dimension value may identify only one center per view."));
    centers.set(center.dimensionValueCode, center);
  }
  const classifications = new Map<string, ManagementAccountingViewInput["classifications"][number]>();
  for (const [index, classification] of input.classifications.entries()) {
    validateProvenance(classification.provenance, `classifications[${index}].provenance`, issues);
    if (classifications.has(classification.accountId)) issues.push(issue(`classifications[${index}].accountId`, "Account management classification must be unique."));
    classifications.set(classification.accountId, classification);
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);

  const rows = new Map<string, { center: ManagementAccountingViewInput["centers"][number]; accountId: string; category: ManagementAccountingViewInput["classifications"][number]["category"]; currencyCode: GeneralLedgerPosting["currencyCode"]; amount: bigint; sources: ManagementSourceLine[] }>();
  const seen = new Set<string>();
  for (const [index, posting] of input.postings.entries()) {
    if (posting.bookId !== input.bookId || posting.entityId !== input.entityId ||
        posting.accountingBasisId !== input.accountingBasisId) continue;
    if (posting.accountingDate < input.periodStartDateInclusive || posting.accountingDate > input.asOfDate ||
        posting.accountingDate >= input.periodEndDateExclusive) continue;
    const identity = `${posting.journalId}\u0000${posting.journalLineId}`;
    if (seen.has(identity)) {
      issues.push(issue(`postings[${index}]`, "Duplicate journal-line identity in management view source history."));
      continue;
    }
    seen.add(identity);
    const assignment = posting.dimensions.find((value) => value.dimensionId === input.dimensionId);
    if (assignment === undefined) continue;
    const center = centers.get(assignment.valueCode);
    const classification = classifications.get(posting.accountId);
    if (center === undefined || classification === undefined) continue;
    if (posting.amount.currency.code !== posting.currencyCode || posting.amount.toMinorBigInt() <= 0n) {
      issues.push(issue(`postings[${index}].amount`, "Management source line must contain positive MajikMoney in its declared currency."));
      continue;
    }
    const raw = posting.amount.toMinorBigInt();
    const signed = posting.side === classification.positiveSide ? raw : -raw;
    const key = [center.id, posting.accountId, classification.category, posting.currencyCode].join("\u0000");
    let row = rows.get(key);
    if (row === undefined) {
      row = { center, accountId: posting.accountId, category: classification.category, currencyCode: posting.currencyCode, amount: 0n, sources: [] };
      rows.set(key, row);
    }
    row.amount += signed;
    row.sources.push(Object.freeze({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      postingBatchId: posting.sourceJournalBatchId,
      accountingDate: posting.accountingDate,
      accountId: posting.accountId,
      side: posting.side,
      signedAmountMinorUnits: signed.toString(),
      sourceFingerprint: posting.sourceJournalRequestFingerprint,
    }));
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const output: ManagementAccountingRow[] = [...rows.values()]
    .sort((left, right) => left.center.code.localeCompare(right.center.code) ||
      left.category.localeCompare(right.category) || left.accountId.localeCompare(right.accountId))
    .map((row) => Object.freeze({
      center: row.center,
      accountId: row.accountId as ManagementAccountingRow["accountId"],
      category: row.category,
      currencyCode: row.currencyCode,
      signedAmountMinorUnits: row.amount.toString(),
      sources: Object.freeze(row.sources.sort((a, b) => a.accountingDate.localeCompare(b.accountingDate) ||
        a.journalId.localeCompare(b.journalId) || a.journalLineId.localeCompare(b.journalLineId))),
    }));
  const sourceCount = output.reduce((total, row) => total + row.sources.length, 0);
  return Object.freeze({
    bookId: input.bookId,
    periodStartDateInclusive: input.periodStartDateInclusive,
    periodEndDateExclusive: input.periodEndDateExclusive,
    asOfDate: input.asOfDate,
    rows: Object.freeze(output),
    includedPostingCount: sourceCount,
  });
}

function validateWindow(start: string, end: string, asOf: string, path: string, issues: AccountingValidationIssue[]): void {
  if (!isValidAccountingDate(start) || !isValidAccountingDate(end) || !isValidAccountingDate(asOf) ||
      start >= end || asOf < start || asOf >= end) {
    issues.push(issue(path, "Management period requires valid half-open boundaries and an as-of date inside the period."));
  }
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

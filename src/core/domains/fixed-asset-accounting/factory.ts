import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import type { FixedAssetInput, FixedAssetRecord, DepreciationSchedule, DepreciationScheduleInput, DepreciationScheduleLine, DepreciationRecognitionInput } from "./types.js";

/** Maximum number of depreciation schedule lines for one asset. */
export const MAX_DEPRECIATION_SCHEDULE_LINES = 2_000;

/** Creates a validated fixed-asset register snapshot without taking ownership of physical custody. */
export function createFixedAsset(input: FixedAssetInput): FixedAssetRecord {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.assetReference, 256) || !isNonEmptyString(input.description, 2_000)) issues.push(issue("id", "Asset identifier, source reference, and description are required."));
  if (!isValidAccountingDate(input.acquisitionDate)) issues.push(issue("acquisitionDate", "Acquisition date must be valid."));
  if (!isPositiveSafeInteger(input.usefulLifeMonths)) issues.push(issue("usefulLifeMonths", "Useful life must be a positive whole number of months."));
  if (!isNonEmptyString(input.depreciationMethodCode, 128) || !isNonEmptyString(input.depreciationPolicy.id, 128) || !isPositiveSafeInteger(input.depreciationPolicy.version)) issues.push(issue("depreciationPolicy", "Depreciation method and versioned policy reference are required."));
  validateProvenance(input.provenance, "provenance", issues);
  validateMoney(input.grossCost, undefined, "grossCost", issues);
  validateMoney(input.openingAccumulatedDepreciation, input.grossCost.currency.code, "openingAccumulatedDepreciation", issues, true);
  validateMoney(input.residualValue, input.grossCost.currency.code, "residualValue", issues, true);
  if (input.grossCost instanceof MajikMoney && input.openingAccumulatedDepreciation instanceof MajikMoney && input.residualValue instanceof MajikMoney) {
    if (input.openingAccumulatedDepreciation.toMinorBigInt() + input.residualValue.toMinorBigInt() > input.grossCost.toMinorBigInt()) {
      issues.push(issue("openingAccumulatedDepreciation", "Accumulated depreciation plus residual value cannot exceed gross cost."));
    }
  }
  if (input.grossAssetAccountId === input.accumulatedDepreciationAccountId) issues.push(issue("accumulatedDepreciationAccountId", "Gross cost and accumulated depreciation must use distinct control accounts."));
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return Object.freeze({
    ...input,
    grossCost: cloneSubledgerMoney(input.grossCost),
    openingAccumulatedDepreciation: cloneSubledgerMoney(input.openingAccumulatedDepreciation),
    residualValue: cloneSubledgerMoney(input.residualValue),
    depreciationPolicy: Object.freeze({ ...input.depreciationPolicy }),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

/**
 * Builds a depreciation schedule from caller-calculated period amounts.
 *
 * The engine checks dates, currency, order, and the depreciable-base ceiling. It does
 * not select a depreciation method, useful life, residual value, or calculation formula.
 */
export function createDepreciationSchedule(
  asset: FixedAssetRecord,
  input: DepreciationScheduleInput,
): DepreciationSchedule {
  const issues: AccountingValidationIssue[] = [];
  if (input.assetId !== asset.id) issues.push(issue("assetId", "Schedule must reference the selected fixed asset."));
  if (input.policy.id !== asset.depreciationPolicy.id || input.policy.version !== asset.depreciationPolicy.version) issues.push(issue("policy", "Schedule policy must exactly match the asset's selected policy version."));
  if (!isNonEmptyString(input.id, 256) || !isPositiveSafeInteger(input.policy.version)) issues.push(issue("id", "Schedule identifier and positive policy version are required."));
  if (input.lines.length === 0 || input.lines.length > MAX_DEPRECIATION_SCHEDULE_LINES) issues.push(issue("lines", "Depreciation schedule must contain a bounded, non-empty line collection."));
  validateProvenance(input.provenance, "provenance", issues);
  let totalMinor = 0n;
  const seen = new Set<string>();
  let priorDate = "";
  const lines: DepreciationScheduleLine[] = [];
  for (const [index, line] of input.lines.entries()) {
    if (!isNonEmptyString(line.id, 256) || seen.has(line.id)) issues.push(issue(`lines[${index}].id`, "Schedule line identifiers must be non-empty and unique."));
    seen.add(line.id);
    if (!isValidAccountingDate(line.accountingDate) || line.accountingDate < asset.acquisitionDate || (priorDate !== "" && line.accountingDate < priorDate)) issues.push(issue(`lines[${index}].accountingDate`, "Schedule dates must be valid, on/after acquisition, and ordered."));
    priorDate = line.accountingDate;
    validateMoney(line.plannedAmount, asset.grossCost.currency.code, `lines[${index}].plannedAmount`, issues);
    if (line.plannedAmount instanceof MajikMoney) totalMinor += line.plannedAmount.toMinorBigInt();
    lines.push(Object.freeze({
      id: line.id,
      accountingPeriodId: line.accountingPeriodId,
      accountingDate: line.accountingDate,
      plannedAmount: line.plannedAmount instanceof MajikMoney ? cloneSubledgerMoney(line.plannedAmount) : line.plannedAmount,
      recognizedAmount: MajikMoney.fromMinor("0", asset.grossCost.currency.code),
      journalLinks: Object.freeze([]),
    }));
  }
  const depreciationCeiling = asset.grossCost.toMinorBigInt() - asset.residualValue.toMinorBigInt() - asset.openingAccumulatedDepreciation.toMinorBigInt();
  if (totalMinor > depreciationCeiling) issues.push(issue("lines", "Planned depreciation exceeds the remaining depreciable base."));
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  for (const line of lines) Object.freeze(line.recognizedAmount);
  return Object.freeze({
    id: input.id.trim(), assetId: asset.id, policy: Object.freeze({ ...input.policy }),
    lines: Object.freeze(lines),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

/** Records a posted depreciation amount against one schedule line as a new immutable snapshot. */
export function recordDepreciation(
  schedule: DepreciationSchedule,
  input: DepreciationRecognitionInput,
): DepreciationSchedule {
  if (!isNonEmptyString(input.eventId, 256)) throw new SubledgerValidationError([issue("eventId", "Depreciation event identifier is required.")]);
  const index = schedule.lines.findIndex((line) => line.id === input.scheduleLineId);
  if (index < 0) throw new SubledgerValidationError([issue("scheduleLineId", "Depreciation schedule line was not found.")]);
  const line = schedule.lines[index];
  if (line === undefined) throw new SubledgerValidationError([issue("scheduleLineId", "Depreciation schedule line was not found.")]);
  if (input.journalLink.domain !== "fixed-asset-accounting") throw new SubledgerValidationError([issue("journalLink.domain", "Journal link must identify fixed-asset accounting.")]);
  if (input.eventId !== input.journalLink.provenance.eventId || input.journalLink.amount.toMinorBigInt() !== input.amount.toMinorBigInt() || input.journalLink.amount.currency.code !== input.amount.currency.code) throw new SubledgerValidationError([issue("journalLink.amount", "Journal link event identity, currency, and amount must equal the depreciation recognition event.")]);
  if (input.amount.currency.code !== line.plannedAmount.currency.code || input.amount.toMinorBigInt() <= 0n) throw new SubledgerValidationError([issue("amount", "Recognition amount must be positive and use the asset currency.")]);
  const duplicate = schedule.lines.some((entry) => entry.journalLinks.some((link) => link.provenance.eventId === input.eventId));
  if (duplicate) throw new SubledgerValidationError([issue("eventId", "Depreciation event identifier is already recorded.")]);
  const recognized = line.recognizedAmount.toMinorBigInt() + input.amount.toMinorBigInt();
  if (recognized > line.plannedAmount.toMinorBigInt()) throw new SubledgerValidationError([issue("amount", "Recognized depreciation cannot exceed the planned line amount.")]);
  const nextLines = schedule.lines.map((entry, entryIndex) => entryIndex !== index ? entry : Object.freeze({
    ...entry,
    recognizedAmount: MajikMoney.fromMinor(recognized.toString(), entry.plannedAmount.currency.code),
    journalLinks: Object.freeze([...entry.journalLinks, input.journalLink]),
  }));
  const changed = nextLines[index];
  if (changed !== undefined) Object.freeze(changed.recognizedAmount);
  return Object.freeze({ ...schedule, lines: Object.freeze(nextLines), version: schedule.version + 1 });
}

function validateMoney(amount: MajikMoney, currency: string | undefined, path: string, issues: AccountingValidationIssue[], allowZero = false): void {
  if (!(amount instanceof MajikMoney)) issues.push(issue(path, "Value must be a MajikMoney instance."));
  else if ((allowZero ? amount.toMinorBigInt() < 0n : amount.toMinorBigInt() <= 0n) || (currency !== undefined && amount.currency.code !== currency)) issues.push(issue(path, "Money amount must be non-negative/positive as required and use the expected currency."));
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

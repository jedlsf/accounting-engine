import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";
import { SpecializedIndustryAccountingValidationError } from "./errors.js";
import type { SpecializedIndustryFactKind, SpecializedIndustryMeasurement, SpecializedIndustryMeasurementSummary, SpecializedIndustrySector } from "./types.js";

const MAX_SPECIALIZED_INDUSTRY_MEASUREMENTS = 100_000;
const SUPPORTED_SECTORS: readonly SpecializedIndustrySector[] = ["banking", "insurance", "agriculture", "extractives", "utilities"];
const SUPPORTED_FACT_KINDS: readonly SpecializedIndustryFactKind[] = ["asset", "liability", "revenue", "expense", "capital", "other"];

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
  try { validateProvenance(input, path, issues); }
  catch { addIssue(issues, "invalid-value", path, "Source provenance is malformed."); }
}

/**
 * Validates a caller-supplied, source-linked industry measurement.
 * No valuation or sector-specific accounting treatment is inferred.
 *
 * @param input Source-owned measurement facts.
 * @returns Immutable, deterministic validation findings.
 */
export function validateSpecializedIndustryMeasurement(input: SpecializedIndustryMeasurement): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return Object.freeze([{ code: "required", path: "measurement", message: "Industry measurement must be an object." }]);
  }
  if (!isNonEmptyString(input.id, 256)) addIssue(issues, "required", "id", "Measurement identifier is required and bounded.");
  if (!isNonEmptyString(input.entityId, 256)) addIssue(issues, "required", "entityId", "Entity identifier is required.");
  if (!SUPPORTED_SECTORS.includes(input.sector)) addIssue(issues, "unsupported-value", "sector", "Industry sector is unsupported.");
  if (!SUPPORTED_FACT_KINDS.includes(input.factKind)) addIssue(issues, "unsupported-value", "factKind", "Industry fact category is unsupported.");
  if (!(input.measuredAmount instanceof MajikMoney)) addIssue(issues, "invalid-value", "measuredAmount", "Measurement amount must be a MajikMoney instance.");
  if (!isValidAccountingDate(input.measurementDate)) addIssue(issues, "invalid-format", "measurementDate", "Measurement date must be valid.");
  validateProvenanceRecord(input.sourceReference, "sourceReference", issues);
  return Object.freeze(issues);
}

/**
 * Creates a detached immutable copy of a source-linked industry measurement.
 * @param input Source-owned measurement facts.
 * @returns Validated immutable measurement with a cloned MajikMoney amount.
 * @throws {SpecializedIndustryAccountingValidationError} When the input is invalid.
 */
export function createSpecializedIndustryMeasurement(input: SpecializedIndustryMeasurement): SpecializedIndustryMeasurement {
  const issues = validateSpecializedIndustryMeasurement(input);
  if (issues.length > 0) throw new SpecializedIndustryAccountingValidationError(issues);
  return Object.freeze({ ...input, measuredAmount: cloneMoney(input.measuredAmount), sourceReference: cloneAndFreeze(input.sourceReference) });
}

/**
 * Groups caller-valued measurements by entity, sector, fact category and currency.
 * Uses exact BigInt minor-unit addition and retains detached source lineage.
 *
 * @param items Source-owned measurements to aggregate.
 * @returns Immutable summaries with canonical signed minor-unit totals.
 * @throws {SpecializedIndustryAccountingValidationError} When inputs are malformed, duplicated or over the supported bound.
 */
export function summarizeSpecializedIndustryMeasurements(items: readonly SpecializedIndustryMeasurement[]): readonly SpecializedIndustryMeasurementSummary[] {
  if (!Array.isArray(items) || items.length > MAX_SPECIALIZED_INDUSTRY_MEASUREMENTS) {
    throw new SpecializedIndustryAccountingValidationError([{ code: "out-of-range", path: "items", message: "At most 100,000 industry measurements may be summarized at once." }]);
  }
  const groups = new Map<string, { readonly first: SpecializedIndustryMeasurement; totalMinorUnits: bigint; readonly sources: SpecializedIndustryMeasurement[] }>();
  const ids = new Set<string>();
  for (const [index, item] of items.entries()) {
    const issues = [...validateSpecializedIndustryMeasurement(item)];
    if (item !== null && typeof item === "object" && isNonEmptyString(item.id, 256) && ids.has(item.id)) {
      addIssue(issues, "duplicate", `items[${index}].id`, "Measurement identifiers must be unique within one summary input.");
    }
    if (issues.length > 0) {
      throw new SpecializedIndustryAccountingValidationError(issues.map((issue) => ({
        ...issue,
        path: issue.path.startsWith("items[") ? issue.path : `items[${index}].${issue.path}`,
      })));
    }
    ids.add(item.id);
    const key = JSON.stringify([item.entityId, item.sector, item.factKind, item.measuredAmount.currency.code]);
    let group = groups.get(key);
    if (group === undefined) {
      group = { first: item, totalMinorUnits: 0n, sources: [] };
      groups.set(key, group);
    }
    group.totalMinorUnits += item.measuredAmount.toMinorBigInt();
    group.sources.push(createSpecializedIndustryMeasurement(item));
  }
  return Object.freeze([...groups.values()].map((group) => Object.freeze({
    entityId: group.first.entityId,
    sector: group.first.sector,
    factKind: group.first.factKind,
    currencyCode: group.first.measuredAmount.currency.code,
    totalMinorUnits: group.totalMinorUnits.toString(),
    sources: Object.freeze(group.sources),
  })));
}

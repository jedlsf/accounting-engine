import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isValidAccountingDate,
  isValidAccountingInstant,
} from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import { validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";
import { ForeignCurrencyAccountingValidationError } from "./errors.js";
import type {
  ForeignCurrencyConversion,
  ForeignCurrencyExchangeRateKind,
  ForeignCurrencyExchangeRateQuote,
  ForeignCurrencyPosition,
  ForeignCurrencyRemeasurement,
  ForeignCurrencyRoundingMode,
} from "./types.js";

const RATE_CONVENTION = "target-minor-units-per-source-minor-unit" as const;
const MAX_RATE_DIGITS = 80;
const SUPPORTED_RATE_KINDS: readonly ForeignCurrencyExchangeRateKind[] = [
  "spot",
  "closing",
  "average",
  "historical",
  "contractual",
];

function issue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  const clone = MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code);
  Object.freeze(clone);
  return clone;
}

function isSupportedCurrencyCode(value: unknown): value is string {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) return false;
  try {
    MajikMoney.fromMinor("1", value);
    return true;
  } catch {
    return false;
  }
}

function validateProvenanceRecord(
  provenance: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (provenance === null || typeof provenance !== "object") {
    issue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(provenance, path, issues);
  } catch {
    issue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function validatePolicyAtDate(
  policy: AccountingPolicyReference,
  asOfDate: string,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (policy === null || typeof policy !== "object") {
    issue(issues, "required", path, "An approved accounting policy reference is required.");
    return;
  }
  if (
    policy.kind !== "measurement" ||
    !isAccountingIdentifier(policy.entityId) ||
    !isAccountingIdentifier(policy.bookId) ||
    !isAccountingIdentifier(policy.accountingBasisId) ||
    !isNonEmptyString(policy.subjectCode, 128) ||
    policy.subjectCode !== "foreign-currency-accounting"
  ) {
    issue(issues, "inconsistent", path, "FX policy must be a measurement policy for foreign-currency-accounting with a complete accounting scope.");
    return;
  }
  try {
    resolveAccountingPolicyReference([policy], {
      entityId: policy.entityId,
      bookId: policy.bookId,
      accountingBasisId: policy.accountingBasisId,
      kind: "measurement",
      subjectCode: "foreign-currency-accounting",
      asOfDate: asOfDate as AccountingDate,
    });
  } catch {
    issue(issues, "inconsistent", path, "FX policy must be approved and effective for the requested date and accounting scope.");
  }
}

/** Validates quote identity, currency direction, exact rate, source provenance and policy scope. */
export function validateForeignCurrencyExchangeRateQuote(
  input: ForeignCurrencyExchangeRateQuote,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "quote", message: "Exchange-rate quote must be an object." }]);
  }
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", "id", "Quote identifier is required and bounded.");
  if (!isSupportedCurrencyCode(input.sourceCurrencyCode)) issue(issues, "invalid-format", "sourceCurrencyCode", "Source currency must be a supported three-letter currency code.");
  if (!isSupportedCurrencyCode(input.targetCurrencyCode)) issue(issues, "invalid-format", "targetCurrencyCode", "Target currency must be a supported three-letter currency code.");
  if (input.sourceCurrencyCode === input.targetCurrencyCode) issue(issues, "inconsistent", "targetCurrencyCode", "Source and target currencies must differ.");
  if (!isValidAccountingDate(input.rateDate)) issue(issues, "invalid-format", "rateDate", "Rate date must be a valid accounting date.");
  if (!isValidAccountingInstant(input.observedAt)) issue(issues, "invalid-format", "observedAt", "Observation timestamp must be RFC 3339 with an explicit timezone.");
  if (!isValidAccountingDate(input.effectiveFrom)) issue(issues, "invalid-format", "effectiveFrom", "Effective-from date must be valid.");
  if (
    input.effectiveToExclusive !== undefined &&
    (!isValidAccountingDate(input.effectiveToExclusive) || input.effectiveToExclusive <= input.effectiveFrom)
  ) {
    issue(issues, "inconsistent", "effectiveToExclusive", "Exclusive effective-to date must follow effective-from.");
  }
  if (
    isValidAccountingDate(input.rateDate) &&
    isValidAccountingDate(input.effectiveFrom) &&
    (input.rateDate < input.effectiveFrom ||
      (input.effectiveToExclusive !== undefined && input.rateDate >= input.effectiveToExclusive))
  ) {
    issue(issues, "inconsistent", "rateDate", "The rate date must fall inside the quote's effective window.");
  }
  if (!SUPPORTED_RATE_KINDS.includes(input.kind)) issue(issues, "unsupported-value", "kind", "Exchange-rate kind is unsupported.");
  if (input.rateConvention !== RATE_CONVENTION) issue(issues, "unsupported-value", "rateConvention", "Rate convention must explicitly be target minor units per source minor unit.");
  if (!/^[1-9]\d*$/.test(input.targetMinorNumerator) || input.targetMinorNumerator.length > MAX_RATE_DIGITS) {
    issue(issues, "invalid-format", "targetMinorNumerator", "Rate numerator must be a positive integer of at most 80 digits.");
  }
  if (!/^[1-9]\d*$/.test(input.sourceMinorDenominator) || input.sourceMinorDenominator.length > MAX_RATE_DIGITS) {
    issue(issues, "invalid-format", "sourceMinorDenominator", "Rate denominator must be a positive integer of at most 80 digits.");
  }
  validateProvenanceRecord(input.provenance, "provenance", issues);
  validatePolicyAtDate(input.policy, input.rateDate, "policy", issues);
  return Object.freeze(issues);
}

/** Validates, detaches and recursively freezes one source-backed exchange-rate quote. */
export function createForeignCurrencyExchangeRateQuote(
  input: ForeignCurrencyExchangeRateQuote,
): ForeignCurrencyExchangeRateQuote {
  const issues = validateForeignCurrencyExchangeRateQuote(input);
  if (issues.length > 0) throw new ForeignCurrencyAccountingValidationError(issues);
  return cloneAndFreeze(input);
}

/** Validates and detaches one foreign-currency monetary position. */
export function validateForeignCurrencyPosition(
  input: ForeignCurrencyPosition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "position", message: "Foreign-currency position must be an object." }]);
  }
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", "id", "Position identifier is required and bounded.");
  if (!isAccountingIdentifier(input.entityId)) issue(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  if (!isAccountingIdentifier(input.bookId)) issue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(input.accountingBasisId)) issue(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!(input.foreignAmount instanceof MajikMoney) || input.foreignAmount.toMinorBigInt() <= 0n) {
    issue(issues, "invalid-value", "foreignAmount", "Foreign amount must be a positive MajikMoney magnitude.");
  }
  if (!(input.functionalCarryingAmount instanceof MajikMoney) || input.functionalCarryingAmount.toMinorBigInt() <= 0n) {
    issue(issues, "invalid-value", "functionalCarryingAmount", "Functional carrying amount must be a positive MajikMoney magnitude.");
  }
  if (
    input.foreignAmount instanceof MajikMoney &&
    input.functionalCarryingAmount instanceof MajikMoney &&
    input.foreignAmount.currency.code === input.functionalCarryingAmount.currency.code
  ) {
    issue(issues, "inconsistent", "functionalCarryingAmount", "Foreign and functional currency codes must differ.");
  }
  if (!isValidAccountingDate(input.measurementDate)) issue(issues, "invalid-format", "measurementDate", "Measurement date must be valid.");
  if (input.itemSide !== "asset" && input.itemSide !== "liability") issue(issues, "unsupported-value", "itemSide", "Position side must be asset or liability.");
  validateProvenanceRecord(input.sourceReference, "sourceReference", issues);
  return Object.freeze(issues);
}

/** Creates a detached immutable position without changing the supplied currency or magnitude. */
export function createForeignCurrencyPosition(input: ForeignCurrencyPosition): ForeignCurrencyPosition {
  const issues = validateForeignCurrencyPosition(input);
  if (issues.length > 0) throw new ForeignCurrencyAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    foreignAmount: cloneMoney(input.foreignAmount),
    functionalCarryingAmount: cloneMoney(input.functionalCarryingAmount),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

/** Converts a non-negative amount using exact BigInt arithmetic and explicit rounding. */
export function convertForeignCurrencyAmount(
  amount: MajikMoney,
  quoteInput: ForeignCurrencyExchangeRateQuote,
  mode: ForeignCurrencyRoundingMode,
  conversionDate?: AccountingDate,
): ForeignCurrencyConversion {
  const quote = createForeignCurrencyExchangeRateQuote(quoteInput);
  const effectiveConversionDate = conversionDate ?? quote.rateDate;
  if (!(amount instanceof MajikMoney) || amount.toMinorBigInt() < 0n || amount.currency.code !== quote.sourceCurrencyCode) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "invalid-value",
      path: "amount",
      message: "A non-negative MajikMoney amount in the quote's source currency is required.",
    }]);
  }
  if (mode !== "half-up" && mode !== "down" && mode !== "up") {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "unsupported-value",
      path: "roundingMode",
      message: "Rounding mode must be half-up, down, or up.",
    }]);
  }
  if (!isValidAccountingDate(effectiveConversionDate)) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "invalid-format",
      path: "conversionDate",
      message: "Conversion date must be valid.",
    }]);
  }
  if (
    effectiveConversionDate < quote.effectiveFrom ||
    (quote.effectiveToExclusive !== undefined && effectiveConversionDate >= quote.effectiveToExclusive)
  ) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "inconsistent",
      path: "conversionDate",
      message: "The supplied quote is not effective on the conversion date.",
    }]);
  }
  const policyIssues: AccountingValidationIssue[] = [];
  validatePolicyAtDate(quote.policy, effectiveConversionDate, "policy", policyIssues);
  if (policyIssues.length > 0) throw new ForeignCurrencyAccountingValidationError(policyIssues);

  const numerator = amount.toMinorBigInt() * BigInt(quote.targetMinorNumerator);
  const denominator = BigInt(quote.sourceMinorDenominator);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const roundUp = mode === "up" ? remainder !== 0n : mode === "half-up" ? remainder * 2n >= denominator : false;
  const rounded = roundUp ? quotient + 1n : quotient;
  const target = MajikMoney.fromMinor(rounded.toString(), quote.targetCurrencyCode);
  Object.freeze(target);
  return Object.freeze({
    sourceAmount: cloneMoney(amount),
    targetAmount: target,
    quote,
    conversionDate: effectiveConversionDate,
    roundingMode: mode,
    roundingRemainderNumerator: (numerator - rounded * denominator).toString(),
  });
}

/** Recomputes a caller-selected conversion and validates the supplied result before remeasurement. */
export function calculateForeignCurrencyRemeasurement(
  positionInput: ForeignCurrencyPosition,
  conversionInput: ForeignCurrencyConversion,
  classification: ForeignCurrencyRemeasurement["recognitionClassification"],
  asOfDate: AccountingDate,
  provenance: SubledgerProvenance,
): ForeignCurrencyRemeasurement {
  const position = createForeignCurrencyPosition(positionInput);
  if (conversionInput === null || typeof conversionInput !== "object") {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "invalid-value",
      path: "conversion",
      message: "A previously calculated foreign-currency conversion is required.",
    }]);
  }
  if (classification !== "profit-or-loss" && classification !== "other-comprehensive-income") {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "unsupported-value",
      path: "recognitionClassification",
      message: "Recognition classification must be profit-or-loss or other-comprehensive-income.",
    }]);
  }
  if (!isValidAccountingDate(asOfDate) || asOfDate < position.measurementDate) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "invalid-format",
      path: "asOfDate",
      message: "Remeasurement date must be valid and cannot precede the position measurement date.",
    }]);
  }
  const quote = createForeignCurrencyExchangeRateQuote(conversionInput.quote);
  if (
    quote.sourceCurrencyCode !== position.foreignAmount.currency.code ||
    quote.targetCurrencyCode !== position.functionalCarryingAmount.currency.code ||
    quote.policy.entityId !== position.entityId ||
    quote.policy.bookId !== position.bookId ||
    quote.policy.accountingBasisId !== position.accountingBasisId
  ) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "inconsistent",
      path: "quote",
      message: "FX quote direction and policy scope must match the position's foreign/functional currencies, entity, book and basis.",
    }]);
  }
  const verified = convertForeignCurrencyAmount(position.foreignAmount, quote, conversionInput.roundingMode, asOfDate);
  if (
    !(conversionInput.sourceAmount instanceof MajikMoney) ||
    !(conversionInput.targetAmount instanceof MajikMoney) ||
    conversionInput.sourceAmount.currency.code !== verified.sourceAmount.currency.code ||
    conversionInput.sourceAmount.toMinorBigInt() !== verified.sourceAmount.toMinorBigInt() ||
    conversionInput.targetAmount.currency.code !== verified.targetAmount.currency.code ||
    conversionInput.targetAmount.toMinorBigInt() !== verified.targetAmount.toMinorBigInt() ||
    conversionInput.conversionDate !== verified.conversionDate ||
    conversionInput.roundingRemainderNumerator !== verified.roundingRemainderNumerator
  ) {
    throw new ForeignCurrencyAccountingValidationError([{
      code: "inconsistent",
      path: "conversion",
      message: "Remeasurement requires an untampered conversion recomputed from the position and exact quote.",
    }]);
  }
  const provenanceIssues: AccountingValidationIssue[] = [];
  validateProvenanceRecord(provenance, "provenance", provenanceIssues);
  if (provenanceIssues.length > 0) throw new ForeignCurrencyAccountingValidationError(provenanceIssues);

  const delta = verified.targetAmount.toMinorBigInt() - position.functionalCarryingAmount.toMinorBigInt();
  const absolute = delta < 0n ? -delta : delta;
  const isGain = position.itemSide === "asset" ? delta > 0n : delta < 0n;
  const difference = MajikMoney.fromMinor(absolute.toString(), position.functionalCarryingAmount.currency.code);
  Object.freeze(difference);
  return Object.freeze({
    position,
    newTranslatedAmount: cloneMoney(verified.targetAmount),
    differenceAmount: difference,
    outcome: delta === 0n ? "no-difference" : isGain ? "gain" : "loss",
    recognitionClassification: classification,
    quote,
    asOfDate,
    provenance: cloneAndFreeze(provenance),
  });
}

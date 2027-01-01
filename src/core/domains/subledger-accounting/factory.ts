import { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingActorReference, AccountingSourceReference } from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AccountingDate, AccountingInstant, AccountingCurrencyCode, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerControlBalance, SubledgerProvenance, AccountingSubledgerDomain } from "./types.js";
import { SubledgerValidationError } from "./errors.js";

/** Creates a detached, immutable source-provenance snapshot for a subledger record. */
export function createSubledgerProvenance(input: SubledgerProvenance): SubledgerProvenance {
  const issues: AccountingValidationIssue[] = [];
  validateProvenance(input, "provenance", issues);
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return cloneAndFreeze(input);
}

/** Creates a validated exact-minor-unit control balance for subledger reconciliation. */
export function createSubledgerControlBalance(input: SubledgerControlBalance): SubledgerControlBalance {
  const issues: AccountingValidationIssue[] = [];
  if (!isSupportedSubledgerDomain(input.domain)) issue(issues, "domain", "Subledger domain is not supported.");
  if (!isValidAccountingDate(input.asOfDate)) issue(issues, "asOfDate", "Reconciliation date must be a valid accounting date.");
  if (!/^(?:0|-?[1-9]\d*)$/.test(input.balanceMinorUnits)) issue(issues, "balanceMinorUnits", "Balance must be a canonical signed integer in minor units.");
  if (!isPositiveSafeInteger(input.sourceRecordCount)) issue(issues, "sourceRecordCount", "Source record count must be a positive safe integer.");
  if (!isNonEmptyString(input.sourceFingerprint, 256)) issue(issues, "sourceFingerprint", "Source fingerprint is required and must not exceed 256 characters.");
  if (input.sourceReferences.length > 100_000) issue(issues, "sourceReferences", "A control position may retain at most 100,000 source references.");
  for (const [index, reference] of input.sourceReferences.entries()) validateProvenance(reference, `sourceReferences[${index}]`, issues);
  if (input.sourceRecordCount < input.sourceReferences.length) issue(issues, "sourceReferences", "Retained source references cannot exceed the contributing source record count.");
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return cloneAndFreeze(input);
}

/** Creates a detached immutable copy of a positive MajikMoney amount. */
export function cloneSubledgerMoney(amount: MajikMoney): MajikMoney {
  if (!(amount instanceof MajikMoney)) {
    throw new SubledgerValidationError([{ code: "invalid-value", path: "amount", message: "Amount must be a MajikMoney instance." }]);
  }
  const clone = MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code);
  Object.freeze(clone);
  return clone;
}

/** Validates a source-provenance record and appends path-specific findings. */
export function validateProvenance(
  input: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(input.recordId, 256)) issue(issues, `${path}.recordId`, "Source record identifier is required.");
  if (!isPositiveSafeInteger(input.recordVersion)) issue(issues, `${path}.recordVersion`, "Source record version must be a positive safe integer.");
  if (!isNonEmptyString(input.eventId, 256)) issue(issues, `${path}.eventId`, "Source event identifier is required.");
  if (!isNonEmptyString(input.sourceFingerprint, 256)) issue(issues, `${path}.sourceFingerprint`, "Source payload fingerprint is required.");
  if (!isValidAccountingInstant(input.capturedAt)) issue(issues, `${path}.capturedAt`, "Capture timestamp must be RFC 3339 with an explicit timezone.");
  validateSource(input.source, `${path}.source`, issues);
  validateActor(input.capturedBy, `${path}.capturedBy`, issues);
  if (input.correlationId !== undefined && !isNonEmptyString(input.correlationId, 128)) issue(issues, `${path}.correlationId`, "Correlation identifier must be non-empty and at most 128 characters.");
}

/** Validates a positive amount and its expected currency. */
export function validateSubledgerMoney(
  amount: MajikMoney,
  currencyCode: AccountingCurrencyCode | undefined,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!(amount instanceof MajikMoney)) {
    issue(issues, path, "Amount must be a MajikMoney instance.");
    return;
  }
  if (amount.toMinorBigInt() <= 0n) issue(issues, path, "Amount must be positive.");
  if (currencyCode !== undefined && amount.currency.code !== currencyCode) issue(issues, path, "Amount currency must match the configured ledger currency.");
}

function validateSource(input: AccountingSourceReference, path: string, issues: AccountingValidationIssue[]): void {
  if (!isNonEmptyString(input.system, 128)) issue(issues, `${path}.system`, "Source system is required.");
  if (!isNonEmptyString(input.type, 128)) issue(issues, `${path}.type`, "Source type is required.");
  if (!isNonEmptyString(input.identifier, 256)) issue(issues, `${path}.identifier`, "Source identifier is required.");
  if (input.version !== undefined && !isNonEmptyString(input.version, 128)) issue(issues, `${path}.version`, "Source version must be non-empty and at most 128 characters.");
}

function validateActor(input: AccountingActorReference, path: string, issues: AccountingValidationIssue[]): void {
  if (!isNonEmptyString(input.id, 128)) issue(issues, `${path}.id`, "Actor identifier is required.");
  if (!["user", "system", "service", "integration"].includes(input.kind)) issue(issues, `${path}.kind`, "Actor kind is not supported.");
}

function isSupportedSubledgerDomain(value: AccountingSubledgerDomain): boolean {
  return [
    "accounts-receivable", "accounts-payable", "cash-and-bank-accounting",
    "fixed-asset-accounting", "inventory-accounting", "revenue-recognition",
    "expense-accounting", "management-accounting", "cost-accounting", "project-accounting",
    "foreign-currency-accounting", "lease-accounting", "financial-instrument-accounting", "tax-accounting",
    "intercompany-accounting", "consolidation-accounting", "fund-accounting", "nonprofit-accounting",
    "cooperative-accounting", "government-accounting", "specialized-industry-accounting",
  ].includes(value);
}

function issue(issues: AccountingValidationIssue[], path: string, message: string): void {
  issues.push({ code: "invalid-value", path, message });
}

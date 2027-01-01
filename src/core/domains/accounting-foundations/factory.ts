import { cloneAndFreeze } from "../common/immutable.js";
import { AccountingFoundationsValidationError } from "./errors.js";
import {
  validateAccountingBasisDefinition,
  validateAccountingContext,
  validateAccountingDimensionDefinition,
  validateAccountingPeriodReference,
  validateFiscalCalendarDefinition,
  validateLegalEntityReference,
  validateLedgerBookDefinition,
} from "./validation.js";
import type {
  AccountingBasisDefinition,
  AccountingContext,
  AccountingDimensionDefinition,
  AccountingPeriodReference,
  FiscalCalendarDefinition,
  LegalEntityReference,
  LedgerBookDefinition,
} from "./types.js";
import type { AccountingValidationIssue } from "../common/types.js";

function freezeValidated<T>(
  value: T,
  issues: readonly AccountingValidationIssue[],
): T {
  if (issues.length > 0) throw new AccountingFoundationsValidationError(issues);
  return cloneAndFreeze(value);
}

/** Validates, detaches, and recursively freezes a legal-entity reference. */
export function createLegalEntityReference(
  input: LegalEntityReference,
): LegalEntityReference {
  return freezeValidated(input, validateLegalEntityReference(input));
}

/** Validates, detaches, and recursively freezes an accounting-basis definition. */
export function createAccountingBasisDefinition(
  input: AccountingBasisDefinition,
): AccountingBasisDefinition {
  return freezeValidated(input, validateAccountingBasisDefinition(input));
}

/** Validates, detaches, and recursively freezes a fiscal-calendar definition. */
export function createFiscalCalendarDefinition(
  input: FiscalCalendarDefinition,
): FiscalCalendarDefinition {
  return freezeValidated(input, validateFiscalCalendarDefinition(input));
}

/** Validates, detaches, and recursively freezes an accounting-period reference. */
export function createAccountingPeriodReference(
  input: AccountingPeriodReference,
): AccountingPeriodReference {
  return freezeValidated(input, validateAccountingPeriodReference(input));
}

/** Validates, detaches, and recursively freezes a dimension definition. */
export function createAccountingDimensionDefinition(
  input: AccountingDimensionDefinition,
): AccountingDimensionDefinition {
  return freezeValidated(input, validateAccountingDimensionDefinition(input));
}

/** Validates, detaches, and recursively freezes a ledger-book definition. */
export function createLedgerBookDefinition(
  input: LedgerBookDefinition,
): LedgerBookDefinition {
  return freezeValidated(input, validateLedgerBookDefinition(input));
}

/**
 * Validates all resolved accounting references and returns a detached immutable context snapshot.
 * @param input Resolved context and accounting date.
 * @param dimensions Optional dimension definitions for controlled-value validation.
 */
export function createAccountingContext(
  input: AccountingContext,
  dimensions: readonly AccountingDimensionDefinition[] = [],
): AccountingContext {
  return freezeValidated(input, validateAccountingContext(input, dimensions));
}

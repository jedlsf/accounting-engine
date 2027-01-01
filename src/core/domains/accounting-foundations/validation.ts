import { CURRENCIES } from "@thezelijah/majik-money";
import {
  compareAccountingDates,
  isAccountingDateInRange,
  isValidAccountingDateRange,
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
import type {
  AccountingBasisDefinition,
  AccountingContext,
  AccountingDimensionDefinition,
  AccountingDimensionAssignment,
  AccountingPeriodReference,
  FiscalCalendarDefinition,
  LegalEntityReference,
  LedgerBookDefinition,
} from "./types.js";
import type { AccountingValidationIssue } from "../common/types.js";

const MAX_DIMENSION_ASSIGNMENTS = 100;
const MAX_DIMENSION_VALUES = 1_000;

/** Checks whether MajikMoney's public currency registry contains a currency code. */
export function isSupportedAccountingCurrencyCode(code: string): boolean {
  return Object.hasOwn(CURRENCIES, code);
}

/** Validates a legal-entity reference and its registration jurisdiction. */
export function validateLegalEntityReference(
  entity: LegalEntityReference,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(entity.id)) {
    addValidationIssue(issues, "invalid-format", "id", "Entity identifier is malformed.");
  }
  if (!isNonEmptyString(entity.legalName, 256)) {
    addValidationIssue(issues, "required", "legalName", "Legal name is required and must not exceed 256 characters.");
  }
  if (!/^[A-Z]{2}$/.test(entity.jurisdictionCode)) {
    addValidationIssue(issues, "invalid-format", "jurisdictionCode", "Jurisdiction must be an uppercase ISO 3166-1 alpha-2 code.");
  }
  if (entity.legalFormCode !== undefined && !isNonEmptyString(entity.legalFormCode, 64)) {
    addValidationIssue(issues, "invalid-value", "legalFormCode", "Legal-form code must be non-empty and at most 64 characters.");
  }
  if (entity.registrationReference !== undefined && !isNonEmptyString(entity.registrationReference, 256)) {
    addValidationIssue(issues, "invalid-value", "registrationReference", "Registration reference must be non-empty and at most 256 characters.");
  }
  issues.push(...validateAuditMetadata(entity.audit));
  return Object.freeze(issues);
}

/** Validates a versioned accounting-basis definition and its effective dates. */
export function validateAccountingBasisDefinition(
  basis: AccountingBasisDefinition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(basis.id)) addValidationIssue(issues, "invalid-format", "id", "Accounting-basis identifier is malformed.");
  if (!isNonEmptyString(basis.code, 64)) addValidationIssue(issues, "required", "code", "Accounting-basis code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(basis.name, 256)) addValidationIssue(issues, "required", "name", "Accounting-basis name is required and must not exceed 256 characters.");
  if (!["IFRS", "PFRS", "US_GAAP", "IPSAS", "LOCAL_GAAP", "MANAGEMENT", "OTHER"].includes(basis.family)) {
    addValidationIssue(issues, "unsupported-value", "family", "Accounting-basis family is not supported.");
  }
  if (!isNonEmptyString(basis.authority, 256)) addValidationIssue(issues, "required", "authority", "Accounting-basis authority is required.");
  if (!isPositiveSafeInteger(basis.version)) addValidationIssue(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  validateOptionalJurisdiction(basis.jurisdictionCode, "jurisdictionCode", issues);
  validateEffectiveRange(basis.effectiveFrom, basis.effectiveToExclusive, issues);
  if (basis.sourceReferences.length === 0 || basis.sourceReferences.length > 100) {
    addValidationIssue(issues, "out-of-range", "sourceReferences", "Supply between 1 and 100 source references.");
  }
  basis.sourceReferences.forEach((source, index) => {
    if (!isNonEmptyString(source, 2_048)) {
      addValidationIssue(issues, "invalid-value", `sourceReferences[${index}]`, "Source reference must be non-empty and at most 2,048 characters.");
    }
  });
  issues.push(...validateAuditMetadata(basis.audit));
  return Object.freeze(issues);
}

/** Validates a fiscal-calendar version and its periodization parameters. */
export function validateFiscalCalendarDefinition(
  calendar: FiscalCalendarDefinition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(calendar.id)) addValidationIssue(issues, "invalid-format", "id", "Fiscal-calendar identifier is malformed.");
  if (!isNonEmptyString(calendar.code, 64)) addValidationIssue(issues, "required", "code", "Fiscal-calendar code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(calendar.name, 256)) addValidationIssue(issues, "required", "name", "Fiscal-calendar name is required and must not exceed 256 characters.");
  if (!isPositiveSafeInteger(calendar.version)) addValidationIssue(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  if (!Number.isInteger(calendar.yearStartMonth) || calendar.yearStartMonth < 1 || calendar.yearStartMonth > 12) {
    addValidationIssue(issues, "out-of-range", "yearStartMonth", "Fiscal-year start month must be an integer from 1 through 12.");
  }
  if (!Number.isInteger(calendar.yearStartDay) || calendar.yearStartDay < 1 || calendar.yearStartDay > 31) {
    addValidationIssue(issues, "out-of-range", "yearStartDay", "Fiscal-year start day must be an integer from 1 through 31.");
  } else if (Number.isInteger(calendar.yearStartMonth) && calendar.yearStartMonth >= 1 && calendar.yearStartMonth <= 12) {
    const candidate = `2001-${String(calendar.yearStartMonth).padStart(2, "0")}-${String(calendar.yearStartDay).padStart(2, "0")}`;
    if (!isValidAccountingDate(candidate)) {
      addValidationIssue(issues, "invalid-value", "yearStartDay", "The selected month/day is not a valid annual fiscal-year start date.");
    }
  }
  if (calendar.periodization === undefined || calendar.periodization === null || typeof calendar.periodization !== "object") {
    addValidationIssue(issues, "required", "periodization", "Fiscal periodization is required.");
  } else switch (calendar.periodization.kind) {
    case "monthly":
    case "quarterly":
    case "annual":
      break;
    case "weekly":
      if (![1, 2, 3, 4, 5, 6, 7].includes(calendar.periodization.weekStartsOn)) {
        addValidationIssue(issues, "out-of-range", "periodization.weekStartsOn", "Week start must be an ISO weekday from 1 (Monday) through 7 (Sunday).");
      }
      break;
    case "custom":
      if (!Number.isSafeInteger(calendar.periodization.periodsPerFiscalYear) ||
          calendar.periodization.periodsPerFiscalYear < 1 ||
          calendar.periodization.periodsPerFiscalYear > 366) {
        addValidationIssue(issues, "out-of-range", "periodization.periodsPerFiscalYear", "Custom fiscal calendars must define 1 through 366 periods per fiscal year.");
      }
      break;
    default:
      addValidationIssue(issues, "unsupported-value", "periodization.kind", "Fiscal periodization kind is not supported.");
  }
  validateEffectiveRange(calendar.effectiveFrom, calendar.effectiveToExclusive, issues);
  issues.push(...validateAuditMetadata(calendar.audit));
  return Object.freeze(issues);
}

/** Validates one explicit accounting-period reference and its half-open date range. */
export function validateAccountingPeriodReference(
  period: AccountingPeriodReference,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(period.id)) addValidationIssue(issues, "invalid-format", "id", "Accounting-period identifier is malformed.");
  if (!isAccountingIdentifier(period.bookId)) addValidationIssue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(period.fiscalCalendarId)) addValidationIssue(issues, "invalid-format", "fiscalCalendarId", "Fiscal-calendar identifier is malformed.");
  if (!isNonEmptyString(period.fiscalYearLabel, 32)) addValidationIssue(issues, "required", "fiscalYearLabel", "Fiscal-year label is required and must not exceed 32 characters.");
  if (!isPositiveSafeInteger(period.sequence)) addValidationIssue(issues, "out-of-range", "sequence", "Period sequence must be a positive safe integer.");
  if (!isNonEmptyString(period.code, 64)) addValidationIssue(issues, "required", "code", "Period code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(period.name, 128)) addValidationIssue(issues, "required", "name", "Period name is required and must not exceed 128 characters.");
  if (period.kind !== "standard" && period.kind !== "adjustment") addValidationIssue(issues, "unsupported-value", "kind", "Accounting-period kind is not supported.");
  if (!isPositiveSafeInteger(period.version)) addValidationIssue(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  validateEffectiveRange(period.startDateInclusive, period.endDateExclusive, issues, "startDateInclusive", "endDateExclusive");
  issues.push(...validateAuditMetadata(period.audit));
  return Object.freeze(issues);
}

/** Validates a versioned accounting-dimension definition and optional controlled values. */
export function validateAccountingDimensionDefinition(
  dimension: AccountingDimensionDefinition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(dimension.id)) addValidationIssue(issues, "invalid-format", "id", "Dimension identifier is malformed.");
  if (!isNonEmptyString(dimension.code, 64)) addValidationIssue(issues, "required", "code", "Dimension code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(dimension.name, 128)) addValidationIssue(issues, "required", "name", "Dimension name is required and must not exceed 128 characters.");
  if (dimension.description !== undefined && !isNonEmptyString(dimension.description, 2_000)) {
    addValidationIssue(issues, "invalid-value", "description", "Dimension description must be non-empty and at most 2,000 characters.");
  }
  if (!isPositiveSafeInteger(dimension.version)) addValidationIssue(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  if (dimension.isRequired !== undefined && typeof dimension.isRequired !== "boolean") {
    addValidationIssue(issues, "invalid-value", "isRequired", "Dimension required flag must be a boolean.");
  }
  const values = dimension.allowedValues ?? [];
  if (values.length > MAX_DIMENSION_VALUES) addValidationIssue(issues, "resource-limit", "allowedValues", `A dimension may define at most ${MAX_DIMENSION_VALUES} values.`);
  const seen = new Set<string>();
  if (values.length <= MAX_DIMENSION_VALUES) values.forEach((value, index) => {
    if (!isNonEmptyString(value.code, 64)) addValidationIssue(issues, "required", `allowedValues[${index}].code`, "Dimension value code is required and must not exceed 64 characters.");
    if (!isNonEmptyString(value.label, 256)) addValidationIssue(issues, "required", `allowedValues[${index}].label`, "Dimension value label is required and must not exceed 256 characters.");
    const key = value.code.trim().toUpperCase();
    if (seen.has(key)) addValidationIssue(issues, "duplicate", `allowedValues[${index}].code`, "Dimension value codes must be unique within the definition.");
    seen.add(key);
  });
  issues.push(...validateAuditMetadata(dimension.audit));
  return Object.freeze(issues);
}

/** Validates a ledger book's references, currency, version, audit metadata, and effective range. */
export function validateLedgerBookDefinition(
  book: LedgerBookDefinition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(book.id)) addValidationIssue(issues, "invalid-format", "id", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(book.entityId)) addValidationIssue(issues, "invalid-format", "entityId", "Legal-entity identifier is malformed.");
  if (!isNonEmptyString(book.code, 64)) addValidationIssue(issues, "required", "code", "Ledger-book code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(book.name, 256)) addValidationIssue(issues, "required", "name", "Ledger-book name is required and must not exceed 256 characters.");
  if (!isAccountingIdentifier(book.accountingBasisId)) addValidationIssue(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!isSupportedAccountingCurrencyCode(book.functionalCurrencyCode)) {
    addValidationIssue(issues, "unsupported-value", "functionalCurrencyCode", "Functional currency is not present in MajikMoney's public currency registry.");
  }
  if (!isAccountingIdentifier(book.fiscalCalendarId)) addValidationIssue(issues, "invalid-format", "fiscalCalendarId", "Fiscal-calendar identifier is malformed.");
  if (!isPositiveSafeInteger(book.version)) addValidationIssue(issues, "out-of-range", "version", "Version must be a positive safe integer.");
  validateEffectiveRange(book.effectiveFrom, book.effectiveToExclusive, issues);
  issues.push(...validateAuditMetadata(book.audit));
  return Object.freeze(issues);
}

/**
 * Validates a complete accounting context and cross-checks its references.
 * Optional dimension definitions enable controlled-value and unknown-dimension checks.
 */
export function validateAccountingContext(
  context: AccountingContext,
  dimensionDefinitions: readonly AccountingDimensionDefinition[] = [],
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  issues.push(...validateLegalEntityReference(context.entity));
  issues.push(...validateAccountingBasisDefinition(context.accountingBasis));
  issues.push(...validateFiscalCalendarDefinition(context.fiscalCalendar));
  issues.push(...validateAccountingPeriodReference(context.accountingPeriod));
  issues.push(...validateLedgerBookDefinition(context.ledgerBook));
  issues.push(...validateAuditMetadata(context.audit, "audit"));

  if (context.ledgerBook.entityId !== context.entity.id) {
    addValidationIssue(issues, "inconsistent", "ledgerBook.entityId", "Ledger book belongs to a different legal entity.");
  }
  if (context.ledgerBook.accountingBasisId !== context.accountingBasis.id) {
    addValidationIssue(issues, "inconsistent", "ledgerBook.accountingBasisId", "Ledger book and accounting context use different accounting bases.");
  }
  if (context.ledgerBook.fiscalCalendarId !== context.fiscalCalendar.id) {
    addValidationIssue(issues, "inconsistent", "ledgerBook.fiscalCalendarId", "Ledger book and accounting context use different fiscal calendars.");
  }
  if (context.accountingPeriod.bookId !== context.ledgerBook.id) {
    addValidationIssue(issues, "inconsistent", "accountingPeriod.bookId", "Accounting period belongs to a different ledger book.");
  }
  if (context.accountingPeriod.fiscalCalendarId !== context.fiscalCalendar.id) {
    addValidationIssue(issues, "inconsistent", "accountingPeriod.fiscalCalendarId", "Accounting period references a different fiscal calendar.");
  }

  if (!isValidAccountingDate(context.accountingDate)) {
    addValidationIssue(issues, "invalid-format", "accountingDate", "Accounting date must be a valid ISO calendar date.");
  } else if (isValidAccountingDate(context.accountingPeriod.startDateInclusive) &&
      isValidAccountingDate(context.accountingPeriod.endDateExclusive)) {
    const date = parseAccountingDate(context.accountingDate);
    if (!isAccountingDateInRange(
      date,
      parseAccountingDate(context.accountingPeriod.startDateInclusive),
      parseAccountingDate(context.accountingPeriod.endDateExclusive),
    )) {
      addValidationIssue(issues, "out-of-range", "accountingDate", "Accounting date must fall within the selected period's inclusive-start, exclusive-end range.");
    }
  }

  validateActiveDate(context.accountingDate, context.ledgerBook.effectiveFrom, context.ledgerBook.effectiveToExclusive, "ledgerBook", issues);
  validateActiveDate(context.accountingDate, context.accountingBasis.effectiveFrom, context.accountingBasis.effectiveToExclusive, "accountingBasis", issues);
  validateActiveDate(context.accountingDate, context.fiscalCalendar.effectiveFrom, context.fiscalCalendar.effectiveToExclusive, "fiscalCalendar", issues);

  if (context.dimensions.length > MAX_DIMENSION_ASSIGNMENTS) {
    addValidationIssue(issues, "resource-limit", "dimensions", `An accounting context may contain at most ${MAX_DIMENSION_ASSIGNMENTS} dimension assignments.`);
  }
  const dimensionById = new Map<string, AccountingDimensionDefinition>(dimensionDefinitions.map((definition) => [definition.id, definition] as const));
  const assigned = new Set<string>();
  if (context.dimensions.length <= MAX_DIMENSION_ASSIGNMENTS) context.dimensions.forEach((assignment: AccountingDimensionAssignment, index) => {
    if (!isAccountingIdentifier(assignment.dimensionId)) addValidationIssue(issues, "invalid-format", `dimensions[${index}].dimensionId`, "Dimension identifier is malformed.");
    if (!isNonEmptyString(assignment.valueCode, 64)) addValidationIssue(issues, "required", `dimensions[${index}].valueCode`, "Dimension value code is required and must not exceed 64 characters.");
    if (assigned.has(assignment.dimensionId)) addValidationIssue(issues, "duplicate", `dimensions[${index}].dimensionId`, "A context may assign only one value to each dimension.");
    assigned.add(assignment.dimensionId);
    if (dimensionDefinitions.length > 0) {
      const definition = dimensionById.get(assignment.dimensionId);
      if (definition === undefined) {
        addValidationIssue(issues, "missing-reference", `dimensions[${index}].dimensionId`, "Dimension definition was not supplied to the validator.");
      } else if (definition.allowedValues !== undefined &&
          !definition.allowedValues.some((allowed) => allowed.code === assignment.valueCode)) {
        addValidationIssue(issues, "unsupported-value", `dimensions[${index}].valueCode`, "Dimension value is not allowed by the supplied definition.");
      }
    }
  });

  if (dimensionDefinitions.length > 0) {
    const requiredIds = dimensionDefinitions.filter((definition) => definition.isRequired === true);
    for (const definition of requiredIds) {
      if (!assigned.has(definition.id)) {
        addValidationIssue(issues, "required", "dimensions", `Required controlled dimension ${definition.code} has no assignment.`);
      }
    }
  }
  return Object.freeze(issues);
}

function validateOptionalJurisdiction(
  value: string | undefined,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (value !== undefined && !/^[A-Z]{2}$/.test(value)) {
    addValidationIssue(issues, "invalid-format", path, "Jurisdiction must be an uppercase ISO 3166-1 alpha-2 code.");
  }
}

function validateEffectiveRange(
  start: string,
  end: string | undefined,
  issues: AccountingValidationIssue[],
  startPath = "effectiveFrom",
  endPath = "effectiveToExclusive",
): void {
  if (!isValidAccountingDate(start)) {
    addValidationIssue(issues, "invalid-format", startPath, "Date must be a valid ISO calendar date.");
  }
  if (end !== undefined && !isValidAccountingDate(end)) {
    addValidationIssue(issues, "invalid-format", endPath, "Date must be a valid ISO calendar date.");
  }
  if (isValidAccountingDate(start) && end !== undefined && isValidAccountingDate(end) &&
      !isValidAccountingDateRange(start, end)) {
    addValidationIssue(issues, "out-of-range", endPath, "Exclusive end date must be later than the inclusive start date.");
  }
}

function validateActiveDate(
  accountingDate: string,
  start: string,
  end: string | undefined,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isValidAccountingDate(accountingDate) || !isValidAccountingDate(start) ||
      (end !== undefined && !isValidAccountingDate(end))) return;
  if (compareAccountingDates(parseAccountingDate(accountingDate), parseAccountingDate(start)) < 0 ||
      (end !== undefined && compareAccountingDates(parseAccountingDate(accountingDate), parseAccountingDate(end)) >= 0)) {
    addValidationIssue(issues, "out-of-range", path, "Accounting date falls outside this definition's effective range.");
  }
}

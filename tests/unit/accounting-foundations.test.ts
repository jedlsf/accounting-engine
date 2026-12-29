import { describe, expect, it } from "vitest";
import {
  createAccountingBasisDefinition,
  createAccountingContext,
  createAccountingDimensionDefinition,
  createAccountingIdentifier,
  createFiscalCalendarDefinition,
  createLegalEntityReference,
  createLedgerBookDefinition,
  createAccountingPeriodReference,
  parseAccountingDate,
  parseAccountingInstant,
  validateAccountingContext,
} from "../../src/index.js";
import type {
  AccountingBasisDefinition,
  AccountingContext,
  AccountingDimensionDefinition,
  AccountingPeriodReference,
  FiscalCalendarDefinition,
  LegalEntityReference,
  LedgerBookDefinition,
} from "../../src/index.js";

function audit() {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "tester", kind: "user" as const },
    source: { system: "accounting-engine-tests", type: "fixture", identifier: "phase-1" },
  };
}

function entity(): LegalEntityReference {
  return {
    id: createAccountingIdentifier("entity", "entity:acme-ph"),
    legalName: "Acme Philippines, Inc.",
    jurisdictionCode: "PH",
    audit: audit(),
  };
}

function basis(): AccountingBasisDefinition {
  return {
    id: createAccountingIdentifier("basis", "basis:pfrs"),
    code: "PFRS",
    name: "Philippine Financial Reporting Standards",
    family: "PFRS",
    authority: "Financial and Sustainability Reporting Standards Council",
    version: 1,
    jurisdictionCode: "PH",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    sourceReferences: ["https://example.test/pfrs-source"],
    audit: audit(),
  };
}

function calendar(): FiscalCalendarDefinition {
  return {
    id: createAccountingIdentifier("calendar", "calendar:calendar-year"),
    code: "CAL",
    name: "Calendar Fiscal Year",
    version: 1,
    yearStartMonth: 1,
    yearStartDay: 1,
    periodization: { kind: "monthly" },
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: audit(),
  };
}

function period(): AccountingPeriodReference {
  return {
    id: createAccountingIdentifier("period", "period:2026-01"),
    bookId: createAccountingIdentifier("book", "book:acme-main"),
    fiscalCalendarId: createAccountingIdentifier("calendar", "calendar:calendar-year"),
    fiscalYearLabel: "2026",
    sequence: 1,
    code: "2026-01",
    name: "January 2026",
    startDateInclusive: parseAccountingDate("2026-01-01"),
    endDateExclusive: parseAccountingDate("2026-02-01"),
    kind: "standard",
    version: 1,
    audit: audit(),
  };
}

function book(): LedgerBookDefinition {
  return {
    id: createAccountingIdentifier("book", "book:acme-main"),
    entityId: createAccountingIdentifier("entity", "entity:acme-ph"),
    code: "MAIN",
    name: "Primary Ledger",
    accountingBasisId: createAccountingIdentifier("basis", "basis:pfrs"),
    functionalCurrencyCode: "PHP",
    fiscalCalendarId: createAccountingIdentifier("calendar", "calendar:calendar-year"),
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: audit(),
  };
}

function context(): AccountingContext {
  return {
    id: createAccountingIdentifier("context", "context:2026-01"),
    entity: entity(),
    accountingBasis: basis(),
    ledgerBook: book(),
    fiscalCalendar: calendar(),
    accountingPeriod: period(),
    accountingDate: parseAccountingDate("2026-01-31"),
    dimensions: [],
    audit: audit(),
  };
}

describe("Accounting Foundations", () => {
  it("creates a fully resolved immutable accounting context", () => {
    const input = context();
    const result = createAccountingContext(input);

    expect(result.ledgerBook.functionalCurrencyCode).toBe("PHP");
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.ledgerBook)).toBe(true);
    expect(Object.isFrozen(result.accountingPeriod)).toBe(true);
    expect(Object.isFrozen(input)).toBe(false);
  });

  it("rejects an accounting date at the exclusive end of a period", () => {
    const issues = validateAccountingContext({
      ...context(),
      accountingDate: parseAccountingDate("2026-02-01"),
    });

    expect(issues.some((issue) => issue.path === "accountingDate")).toBe(true);
  });

  it("rejects cross-entity and cross-book context references", () => {
    const mismatchedBook = {
      ...book(),
      entityId: createAccountingIdentifier("entity", "entity:other"),
    };
    const issues = validateAccountingContext({
      ...context(),
      ledgerBook: mismatchedBook,
    });

    expect(issues.some((issue) => issue.path === "ledgerBook.entityId")).toBe(true);
  });

  it("validates functional currency against MajikMoney's public registry", () => {
    const invalidBook = {
      ...book(),
      functionalCurrencyCode: "ZZZ",
    } as LedgerBookDefinition;

    expect(() => createLedgerBookDefinition(invalidBook)).toThrow();
  });

  it("requires marked dimensions and rejects values outside a controlled list", () => {
    const costCenter: AccountingDimensionDefinition = createAccountingDimensionDefinition({
      id: createAccountingIdentifier("dimension", "dimension:cost-center"),
      code: "COST_CENTER",
      name: "Cost Center",
      isRequired: true,
      allowedValues: [{ code: "OPS", label: "Operations" }],
      version: 1,
      audit: audit(),
    });
    const missing = validateAccountingContext(context(), [costCenter]);
    expect(missing.some((issue) => issue.path === "dimensions" && issue.code === "required")).toBe(true);

    const invalidValue: AccountingContext = {
      ...context(),
      dimensions: [{
        dimensionId: costCenter.id,
        valueCode: "UNKNOWN",
      }],
    };
    const invalid = validateAccountingContext(invalidValue, [costCenter]);
    expect(invalid.some((issue) => issue.path === "dimensions[0].valueCode")).toBe(true);
  });

  it("validates and freezes versioned foundation definitions", () => {
    expect(Object.isFrozen(createLegalEntityReference(entity()))).toBe(true);
    expect(Object.isFrozen(createAccountingBasisDefinition(basis()))).toBe(true);
    expect(Object.isFrozen(createFiscalCalendarDefinition(calendar()))).toBe(true);
    expect(Object.isFrozen(createAccountingPeriodReference(period()))).toBe(true);
  });
});

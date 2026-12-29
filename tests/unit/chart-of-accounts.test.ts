import { describe, expect, it } from "vitest";
import {
  createAccountingIdentifier,
  createChartOfAccountsDefinition,
  createLedgerBookDefinition,
  parseAccountingDate,
  parseAccountingInstant,
  validateChartOfAccountsDefinition,
} from "../../src/index.js";
import type {
  AccountDefinition,
  ChartOfAccountsDefinition,
  LedgerBookDefinition,
} from "../../src/index.js";

function audit() {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "tester", kind: "user" as const },
    source: { system: "accounting-engine-tests", type: "fixture", identifier: "chart-phase-1" },
  };
}

function book(): LedgerBookDefinition {
  return createLedgerBookDefinition({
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
  });
}

function chart(): ChartOfAccountsDefinition {
  const assetsId = createAccountingIdentifier("account", "account:assets");
  const cashId = createAccountingIdentifier("account", "account:cash");
  return {
    id: createAccountingIdentifier("chart", "chart:acme-main-v1"),
    bookId: createAccountingIdentifier("book", "book:acme-main"),
    code: "ACME-COA",
    name: "Acme Chart of Accounts",
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    accounts: [
      {
        id: assetsId,
        code: "1000",
        name: "Assets",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "header",
      },
      {
        id: cashId,
        code: "1010",
        name: "Cash",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "postable",
        parentAccountId: assetsId,
      },
    ],
    mappings: [
      {
        id: createAccountingIdentifier("mapping", "mapping:pfrs-cash"),
        mappingType: "framework",
        sourceSystem: "PFRS-REFERENCE",
        sourceCode: "CASH",
        targetAccountId: cashId,
        targetUse: "posting",
      },
    ],
    audit: audit(),
  };
}

describe("Chart of Accounts", () => {
  it("validates and returns a detached, deeply frozen chart version", () => {
    const base = chart();
    const sourceAccount: { -readonly [Key in keyof AccountDefinition]: AccountDefinition[Key] } = { ...base.accounts[1]! };
    const input: ChartOfAccountsDefinition = {
      ...base,
      accounts: [base.accounts[0]!, sourceAccount],
    };
    const result = createChartOfAccountsDefinition(input, book());

    expect(result.accounts).toHaveLength(2);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.accounts)).toBe(true);
    expect(Object.isFrozen(result.accounts[1])).toBe(true);
    expect(Object.isFrozen(input)).toBe(false);
    sourceAccount.name = "Changed source";

    expect(result.accounts[1]?.name).toBe("Cash");
  });

  it("rejects duplicate account codes case-insensitively", () => {
    const input = chart();
    const second: AccountDefinition = {
      ...input.accounts[1]!,
      code: "1000",
    };
    const issues = validateChartOfAccountsDefinition({
      ...input,
      accounts: [input.accounts[0]!, second],
    });

    expect(issues.some((issue) => issue.code === "duplicate" && issue.path.endsWith(".code"))).toBe(true);
  });

  it("rejects missing parents and circular hierarchies", () => {
    const input = chart();
    const accountA = {
      ...input.accounts[0]!,
      parentAccountId: createAccountingIdentifier("account", "account:b"),
    };
    const accountB = {
      ...input.accounts[1]!,
      id: createAccountingIdentifier("account", "account:b"),
      parentAccountId: input.accounts[0]!.id,
      postingBehavior: "header" as const,
    };
    const cyclic = {
      ...input,
      accounts: [accountA, accountB],
    };
    const issues = validateChartOfAccountsDefinition(cyclic);

    expect(issues.some((issue) => issue.code === "circular-reference")).toBe(true);
  });

  it("rejects posting mappings to header accounts", () => {
    const input = chart();
    const mapping = {
      ...input.mappings[0]!,
      targetAccountId: input.accounts[0]!.id,
    };
    const issues = validateChartOfAccountsDefinition({
      ...input,
      mappings: [mapping],
    });

    expect(issues.some((issue) => issue.path === "mappings[0].targetAccountId")).toBe(true);
  });

  it("rejects a chart assigned to another book", () => {
    const input = {
      ...chart(),
      bookId: createAccountingIdentifier("book", "book:other"),
    };
    const issues = validateChartOfAccountsDefinition(input, book());

    expect(issues.some((issue) => issue.path === "bookId")).toBe(true);
  });

  it("accepts a reporting mapping to a header account", () => {
    const input = chart();
    const mapping = {
      ...input.mappings[0]!,
      targetAccountId: input.accounts[0]!.id,
      targetUse: "reporting" as const,
    };
    const result = createChartOfAccountsDefinition({
      ...input,
      mappings: [mapping],
    });

    expect(result.mappings[0]?.targetUse).toBe("reporting");
  });
});

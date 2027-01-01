import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import {
  ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPeriodReference,
  createAccountingPolicyReference,
  createChartOfAccountsDefinition,
  createFinancialStatementMappingSet,
  parseAccountingDate,
  parseAccountingInstant,
  projectFinancialStatements,
  resolveAccountingFrameworkProfile,
  FinancialStatementValidationError,
} from "../../src/index.js";
import { phase3Audit, phase3Fixture } from "./phase3-fixtures.js";
import type { AccountId } from "../../src/core/domains/chart-of-accounts/types.js";
import type {
  AccountingContext,
  ChartOfAccountsDefinition,
  FinancialStatementMappingSet,
  FinancialStatementPeriodInput,
  TrialBalance,
  TrialBalanceRow,
} from "../../src/index.js";

function makeReportingContext(periodId = "period:2026-12"): AccountingContext {
  return phase3Fixture({
    id: periodId,
    start: periodId.endsWith("11") ? "2026-11-01" : "2026-12-01",
    end: periodId.endsWith("11") ? "2026-12-01" : "2027-01-01",
    date: periodId.endsWith("11") ? "2026-11-30" : "2026-12-30",
  }).context;
}

function makeReportingChart(context: AccountingContext, chartCode = "REPORTING-COA"): {
  readonly chart: ChartOfAccountsDefinition;
  readonly accounts: {
    readonly cash: AccountId;
    readonly payable: AccountId;
    readonly capital: AccountId;
    readonly revenue: AccountId;
    readonly expense: AccountId;
  };
} {
  const accounts = {
    cash: createAccountingIdentifier("account", chartCode + ":cash"),
    payable: createAccountingIdentifier("account", chartCode + ":payable"),
    capital: createAccountingIdentifier("account", chartCode + ":capital"),
    revenue: createAccountingIdentifier("account", chartCode + ":revenue"),
    expense: createAccountingIdentifier("account", chartCode + ":expense"),
  };
  const chart = createChartOfAccountsDefinition({
    id: createAccountingIdentifier("chart", chartCode + ":v1"),
    bookId: context.ledgerBook.id,
    code: chartCode,
    name: "Financial reporting chart",
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    accounts: [
      { id: accounts.cash, code: "1000", name: "Cash", accountType: "asset", normalBalance: "debit", postingBehavior: "postable" },
      { id: accounts.payable, code: "2000", name: "Trade payables", accountType: "liability", normalBalance: "credit", postingBehavior: "postable" },
      { id: accounts.capital, code: "3000", name: "Share capital", accountType: "equity", normalBalance: "credit", postingBehavior: "postable" },
      { id: accounts.revenue, code: "4000", name: "Sales", accountType: "revenue", normalBalance: "credit", postingBehavior: "postable" },
      { id: accounts.expense, code: "5000", name: "Operating expense", accountType: "expense", normalBalance: "debit", postingBehavior: "postable" },
    ],
    mappings: [],
    audit: phase3Audit("reporting-chart"),
  }, context.ledgerBook);
  return { chart, accounts };
}

function money(value: string): MajikMoney {
  return MajikMoney.fromMinor(value, "PHP");
}

function makeRow(
  accountId: AccountId,
  input: {
    readonly accountCode: string;
    readonly accountName: string;
    readonly accountType: TrialBalanceRow["accountType"];
    readonly normalBalance: TrialBalanceRow["normalBalance"];
    readonly openingDebit?: string;
    readonly openingCredit?: string;
    readonly periodDebit?: string;
    readonly periodCredit?: string;
  },
): TrialBalanceRow {
  const openingNet = BigInt(input.openingDebit ?? "0") - BigInt(input.openingCredit ?? "0");
  const periodNet = BigInt(input.periodDebit ?? "0") - BigInt(input.periodCredit ?? "0");
  const endingNet = openingNet + periodNet;
  return {
    accountId,
    accountCode: input.accountCode,
    accountName: input.accountName,
    accountType: input.accountType,
    normalBalance: input.normalBalance,
    dimensions: [],
    openingDebitBalance: money(openingNet > 0n ? openingNet.toString() : "0"),
    openingCreditBalance: money(openingNet < 0n ? (-openingNet).toString() : "0"),
    periodDebitMovements: money(input.periodDebit ?? "0"),
    periodCreditMovements: money(input.periodCredit ?? "0"),
    debitBalance: money(endingNet > 0n ? endingNet.toString() : "0"),
    creditBalance: money(endingNet < 0n ? (-endingNet).toString() : "0"),
    netBalanceMinorUnits: endingNet.toString(),
  };
}

function makeTrialBalance(
  context: AccountingContext,
  chart: ChartOfAccountsDefinition,
  overrides: Partial<TrialBalance> = {},
): TrialBalance {
  const cash = chart.accounts.find((account) => account.code === "1000");
  const payable = chart.accounts.find((account) => account.code === "2000");
  const capital = chart.accounts.find((account) => account.code === "3000");
  const revenue = chart.accounts.find((account) => account.code === "4000");
  const expense = chart.accounts.find((account) => account.code === "5000");
  if (!cash || !payable || !capital || !revenue || !expense) throw new Error("Reporting chart is incomplete.");
  const rows = [
    makeRow(cash.id, { accountCode: "1000", accountName: cash.name, accountType: "asset", normalBalance: "debit", openingDebit: "10000", periodDebit: "2000", periodCredit: "1000" }),
    makeRow(payable.id, { accountCode: "2000", accountName: payable.name, accountType: "liability", normalBalance: "credit", openingCredit: "2000", periodDebit: "500" }),
    makeRow(capital.id, { accountCode: "3000", accountName: capital.name, accountType: "equity", normalBalance: "credit", openingCredit: "8000", periodDebit: "1800" }),
    makeRow(revenue.id, { accountCode: "4000", accountName: revenue.name, accountType: "revenue", normalBalance: "credit", periodCredit: "4000" }),
    makeRow(expense.id, { accountCode: "5000", accountName: expense.name, accountType: "expense", normalBalance: "debit", periodDebit: "700" }),
  ];
  return {
    bookId: context.ledgerBook.id,
    accountingPeriodId: context.accountingPeriod.id,
    periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
    periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
    asOfDate: context.accountingDate,
    stage: "adjusted",
    currencyCode: "PHP",
    rows,
    totalDebitBalance: money("11700"),
    totalCreditBalance: money("11700"),
    balanced: true,
    includedPostingCount: 8,
    queryScope: {
      accountFilterApplied: false,
      dimensionFilterCount: 0,
      groupByDimensionIds: [],
      includeZeroBalances: false,
    },
    ...overrides,
  };
}

function makeApprovedPolicy(context: AccountingContext) {
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:revenue:recognition"),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "recognition",
    subjectCode: "revenue",
    title: "Revenue recognition",
    policySource: { system: "policy-library", type: "policy", identifier: "POL-REV-001" },
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: phase3Audit("reporting-policy"),
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T10:16:00+08:00"),
    approvedBy: { id: "controller", kind: "user" },
    reason: "Approved for the reporting period.",
  });
}

function makeMappingSet(
  context: AccountingContext,
  chart: ChartOfAccountsDefinition,
  accounts: ReturnType<typeof makeReportingChart>["accounts"],
): FinancialStatementMappingSet {
  const lineIds = {
    cash: createAccountingIdentifier("financial-statement-line", "line:sfp-cash"),
    payable: createAccountingIdentifier("financial-statement-line", "line:sfp-payable"),
    capital: createAccountingIdentifier("financial-statement-line", "line:sfp-capital"),
    revenue: createAccountingIdentifier("financial-statement-line", "line:income-revenue"),
    expense: createAccountingIdentifier("financial-statement-line", "line:income-expense"),
    profit: createAccountingIdentifier("financial-statement-line", "line:income-profit"),
    equityOpening: createAccountingIdentifier("financial-statement-line", "line:equity-opening"),
    equityMovement: createAccountingIdentifier("financial-statement-line", "line:equity-movement"),
    equityClosing: createAccountingIdentifier("financial-statement-line", "line:equity-closing"),
    cashOpening: createAccountingIdentifier("financial-statement-line", "line:cash-opening"),
    cashOperating: createAccountingIdentifier("financial-statement-line", "line:cash-operating"),
    cashClosing: createAccountingIdentifier("financial-statement-line", "line:cash-closing"),
  };
  return createFinancialStatementMappingSet({
    id: createAccountingIdentifier("financial-statement-mapping", "mapping:reporting-v1"),
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    name: "General purpose reporting map",
    version: 1,
    lines: [
      { id: lineIds.cash, statementType: "statement-of-financial-position", code: "cash", label: "Cash and cash equivalents", kind: "detail", displayOrder: 10 },
      { id: lineIds.payable, statementType: "statement-of-financial-position", code: "payables", label: "Trade payables", kind: "detail", displayOrder: 20 },
      { id: lineIds.capital, statementType: "statement-of-financial-position", code: "capital", label: "Share capital", kind: "detail", displayOrder: 30 },
      { id: lineIds.revenue, statementType: "income-statement", code: "revenue", label: "Revenue", kind: "detail", displayOrder: 10, parentLineId: lineIds.profit },
      { id: lineIds.expense, statementType: "income-statement", code: "expenses", label: "Expenses", kind: "detail", displayOrder: 20, parentLineId: lineIds.profit },
      { id: lineIds.profit, statementType: "income-statement", code: "profit", label: "Profit or loss", kind: "total", displayOrder: 30 },
      { id: lineIds.equityOpening, statementType: "statement-of-changes-in-equity", code: "opening", label: "Opening equity", kind: "detail", displayOrder: 10 },
      { id: lineIds.equityMovement, statementType: "statement-of-changes-in-equity", code: "movement", label: "Owner distributions", kind: "detail", displayOrder: 20 },
      { id: lineIds.equityClosing, statementType: "statement-of-changes-in-equity", code: "closing", label: "Closing equity", kind: "detail", displayOrder: 30 },
      { id: lineIds.cashOpening, statementType: "cash-flow-statement", code: "opening-cash", label: "Cash at beginning of period", kind: "detail", displayOrder: 10, cashFlowRole: "opening-cash" },
      { id: lineIds.cashOperating, statementType: "cash-flow-statement", code: "operating-cash", label: "Net operating cash flows", kind: "detail", displayOrder: 20, cashFlowRole: "operating" },
      { id: lineIds.cashClosing, statementType: "cash-flow-statement", code: "closing-cash", label: "Cash at end of period", kind: "detail", displayOrder: 30, cashFlowRole: "closing-cash" },
    ],
    accountMappings: [
      { chartOfAccountsId: chart.id, accountId: accounts.cash, lineId: lineIds.cash, amountBasis: "ending-balance", positiveSide: "debit" },
      { chartOfAccountsId: chart.id, accountId: accounts.payable, lineId: lineIds.payable, amountBasis: "ending-balance", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.capital, lineId: lineIds.capital, amountBasis: "ending-balance", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.revenue, lineId: lineIds.revenue, amountBasis: "period-movement", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.expense, lineId: lineIds.expense, amountBasis: "period-movement", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.capital, lineId: lineIds.equityOpening, amountBasis: "opening-balance", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.capital, lineId: lineIds.equityMovement, amountBasis: "period-movement", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.capital, lineId: lineIds.equityClosing, amountBasis: "ending-balance", positiveSide: "credit" },
      { chartOfAccountsId: chart.id, accountId: accounts.cash, lineId: lineIds.cashOpening, amountBasis: "opening-balance", positiveSide: "debit" },
      { chartOfAccountsId: chart.id, accountId: accounts.cash, lineId: lineIds.cashClosing, amountBasis: "ending-balance", positiveSide: "debit" },
    ],
    excludedAccounts: [],
    reconciliationRules: [{
      id: "equity-roll-forward",
      name: "Opening equity plus movement equals closing equity",
      statementType: "statement-of-changes-in-equity",
      leftLineIds: [lineIds.equityOpening, lineIds.equityMovement],
      rightLineIds: [lineIds.equityClosing],
    }],
    audit: phase3Audit("statement-mapping"),
  });
}

function makePeriodInput(
  context: AccountingContext,
  chart: ChartOfAccountsDefinition,
  trialBalance: TrialBalance,
): FinancialStatementPeriodInput {
  const frameworkProfile = ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.find((profile) => profile.code === "PH-PFRS-AS");
  if (frameworkProfile === undefined) throw new Error("Expected the Philippine PFRS Accounting Standards profile.");
  const frameworkSelection = resolveAccountingFrameworkProfile(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG, {
    profileId: frameworkProfile.id,
    profileVersion: frameworkProfile.version,
    accountingBasis: context.accountingBasis,
    entityJurisdictionCode: context.entity.jurisdictionCode,
    reportingPeriodStartDate: context.accountingPeriod.startDateInclusive,
    reportingPeriodEndDateExclusive: context.accountingPeriod.endDateExclusive,
    standardDateAttestation: {
      system: "accounting-professional-review",
      type: "standard-effective-date-review",
      identifier: "PFRS-period-effective-date-review",
    },
  });
  return {
    label: "FY2026 December",
    context,
    frameworkSelection,
    chart,
    trialBalance,
    cashFlowMovements: [
      {
        id: createAccountingIdentifier("financial-statement-movement", "movement:cash-in"),
        lineId: createAccountingIdentifier("financial-statement-line", "line:cash-operating"),
        direction: "inflow",
        amount: money("2000"),
        source: { system: "cash-ledger", type: "receipt", identifier: "receipt-1" },
      },
      {
        id: createAccountingIdentifier("financial-statement-movement", "movement:cash-out"),
        lineId: createAccountingIdentifier("financial-statement-line", "line:cash-operating"),
        direction: "outflow",
        amount: money("1000"),
        source: { system: "cash-ledger", type: "payment", identifier: "payment-1" },
      },
    ],
    notes: [{
      id: createAccountingIdentifier("financial-statement-note", "note:revenue"),
      number: "1",
      title: "Revenue recognition policy",
      source: { system: "disclosure-store", type: "note-content", identifier: "note-revenue-1" },
      relatedLineIds: [createAccountingIdentifier("financial-statement-line", "line:income-revenue")],
      policyReferenceIds: [createAccountingIdentifier("accounting-policy", "policy:revenue:recognition")],
    }],
    policyReferences: [makeApprovedPolicy(context)],
  };
}

describe("Financial Reporting", () => {
  it("projects the four financial statements with explicit sign and source mappings", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const trialBalance = makeTrialBalance(context, chart);
    const mappingSet = makeMappingSet(context, chart, accounts);
    const projection = projectFinancialStatements({
      mappingSet,
      periods: [makePeriodInput(context, chart, trialBalance)],
    });
    const column = projection.columns[0];
    if (!column) throw new Error("Expected a statement period column.");

    const income = column.statements.find((statement) => statement.statementType === "income-statement");
    const profit = income?.lines.find((line) => line.code === "profit");
    const revenue = income?.lines.find((line) => line.code === "revenue");
    const expense = income?.lines.find((line) => line.code === "expenses");
    expect(revenue?.amount?.signedMinorUnits).toBe("4000");
    expect(expense?.amount?.signedMinorUnits).toBe("-700");
    expect(profit?.amount?.signedMinorUnits).toBe("3300");
    expect(profit?.sourceAccounts).toHaveLength(0);
    expect(projection.mappingSetVersion).toBe(1);
    expect(projection.columns[0]?.frameworkSelection.profile.code).toBe("PH-PFRS-AS");
    expect(projection.columns[0]?.frameworkSelection.profile.version).toBe(1);
    expect(projection.columns[0]?.frameworkSelection.accountingBasis.version).toBe(context.accountingBasis.version);
    expect(projection.entityId).toBe(context.entity.id);
    expect(column.trialBalanceSource.includedPostingCount).toBe(8);
    expect(column.trialBalanceSource.periodStartDateInclusive).toBe(context.accountingPeriod.startDateInclusive);
    expect(column.notes).toHaveLength(1);
    expect(column.excludedAccounts).toHaveLength(0);
    expect(column.policyReferences).toHaveLength(1);
  });

  it("reconciles explicit cash-flow movements to opening and closing cash balances", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const projection = projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [makePeriodInput(context, chart, makeTrialBalance(context, chart))],
    });
    const statement = projection.columns[0]?.statements.find((item) => item.statementType === "cash-flow-statement");

    expect(statement?.reconciliations).toContainEqual(expect.objectContaining({
      rule: "cash-flow",
      leftSignedMinorUnits: "11000",
      rightSignedMinorUnits: "11000",
      reconciled: true,
    }));
  });


  it("rejects a framework selection whose captured period does not match the report period", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const period = makePeriodInput(context, chart, makeTrialBalance(context, chart));
    const inconsistentPeriod: FinancialStatementPeriodInput = {
      ...period,
      frameworkSelection: {
        ...period.frameworkSelection,
        reportingPeriodStartDate: parseAccountingDate("2025-01-01"),
      },
    };

    expect(() => projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [inconsistentPeriod],
    })).toThrow(FinancialStatementValidationError);
  });

  it("rejects account-filtered Trial Balance input instead of emitting a partial report", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const trialBalance = makeTrialBalance(context, chart, {
      queryScope: {
        accountFilterApplied: true,
        dimensionFilterCount: 0,
        groupByDimensionIds: [],
        includeZeroBalances: false,
      },
    });

    expect(() => projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [makePeriodInput(context, chart, trialBalance)],
    })).toThrow(FinancialStatementValidationError);
  });

  it("aggregates multiple dimension-grouped rows for one account exactly once", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const base = makeTrialBalance(context, chart);
    const cash = base.rows.find((row) => row.accountId === accounts.cash);
    if (!cash) throw new Error("Expected cash Trial Balance row.");
    const groupedRows = [
      { ...cash, dimensions: [{ dimensionId: createAccountingIdentifier("dimension", "dimension:department"), valueCode: "A" }], debitBalance: money("6000"), netBalanceMinorUnits: "6000" },
      { ...cash, dimensions: [{ dimensionId: createAccountingIdentifier("dimension", "dimension:department"), valueCode: "B" }], debitBalance: money("5000"), netBalanceMinorUnits: "5000" },
    ];
    const trialBalance = makeTrialBalance(context, chart, {
      rows: base.rows.map((row) => row.accountId === accounts.cash ? groupedRows : [row]).flat(),
      queryScope: {
        accountFilterApplied: false,
        dimensionFilterCount: 0,
        groupByDimensionIds: [createAccountingIdentifier("dimension", "dimension:department")],
        includeZeroBalances: false,
      },
    });
    const projection = projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [makePeriodInput(context, chart, trialBalance)],
    });
    const cashLine = projection.columns[0]?.statements.find((item) => item.statementType === "statement-of-financial-position")
      ?.lines.find((line) => line.code === "cash");

    expect(cashLine?.amount?.signedMinorUnits).toBe("11000");
  });

  it("rejects a comparative period with a different ledger book", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const differentBook = {
      ...context,
      ledgerBook: { ...context.ledgerBook, id: createAccountingIdentifier("book", "book:other") },
    } as AccountingContext;

    expect(() => projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [
        makePeriodInput(context, chart, makeTrialBalance(context, chart)),
        makePeriodInput(differentBook, chart, makeTrialBalance(differentBook, chart)),
      ],
    })).toThrow(FinancialStatementValidationError);
  });
  it("rejects dimension-filtered Trial Balance input instead of emitting a partial report", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const trialBalance = makeTrialBalance(context, chart, {
      queryScope: {
        accountFilterApplied: false,
        dimensionFilterCount: 1,
        groupByDimensionIds: [],
        includeZeroBalances: false,
      },
    });

    expect(() => projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [makePeriodInput(context, chart, trialBalance)],
    })).toThrow(FinancialStatementValidationError);
  });

  it("requires every postable chart account to be mapped or explicitly excluded", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const completeMapping = makeMappingSet(context, chart, accounts);
    const incompleteMapping = createFinancialStatementMappingSet({
      ...completeMapping,
      accountMappings: completeMapping.accountMappings.filter((mapping) => mapping.accountId !== accounts.expense),
    });

    expect(() => projectFinancialStatements({
      mappingSet: incompleteMapping,
      periods: [makePeriodInput(context, chart, makeTrialBalance(context, chart))],
    })).toThrow(FinancialStatementValidationError);
  });

  it("retains exact statement amounts above Number.MAX_SAFE_INTEGER", () => {
    const context = makeReportingContext();
    const { chart, accounts } = makeReportingChart(context);
    const base = makeTrialBalance(context, chart);
    const large = "9007199254740993123456789";
    const delta = BigInt(large) - 4_000n;
    const cash = base.rows.find((row) => row.accountId === accounts.cash);
    const revenue = base.rows.find((row) => row.accountId === accounts.revenue);
    if (!cash || !revenue) throw new Error("Expected cash and revenue rows.");

    const rows = base.rows.map((row) => {
      if (row.accountId === accounts.cash) {
        return {
          ...row,
          periodDebitMovements: money((row.periodDebitMovements.toMinorBigInt() + delta).toString()),
          debitBalance: money((row.debitBalance.toMinorBigInt() + delta).toString()),
          netBalanceMinorUnits: (BigInt(row.netBalanceMinorUnits) + delta).toString(),
        };
      }
      if (row.accountId === accounts.revenue) {
        return {
          ...row,
          periodCreditMovements: money(large),
          creditBalance: money(large),
          netBalanceMinorUnits: (-BigInt(large)).toString(),
        };
      }
      return row;
    });
    const revisedTotal = base.totalDebitBalance.toMinorBigInt() + delta;
    const trialBalance = makeTrialBalance(context, chart, {
      rows,
      totalDebitBalance: money(revisedTotal.toString()),
      totalCreditBalance: money(revisedTotal.toString()),
      balanced: true,
    });
    const projection = projectFinancialStatements({
      mappingSet: makeMappingSet(context, chart, accounts),
      periods: [makePeriodInput(context, chart, trialBalance)],
    });
    const income = projection.columns[0]?.statements.find((statement) => statement.statementType === "income-statement");
    const revenueLine = income?.lines.find((line) => line.code === "revenue");

    expect(revenueLine?.amount?.signedMinorUnits).toBe(large);
  });

});

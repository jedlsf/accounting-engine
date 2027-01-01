import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import type { AccountingSourceReference } from "../../src/core/common/audit.js";
import {
  createMISReport,
  MISReportingValidationError,
  validateMISReportInput,
} from "../../src/core/domains/mis-reporting/index.js";
import { MIS_REPORTING_LIMITS } from "../../src/core/domains/mis-reporting/types.js";
import type { MISReportInput } from "../../src/core/domains/mis-reporting/types.js";
import type { AccountingActualsSnapshot } from "../../src/core/domains/accounting-actuals/types.js";

const entityId = createAccountingIdentifier("entity", "entity:mis");
const bookId = createAccountingIdentifier("book", "book:mis");
const basisId = createAccountingIdentifier("basis", "basis:mis");
const periodId = createAccountingIdentifier("period", "period:2026");
const chartId = createAccountingIdentifier("chart", "chart:mis:v1");

const source = (identifier: string): AccountingSourceReference => ({
  system: "external-mis-source",
  type: "snapshot",
  identifier,
  version: "v1",
});

function financialActuals(): AccountingActualsSnapshot {
  const trialBalance = Object.freeze({
    bookId,
    accountingPeriodId: periodId,
    periodStartDateInclusive: parseAccountingDate("2026-01-01"),
    periodEndDateExclusive: parseAccountingDate("2027-01-01"),
    asOfDate: parseAccountingDate("2026-12-31"),
    stage: "adjusted" as const,
    currencyCode: "PHP",
    rows: Object.freeze([]),
    totalDebitBalance: MajikMoney.fromMinor("0", "PHP"),
    totalCreditBalance: MajikMoney.fromMinor("0", "PHP"),
    balanced: true,
    includedPostingCount: 0,
    queryScope: Object.freeze({
      accountFilterApplied: false,
      dimensionFilterCount: 0,
      groupByDimensionIds: Object.freeze([]),
      includeZeroBalances: true,
    }),
  });
  return Object.freeze({
    entityId,
    bookId,
    accountingBasisId: basisId,
    accountingPeriodId: periodId,
    periodStartDateInclusive: parseAccountingDate("2026-01-01"),
    periodEndDateExclusive: parseAccountingDate("2027-01-01"),
    asOfDate: parseAccountingDate("2026-12-31"),
    stage: "adjusted",
    chartOfAccounts: Object.freeze({ id: chartId, version: 1 }),
    trialBalance,
    postings: Object.freeze([]),
    sourceHistoryRevision: 0,
    projectionRevision: 0,
    sourceHistoryFingerprint: "source-history-fingerprint",
    complete: true,
    reconciliationStatus: "reconciled",
  });
}

function reportInput(): MISReportInput {
  return {
    id: createAccountingIdentifier("mis-report", "mis:2026"),
    version: 1,
    financialActuals: financialActuals(),
    externalSeries: [
      {
        id: createAccountingIdentifier("mis-series", "series:production"),
        kind: "operational-kpi",
        name: "Units delivered",
        owner: "Operations System",
        sourceRevision: "snapshot-2027-01-01",
        source: source("series:production"),
        metrics: [{
          id: createAccountingIdentifier("mis-metric", "metric:units"),
          label: "Units delivered",
          date: parseAccountingDate("2026-12-31"),
          value: { kind: "quantity", value: "152.5", unit: "units" },
          source: source("metric:units"),
        }],
      },
      {
        id: createAccountingIdentifier("mis-series", "series:budget"),
        kind: "budget",
        name: "Approved operating plan",
        owner: "Budget Engine",
        sourceRevision: "budget-v3",
        source: source("series:budget"),
        metrics: [{
          id: createAccountingIdentifier("mis-metric", "metric:budget"),
          label: "Planned revenue",
          date: parseAccountingDate("2026-12-31"),
          value: { kind: "money", amount: MajikMoney.fromMinor("120000", "PHP") },
          source: source("metric:budget"),
        }],
      },
    ],
    audit: {
      createdAt: parseAccountingInstant("2027-01-03T10:00:00Z"),
      createdBy: { id: "mis-service", kind: "service" },
      source: source("report:mis:2026"),
    },
  };
}

describe("MIS Reporting composition", () => {
  it("keeps financial actuals, operational KPIs, and budget values distinctly sourced", () => {
    const input = reportInput();
    const report = createMISReport(input);

    expect(report.financialActuals).toBe(input.financialActuals);
    expect(report.summary).toEqual({
      financialActualSnapshotCount: 1,
      operationalKpiSeriesCount: 1,
      budgetSeriesCount: 1,
      commitmentSeriesCount: 0,
      forecastSeriesCount: 0,
      scenarioSeriesCount: 0,
      externalMetricCount: 2,
    });
    expect(report.externalSeries[0]?.kind).toBe("operational-kpi");
    expect(report.externalSeries[1]?.kind).toBe("budget");
    expect(report.externalSeries).not.toBe(input.externalSeries);
    expect(Object.isFrozen(report.externalSeries[1]?.metrics[0]?.value)).toBe(true);
    const value = report.externalSeries[1]?.metrics[0]?.value;
    expect(value?.kind === "money" ? value.amount.toMinorString() : "").toBe("120000");
  });

  it("rejects metrics outside their linked period and monetary currency mismatch", () => {
    const input = reportInput();
    const invalid: MISReportInput = {
      ...input,
      externalSeries: input.externalSeries.map((series) => ({
        ...series,
        metrics: series.metrics.map((metric) => ({
          ...metric,
          date: parseAccountingDate("2027-01-01"),
          value: metric.value.kind === "money"
            ? { kind: "money", amount: MajikMoney.fromMinor("1", "USD") }
            : metric.value,
        })),
      })),
    };

    const issuePaths = validateMISReportInput(invalid).map((issue) => issue.path);
    expect(issuePaths).toContain("externalSeries[0].metrics[0].date");
    expect(issuePaths).toContain("externalSeries[1].metrics[0].value.amount");
    expect(() => createMISReport(invalid)).toThrow(MISReportingValidationError);
  });

  it("reports malformed nested source data without throwing during validation", () => {
    const invalid = {
      ...reportInput(),
      externalSeries: [
        null,
        {
          ...reportInput().externalSeries[0],
          metrics: [null],
        },
      ],
    } as unknown as MISReportInput;

    expect(() => validateMISReportInput(invalid)).not.toThrow();
    const issuePaths = validateMISReportInput(invalid).map((issue) => issue.path);
    expect(issuePaths).toContain("externalSeries[0]");
    expect(issuePaths).toContain("externalSeries[1].metrics[0]");
    expect(() => createMISReport(invalid)).toThrow(MISReportingValidationError);
  });

  it("accepts the canonical source-history payload produced by Accounting Actuals", () => {
    const input = reportInput();
    const financialActuals = Object.freeze({
      ...input.financialActuals,
      sourceHistoryFingerprint: "canonical-journal-history:".padEnd(257, "x"),
    });
    expect(financialActuals.sourceHistoryFingerprint.length).toBeGreaterThan(256);
    expect(financialActuals.sourceHistoryFingerprint.length)
      .toBeLessThanOrEqual(MIS_REPORTING_LIMITS.maxSourceHistoryFingerprintLength);
    expect(validateMISReportInput({
      ...input,
      financialActuals,
    })).toEqual([]);
  });

  it("rejects an invalid actuals stage and inconsistent Trial Balance totals", () => {
    const input = reportInput();
    const actuals = input.financialActuals;
    const invalidActuals = Object.freeze({
      ...actuals,
      stage: "unsupported",
      trialBalance: Object.freeze({
        ...actuals.trialBalance,
        stage: "unsupported",
        totalDebitBalance: MajikMoney.fromMinor("1", "PHP"),
      }),
    }) as unknown as AccountingActualsSnapshot;

    const issuePaths = validateMISReportInput({
      ...input,
      financialActuals: invalidActuals,
    }).map((issue) => issue.path);
    expect(issuePaths).toContain("financialActuals.trialBalance");
    expect(issuePaths).toContain("financialActuals.trialBalance.balanced");
  });
});

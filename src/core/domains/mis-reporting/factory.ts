import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { MISReportingValidationError } from "./errors.js";
import type {
  MISExternalSeries,
  MISMetric,
  MISMetricValue,
  MISReport,
  MISReportInput,
  MISReportSummary,
} from "./types.js";
import { validateMISReportInput } from "./validation.js";

/**
 * Composes frozen financial statement actuals with externally sourced MIS series.
 *
 * This function preserves source categories and values; it does not calculate
 * budgets, commitments, forecasts, scenarios, or operational KPIs.
 *
 * @param input Complete Accounting Actuals snapshot, external series, and report provenance.
 * @returns Immutable MIS composition with separate counts for each external category.
 * @throws MISReportingValidationError When source scope, series, currency, dates, or bounds are invalid.
 */
export function createMISReport(input: MISReportInput): MISReport {
  const issues = validateMISReportInput(input);
  if (issues.length > 0) throw new MISReportingValidationError(issues);

  const externalSeries = Object.freeze(input.externalSeries.map(cloneSeries));
  const summary: MISReportSummary = Object.freeze({
    financialActualSnapshotCount: 1,
    operationalKpiSeriesCount: countSeries(externalSeries, "operational-kpi"),
    budgetSeriesCount: countSeries(externalSeries, "budget"),
    commitmentSeriesCount: countSeries(externalSeries, "commitment"),
    forecastSeriesCount: countSeries(externalSeries, "forecast"),
    scenarioSeriesCount: countSeries(externalSeries, "scenario"),
    externalMetricCount: externalSeries.reduce((count, series) => count + series.metrics.length, 0),
  });

  return Object.freeze({
    id: input.id,
    version: input.version,
    financialActuals: input.financialActuals,
    externalSeries,
    summary,
    audit: cloneAndFreeze(input.audit),
  });
}

function countSeries(series: readonly MISExternalSeries[], kind: MISExternalSeries["kind"]): number {
  return series.filter((item) => item.kind === kind).length;
}

function cloneSeries(series: MISExternalSeries): MISExternalSeries {
  return Object.freeze({
    id: series.id,
    kind: series.kind,
    name: series.name,
    owner: series.owner,
    sourceRevision: series.sourceRevision,
    source: cloneAndFreeze(series.source),
    metrics: Object.freeze(series.metrics.map(cloneMetric)),
  });
}

function cloneMetric(metric: MISMetric): MISMetric {
  return Object.freeze({
    id: metric.id,
    label: metric.label,
    date: metric.date,
    value: cloneMetricValue(metric.value),
    source: cloneAndFreeze(metric.source),
  });
}

function cloneMetricValue(value: MISMetricValue): MISMetricValue {
  if (value.kind === "money") {
    const amount = MajikMoney.fromMinor(value.amount.toMinorString(), value.amount.currency.code);
    Object.freeze(amount);
    return Object.freeze({ kind: "money", amount });
  }
  return cloneAndFreeze(value);
}

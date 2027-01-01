import { MajikMoney } from "@thezelijah/majik-money";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  addValidationIssue,
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  validateAuditMetadata,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { isSupportedAccountingCurrencyCode } from "../accounting-foundations/validation.js";
import type { AccountingActualsSnapshot } from "../accounting-actuals/types.js";
import type { MISReportInput } from "./types.js";
import { MIS_REPORTING_LIMITS } from "./types.js";

const SERIES_KINDS = ["operational-kpi", "budget", "commitment", "forecast", "scenario"] as const;
const TRIAL_BALANCE_STAGES = ["unadjusted", "adjusted", "post-closing"] as const;
const DECIMAL_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

/** Validates the complete Accounting Actuals source and all external MIS series. */
export function validateMISReportInput(input: MISReportInput): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(input)) {
    addValidationIssue(issues, "required", "input", "MIS report input must be an object.");
    return Object.freeze(issues);
  }
  if (!isCanonicalIdentifier(input.id)) addValidationIssue(issues, "invalid-format", "id", "MIS report identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) addValidationIssue(issues, "out-of-range", "version", "MIS report version must be a positive safe integer.");
  if (!isRecord(input.audit) || !isRecord(input.audit.createdBy) || !isRecord(input.audit.source)) {
    addValidationIssue(issues, "required", "audit", "Report creation provenance, actor, and source are required.");
  } else {
    issues.push(...validateAuditMetadata(input.audit));
  }

  if (!validateActualsSnapshot(input.financialActuals, issues)) return Object.freeze(issues);
  const actuals = input.financialActuals;
  if (!Array.isArray(input.externalSeries)) {
    addValidationIssue(issues, "required", "externalSeries", "External series must be an array.");
    return Object.freeze(issues);
  }
  if (input.externalSeries.length > MIS_REPORTING_LIMITS.maxSeries) {
    addValidationIssue(issues, "resource-limit", "externalSeries", "MIS report has too many external series.");
  }

  const seriesIds = new Set<string>();
  const metricIds = new Set<string>();
  let totalMetricCount = 0;
  input.externalSeries.slice(0, MIS_REPORTING_LIMITS.maxSeries).forEach((series, seriesIndex) => {
    const path = `externalSeries[${seriesIndex}]`;
    if (!isRecord(series)) {
      addValidationIssue(issues, "required", path, "External MIS series must be an object.");
      return;
    }
    if (!isCanonicalIdentifier(series.id)) {
      addValidationIssue(issues, "invalid-format", path + ".id", "MIS series identifier is malformed.");
    } else if (seriesIds.has(series.id)) {
      addValidationIssue(issues, "duplicate", path + ".id", "MIS series identifiers must be unique.");
    } else {
      seriesIds.add(series.id);
    }
    if (!isOneOf(series.kind, SERIES_KINDS)) addValidationIssue(issues, "unsupported-value", path + ".kind", "MIS series kind is not supported.");
    if (!isBoundedString(series.name, MIS_REPORTING_LIMITS.maxLabelLength)) addValidationIssue(issues, "required", path + ".name", "MIS series name is required and bounded.");
    if (!isBoundedString(series.owner, MIS_REPORTING_LIMITS.maxLabelLength)) addValidationIssue(issues, "required", path + ".owner", "External source owner is required and bounded.");
    if (!isBoundedString(series.sourceRevision, MIS_REPORTING_LIMITS.maxRevisionLength)) addValidationIssue(issues, "required", path + ".sourceRevision", "External source revision is required and bounded.");
    validateSource(series.source, path + ".source", issues);
    if (!Array.isArray(series.metrics)) {
      addValidationIssue(issues, "required", path + ".metrics", "MIS metrics must be an array.");
      return;
    }
    if (series.metrics.length > MIS_REPORTING_LIMITS.maxMetricsPerSeries) {
      addValidationIssue(issues, "resource-limit", path + ".metrics", "MIS series has too many metrics.");
    }
    totalMetricCount += series.metrics.length;
    series.metrics.slice(0, MIS_REPORTING_LIMITS.maxMetricsPerSeries).forEach((metric, metricIndex) => {
      const metricPath = `${path}.metrics[${metricIndex}]`;
      if (!isRecord(metric)) {
        addValidationIssue(issues, "required", metricPath, "MIS metric must be an object.");
        return;
      }
      if (!isCanonicalIdentifier(metric.id)) {
        addValidationIssue(issues, "invalid-format", metricPath + ".id", "MIS metric identifier is malformed.");
      } else if (metricIds.has(metric.id)) {
        addValidationIssue(issues, "duplicate", metricPath + ".id", "MIS metric identifiers must be unique within the report.");
      } else {
        metricIds.add(metric.id);
      }
      if (!isBoundedString(metric.label, MIS_REPORTING_LIMITS.maxLabelLength)) addValidationIssue(issues, "required", metricPath + ".label", "MIS metric label is required and bounded.");
      if (typeof metric.date !== "string" || !isValidAccountingDate(metric.date)) {
        addValidationIssue(issues, "invalid-format", metricPath + ".date", "MIS metric date must be a valid accounting date.");
      } else if (metric.date < actuals.periodStartDateInclusive || metric.date >= actuals.periodEndDateExclusive) {
        addValidationIssue(issues, "inconsistent", metricPath + ".date", "MIS metric date must be within the actuals reporting period.");
      }
      validateMetricValue(metric.value, actuals.trialBalance.currencyCode, metricPath + ".value", issues);
      validateSource(metric.source, metricPath + ".source", issues);
    });
  });
  if (totalMetricCount > MIS_REPORTING_LIMITS.maxMetrics) {
    addValidationIssue(issues, "resource-limit", "externalSeries", "MIS report has too many external metrics.");
  }
  return Object.freeze(issues);
}

function validateActualsSnapshot(
  value: unknown,
  issues: AccountingValidationIssue[],
): value is AccountingActualsSnapshot {
  if (!isRecord(value)) {
    addValidationIssue(issues, "required", "financialActuals", "A complete Accounting Actuals snapshot is required.");
    return false;
  }
  for (const [field, identifier] of [
    ["entityId", value.entityId],
    ["bookId", value.bookId],
    ["accountingBasisId", value.accountingBasisId],
    ["accountingPeriodId", value.accountingPeriodId],
  ] as const) {
    if (!isCanonicalIdentifier(identifier)) {
      addValidationIssue(issues, "invalid-format", `financialActuals.${field}`, "Actuals scope identifier is malformed.");
    }
  }
  if (!isRecord(value.chartOfAccounts) || !isCanonicalIdentifier(value.chartOfAccounts.id) ||
      typeof value.chartOfAccounts.version !== "number" ||
      !isPositiveSafeInteger(value.chartOfAccounts.version)) {
    addValidationIssue(issues, "required", "financialActuals.chartOfAccounts", "Exact chart identity and positive version are required.");
  }
  if (value.complete !== true || value.reconciliationStatus !== "reconciled") {
    addValidationIssue(issues, "inconsistent", "financialActuals", "MIS reporting requires complete, reconciled actuals.");
  }
  if (typeof value.sourceHistoryRevision !== "number" ||
      !Number.isSafeInteger(value.sourceHistoryRevision) || value.sourceHistoryRevision < 0 ||
      typeof value.projectionRevision !== "number" ||
      !Number.isSafeInteger(value.projectionRevision) || value.projectionRevision < 0) {
    addValidationIssue(issues, "out-of-range", "financialActuals", "Actuals source and projection revisions must be non-negative safe integers.");
  }
  if (!isBoundedString(value.sourceHistoryFingerprint, MIS_REPORTING_LIMITS.maxSourceHistoryFingerprintLength)) {
    addValidationIssue(issues, "required", "financialActuals.sourceHistoryFingerprint", "Actuals source-history fingerprint is required.");
  }

  const trialBalance = value.trialBalance;
  if (!isRecord(trialBalance)) {
    addValidationIssue(issues, "required", "financialActuals.trialBalance", "Complete Trial Balance is required.");
    return false;
  }
  if (!isCanonicalIdentifier(trialBalance.bookId) || trialBalance.bookId !== value.bookId ||
      trialBalance.accountingPeriodId !== value.accountingPeriodId ||
      trialBalance.stage !== value.stage || !isOneOf(value.stage, TRIAL_BALANCE_STAGES)) {
    addValidationIssue(issues, "inconsistent", "financialActuals.trialBalance", "Trial Balance context must match the actuals snapshot.");
  }
  if (!isBoundedString(trialBalance.currencyCode, 8) ||
      !isSupportedAccountingCurrencyCode(trialBalance.currencyCode)) {
    addValidationIssue(issues, "required", "financialActuals.trialBalance.currencyCode", "Actuals functional currency is required.");
  }
  const totalDebit = trialBalance.totalDebitBalance;
  const totalCredit = trialBalance.totalCreditBalance;
  if (trialBalance.balanced !== true ||
      !(totalDebit instanceof MajikMoney) ||
      !(totalCredit instanceof MajikMoney) ||
      totalDebit.currency.code !== trialBalance.currencyCode ||
      totalCredit.currency.code !== trialBalance.currencyCode ||
      totalDebit.toMinorString() !== totalCredit.toMinorString()) {
    addValidationIssue(issues, "inconsistent", "financialActuals.trialBalance.balanced", "Financial actuals Trial Balance totals must be valid, currency-consistent, and balanced.");
  }
  const start = value.periodStartDateInclusive;
  const end = value.periodEndDateExclusive;
  const asOf = value.asOfDate;
  const validStart = typeof start === "string" && isValidAccountingDate(start);
  const validEnd = typeof end === "string" && isValidAccountingDate(end);
  const validAsOf = typeof asOf === "string" && isValidAccountingDate(asOf);
  if (!validStart || !validEnd || !validAsOf ||
      (validStart && validEnd && start >= end) ||
      (validStart && validAsOf && asOf < start) ||
      (validEnd && validAsOf && asOf >= end)) {
    addValidationIssue(issues, "inconsistent", "financialActuals", "Actuals reporting period and as-of date must be valid and consistent.");
  }
  if (trialBalance.periodStartDateInclusive !== value.periodStartDateInclusive ||
      trialBalance.periodEndDateExclusive !== value.periodEndDateExclusive ||
      trialBalance.asOfDate !== value.asOfDate) {
    addValidationIssue(issues, "inconsistent", "financialActuals.trialBalance", "Trial Balance dates must match the actuals snapshot.");
  }
  if (!isRecord(trialBalance.queryScope) || trialBalance.queryScope.accountFilterApplied !== false ||
      trialBalance.queryScope.dimensionFilterCount !== 0 ||
      trialBalance.queryScope.includeZeroBalances !== true ||
      !Array.isArray(trialBalance.queryScope.groupByDimensionIds) ||
      trialBalance.queryScope.groupByDimensionIds.length !== 0) {
    addValidationIssue(issues, "inconsistent", "financialActuals.trialBalance.queryScope", "MIS actuals must use a complete unfiltered, ungrouped Trial Balance with zero-balance accounts.");
  }
  if (!Array.isArray(value.postings)) {
    addValidationIssue(issues, "required", "financialActuals.postings", "Actuals posting lineage must be an array.");
    return false;
  }
  if (!Object.isFrozen(value) || !Object.isFrozen(trialBalance) ||
      !Array.isArray(trialBalance.rows) || !Object.isFrozen(trialBalance.rows) ||
      !Object.isFrozen(value.postings)) {
    addValidationIssue(issues, "inconsistent", "financialActuals", "MIS actuals must be the frozen snapshot returned by the Accounting Actuals reader.");
  }
  return true;
}

function validateMetricValue(
  value: unknown,
  currencyCode: string,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isRecord(value)) {
    addValidationIssue(issues, "required", path, "MIS metric value must be a tagged value object.");
    return;
  }
  if (value.kind === "money") {
    if (!(value.amount instanceof MajikMoney)) {
      addValidationIssue(issues, "required", path + ".amount", "Money KPI must use MajikMoney.");
    } else if (value.amount.currency.code !== currencyCode) {
      addValidationIssue(issues, "inconsistent", path + ".amount", "Money KPI currency must match the actuals functional currency.");
    }
  } else if (value.kind === "quantity") {
    if (typeof value.value !== "string" ||
        value.value.length > MIS_REPORTING_LIMITS.maxQuantityLength ||
        !DECIMAL_PATTERN.test(value.value)) {
      addValidationIssue(issues, "invalid-format", path + ".value", "Quantity KPI must be a bounded canonical decimal string.");
    }
    if (!isBoundedString(value.unit, MIS_REPORTING_LIMITS.maxLabelLength)) {
      addValidationIssue(issues, "required", path + ".unit", "Quantity KPI must declare a bounded unit.");
    }
  } else if (value.kind === "boolean") {
    if (typeof value.value !== "boolean") addValidationIssue(issues, "invalid-value", path + ".value", "Boolean KPI value must be true or false.");
  } else {
    addValidationIssue(issues, "unsupported-value", path + ".kind", "MIS metric value kind is not supported.");
  }
}

function validateSource(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (!isRecord(value)) {
    addValidationIssue(issues, "required", path, "Source reference must be an object.");
    return;
  }
  if (!isBoundedString(value.system, 128)) addValidationIssue(issues, "required", path + ".system", "Source system is required and bounded.");
  if (!isBoundedString(value.type, 128)) addValidationIssue(issues, "required", path + ".type", "Source type is required and bounded.");
  if (!isBoundedString(value.identifier, 256)) addValidationIssue(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (value.version !== undefined && !isBoundedString(value.version, 128)) {
    addValidationIssue(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded when supplied.");
  }
}

function isCanonicalIdentifier(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() && isAccountingIdentifier(value);
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && isNonEmptyString(value, maximum);
}

function isOneOf<Value extends string>(value: unknown, values: readonly Value[]): value is Value {
  return typeof value === "string" && values.some((candidate) => candidate === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

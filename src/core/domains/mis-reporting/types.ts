import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingActualsSnapshot } from "../accounting-actuals/types.js";

/** Stable identifier for one immutable MIS report snapshot. */
export type MISReportId = AccountingIdentifier<"mis-report">;
/** Stable identifier for one external MIS data series. */
export type MISSeriesId = AccountingIdentifier<"mis-series">;
/** Stable identifier for one external MIS metric. */
export type MISMetricId = AccountingIdentifier<"mis-metric">;

/** External planning or operational data categories retained without calculation. */
export type MISSeriesKind =
  | "operational-kpi"
  | "budget"
  | "commitment"
  | "forecast"
  | "scenario";

/** Resource bounds applied to MIS report composition. */
export const MIS_REPORTING_LIMITS = Object.freeze({
  /** Maximum external series in one report. */
  maxSeries: 500,
  /** Maximum metrics in one external series. */
  maxMetricsPerSeries: 1_000,
  /** Maximum metrics across one report. */
  maxMetrics: 10_000,
  /** Maximum external owner, title, or unit length. */
  maxLabelLength: 256,
  /** Maximum decimal quantity length. */
  maxQuantityLength: 128,
  /** Maximum source revision length. */
  maxRevisionLength: 128,
  /**
   * Maximum canonical Accounting Actuals source-history payload length.
   * This is intentionally larger than a revision label because the upstream
   * fingerprint preserves canonical journal-history JSON rather than a digest.
   */
  maxSourceHistoryFingerprintLength: 16_777_216,
});

/** A caller-supplied currency-bearing MIS value. */
export interface MISMoneyValue {
  /** Discriminant for a monetary value. */
  readonly kind: "money";
  /** Value in the selected financial-statement column's functional currency. */
  readonly amount: MajikMoney;
}

/** Caller-supplied scalar KPI with an explicit unit and decimal representation. */
export interface MISQuantityValue {
  /** Discriminant for a physical or rate-like quantity. */
  readonly kind: "quantity";
  /** Canonical base-10 decimal string; no binary floating-point calculation is implied. */
  readonly value: string;
  /** Explicit unit such as units, hours, cases, or percent. */
  readonly unit: string;
}

/** Caller-supplied boolean KPI. */
export interface MISBooleanValue {
  /** Discriminant for a boolean indicator. */
  readonly kind: "boolean";
  /** Explicit source value. */
  readonly value: boolean;
}

/** Supported caller-supplied MIS metric value forms. */
export type MISMetricValue = MISMoneyValue | MISQuantityValue | MISBooleanValue;

/** One external operational or planning metric associated with a report column. */
export interface MISMetric {
  /** Stable metric identity, unique within the report. */
  readonly id: MISMetricId;
  /** Human-readable metric label. */
  readonly label: string;
  /** Explicit observation or projection date within the selected period. */
  readonly date: AccountingDate;
  /** Typed value; interpretation and calculation remain with its source owner. */
  readonly value: MISMetricValue;
  /** Exact source record or event for this metric. */
  readonly source: AccountingSourceReference;
}

/** External dataset attached to one exact financial-statement comparative column. */
export interface MISExternalSeries {
  /** Stable series identity, unique within the report. */
  readonly id: MISSeriesId;
  /** Explicit distinction between actual operational KPIs and external planning values. */
  readonly kind: MISSeriesKind;
  /** Human-readable series name. */
  readonly name: string;
  /** System or organization that owns the series; Accounting Engine does not own it. */
  readonly owner: string;
  /** Version or snapshot identifier from the source system. */
  readonly sourceRevision: string;
  /** Exact source dataset or snapshot reference. */
  readonly source: AccountingSourceReference;
  /** Metrics supplied by the external source in its original order. */
  readonly metrics: readonly MISMetric[];
}

/** Caller input for a management information report composition. */
export interface MISReportInput {
  /** Stable report identity. */
  readonly id: MISReportId;
  /** Positive immutable report version. */
  readonly version: number;
  /** Complete, revision-pinned Accounting Actuals snapshot. */
  readonly financialActuals: AccountingActualsSnapshot;
  /** Explicitly sourced operational, budget, commitment, forecast, or scenario series. */
  readonly externalSeries: readonly MISExternalSeries[];
  /** Creation provenance for this report snapshot. */
  readonly audit: AccountingAuditMetadata;
}

/** Counts of financial and supplemental values retained in the MIS report. */
export interface MISReportSummary {
  /** Number of complete Accounting Actuals snapshots. */
  readonly financialActualSnapshotCount: number;
  /** Number of external operational KPI series. */
  readonly operationalKpiSeriesCount: number;
  /** Number of external budget series. */
  readonly budgetSeriesCount: number;
  /** Number of external commitment series. */
  readonly commitmentSeriesCount: number;
  /** Number of external forecast series. */
  readonly forecastSeriesCount: number;
  /** Number of external scenario series. */
  readonly scenarioSeriesCount: number;
  /** Total external metrics retained. */
  readonly externalMetricCount: number;
}

/** Immutable composition of financial actuals and explicitly sourced external series. */
export interface MISReport {
  /** Stable report identity. */
  readonly id: MISReportId;
  /** Positive immutable report version. */
  readonly version: number;
  /** Complete Accounting Actuals snapshot retained without reinterpreting its values. */
  readonly financialActuals: AccountingActualsSnapshot;
  /** Detached immutable external series in caller-supplied order. */
  readonly externalSeries: readonly MISExternalSeries[];
  /** Deterministic counts that keep each source category distinct. */
  readonly summary: MISReportSummary;
  /** Immutable report creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

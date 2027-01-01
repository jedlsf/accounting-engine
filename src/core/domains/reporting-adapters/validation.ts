import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type {
  ExternalAccountingSourceCapture,
  ExternalAccountingSourceDescriptor,
  ExternalAccountingSourceQuery,
  ReportDocument,
  ReportDocumentValidationResult,
} from "./types.js";

/** Resource bounds for renderer inputs and normalized external source captures. */
export const REPORTING_ADAPTER_LIMITS = Object.freeze({
  maxTitleLength: 256,
  maxSupplementaryTextLength: 2_048,
  maxColumns: 64,
  maxRows: 20_000,
  maxCells: 500_000,
  maxCellTextLength: 16_384,
  maxEstimatedTextLength: 8_000_000,
  maxExternalSourceItems: 100_000,
});

/** Validates the portable report document before any renderer allocates output buffers. */
export function validateReportDocument(document: ReportDocument): ReportDocumentValidationResult {
  const issues: AccountingValidationIssue[] = [];
  if (!isRecord(document)) {
    const requiredIssue: AccountingValidationIssue = {
      code: "required",
      path: "document",
      message: "Report document must be an object.",
    };
    return Object.freeze({ valid: false, issues: Object.freeze([requiredIssue]) });
  }
  if (!isNonEmptyString(document.title, REPORTING_ADAPTER_LIMITS.maxTitleLength)) {
    add(issues, "required", "title", "A bounded report title is required.");
  }
  if (document.subtitle !== undefined &&
      !isNonEmptyString(document.subtitle, REPORTING_ADAPTER_LIMITS.maxSupplementaryTextLength)) {
    add(issues, "invalid-value", "subtitle", "Report subtitle must be non-empty and bounded when supplied.");
  }
  if (document.footer !== undefined &&
      !isNonEmptyString(document.footer, REPORTING_ADAPTER_LIMITS.maxSupplementaryTextLength)) {
    add(issues, "invalid-value", "footer", "Report footer must be non-empty and bounded when supplied.");
  }
  if (!Array.isArray(document.columns) || document.columns.length === 0 ||
      document.columns.length > REPORTING_ADAPTER_LIMITS.maxColumns) {
    add(issues, "resource-limit", "columns", "A report must contain 1–64 columns.");
  }
  const columnKeys = new Set<string>();
  for (const [index, column] of (Array.isArray(document.columns) ? document.columns : []).slice(0, REPORTING_ADAPTER_LIMITS.maxColumns).entries()) {
    if (!isRecord(column)) {
      add(issues, "required", `columns[${index}]`, "Report column must be an object.");
      continue;
    }
    if (typeof column.key !== "string" || !isNonEmptyString(column.key, 128) ||
        typeof column.label !== "string" || !isNonEmptyString(column.label, 256)) {
      add(issues, "required", `columns[${index}]`, "Report column key and label are required and bounded.");
    }
    if (typeof column.key === "string") {
      if (columnKeys.has(column.key)) add(issues, "duplicate", `columns[${index}].key`, "Report column keys must be unique.");
      columnKeys.add(column.key);
    }
  }
  if (!Array.isArray(document.rows) || document.rows.length > REPORTING_ADAPTER_LIMITS.maxRows) {
    add(issues, "resource-limit", "rows", "Report row count exceeds the configured limit.");
  } else {
    const columnCount = Array.isArray(document.columns) ? document.columns.length : 0;
    const cellCount = document.rows.length * columnCount;
    if (cellCount > REPORTING_ADAPTER_LIMITS.maxCells) {
      add(issues, "resource-limit", "rows", "Report contains too many cells.");
    }
    document.rows.slice(0, REPORTING_ADAPTER_LIMITS.maxRows).forEach((row, rowIndex) => {
      if (!Array.isArray(row) || row.length !== columnCount) {
        add(issues, "inconsistent", `rows[${rowIndex}]`, "Every report row must contain exactly one cell for each column.");
        return;
      }
      row.forEach((cell, cellIndex) => {
        const path = `rows[${rowIndex}][${cellIndex}]`;
        if (cell !== null && typeof cell !== "string" && typeof cell !== "number" && typeof cell !== "boolean") {
          add(issues, "unsupported-value", path, "Report cells must be strings, finite numbers, booleans, or null.");
        } else if (typeof cell === "number" && !Number.isFinite(cell)) {
          add(issues, "invalid-value", path, "Numeric report cells must be finite.");
        } else if (typeof cell === "string" && cell.length > REPORTING_ADAPTER_LIMITS.maxCellTextLength) {
          add(issues, "resource-limit", path, "Report cell text exceeds the configured limit.");
        }
      });
    });
  }
  let estimatedTextLength = typeof document.title === "string" ? document.title.length : 0;
  if (typeof document.subtitle === "string") estimatedTextLength += document.subtitle.length;
  if (typeof document.footer === "string") estimatedTextLength += document.footer.length;
  if (Array.isArray(document.columns)) {
    for (const column of document.columns.slice(0, REPORTING_ADAPTER_LIMITS.maxColumns)) {
      if (column !== null && typeof column === "object") {
        if (typeof column.key === "string") estimatedTextLength += column.key.length;
        if (typeof column.label === "string") estimatedTextLength += column.label.length;
      }
    }
  }
  if (Array.isArray(document.rows)) {
    for (const row of document.rows.slice(0, REPORTING_ADAPTER_LIMITS.maxRows)) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) if (typeof cell === "string") estimatedTextLength += cell.length;
    }
  }
  if (estimatedTextLength > REPORTING_ADAPTER_LIMITS.maxEstimatedTextLength) {
    add(issues, "resource-limit", "document", "Total report text exceeds the configured 8-million-character limit.");
  }
  return Object.freeze({
    valid: issues.length === 0,
    issues: Object.freeze(issues.map((item) => Object.freeze({ ...item }))),
  });
}

/** Validates an external source snapshot and query before adapting it to reconciliation. */
export function validateExternalAccountingSourceCapture(
  descriptor: ExternalAccountingSourceDescriptor,
  query: ExternalAccountingSourceQuery,
  capture: ExternalAccountingSourceCapture,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  const descriptorValid = isRecord(descriptor) &&
    typeof descriptor.id === "string" && isNonEmptyString(descriptor.id, 128) &&
    typeof descriptor.sourceSystem === "string" && isNonEmptyString(descriptor.sourceSystem, 128) &&
    typeof descriptor.adapterVersion === "string" && isNonEmptyString(descriptor.adapterVersion, 128);
  if (!descriptorValid) {
    add(issues, "required", "adapter.descriptor", "External source adapter ID, system and version are required.");
  }
  const queryIdentifiersValid = isRecord(query) &&
    typeof query.entityId === "string" && isAccountingIdentifier(query.entityId) &&
    typeof query.bookId === "string" && isAccountingIdentifier(query.bookId) &&
    typeof query.accountingBasisId === "string" && isAccountingIdentifier(query.accountingBasisId) &&
    typeof query.accountingPeriodId === "string" && isAccountingIdentifier(query.accountingPeriodId) &&
    typeof query.periodStartDateInclusive === "string" &&
    typeof query.periodEndDateExclusive === "string" &&
    typeof query.asOfDate === "string" &&
    typeof query.currencyCode === "string" && isNonEmptyString(query.currencyCode, 3) && query.currencyCode.length === 3;
  if (!queryIdentifiersValid) {
    add(issues, "invalid-format", "query", "External source query requires exact entity, book, basis and period identifiers.");
  }
  if (!descriptorValid || !queryIdentifiersValid) {
    return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
  }
  if (!isValidAccountingDate(query.periodStartDateInclusive) ||
      !isValidAccountingDate(query.periodEndDateExclusive) ||
      !isValidAccountingDate(query.asOfDate) ||
      query.periodStartDateInclusive >= query.periodEndDateExclusive ||
      query.asOfDate < query.periodStartDateInclusive ||
      query.asOfDate >= query.periodEndDateExclusive) {
    add(issues, "inconsistent", "query", "External source query dates must define a valid period containing the as-of date.");
  }
  if (!isRecord(capture)) {
    add(issues, "required", "capture", "External source capture must be an object.");
    return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
  }
  if (!isNonEmptyString(capture.sourceRevision, 256)) {
    add(issues, "required", "sourceRevision", "Exact external source revision is required.");
  }
  if (!isNonEmptyString(capture.sourceFingerprint, 256)) {
    add(issues, "required", "sourceFingerprint", "External source fingerprint is required.");
  }
  if (!isValidAccountingInstant(capture.capturedAt)) {
    add(issues, "invalid-format", "capturedAt", "External source capture timestamp must include an explicit timezone.");
  }
  if (typeof capture.complete !== "boolean") {
    add(issues, "invalid-value", "complete", "Source completeness must be an explicit boolean supplied by the adapter.");
  }
  if (!isRecord(capture.sourceReference) ||
      capture.sourceReference.system !== descriptor.sourceSystem ||
      !isNonEmptyString(capture.sourceReference.type, 128) ||
      !isNonEmptyString(capture.sourceReference.identifier, 256) ||
      capture.sourceReference.version !== capture.sourceRevision) {
    add(issues, "inconsistent", "sourceReference", "Source locator must match the adapter system and exact captured revision.");
  }
  if (!Array.isArray(capture.items) || capture.items.length > REPORTING_ADAPTER_LIMITS.maxExternalSourceItems) {
    add(issues, "resource-limit", "items", "External source item count exceeds the configured limit.");
  }
  const itemIds = new Set<string>();
  for (const [index, item] of (Array.isArray(capture.items) ? capture.items : []).slice(0, REPORTING_ADAPTER_LIMITS.maxExternalSourceItems).entries()) {
    const path = `items[${index}]`;
    if (!isRecord(item)) {
      add(issues, "required", path, "External source item must be an object.");
      continue;
    }
    if (typeof item.id !== "string" || !isNonEmptyString(item.id, 256)) {
      add(issues, "required", path + ".id", "External source item ID is required.");
    } else {
      if (itemIds.has(item.id)) add(issues, "duplicate", path + ".id", "External source item IDs must be unique within a capture.");
      itemIds.add(item.id);
    }
    if (typeof item.accountId !== "string" || !isAccountingIdentifier(item.accountId)) add(issues, "invalid-format", path + ".accountId", "External source item must identify an accounting control account.");
    if (typeof item.accountingDate !== "string" || !isValidAccountingDate(item.accountingDate) ||
        item.accountingDate < query.periodStartDateInclusive ||
        item.accountingDate > query.asOfDate) {
      add(issues, "out-of-range", path + ".accountingDate", "External source item date must fall within the selected period and not exceed the as-of date.");
    }
    if (item.currencyCode !== query.currencyCode) add(issues, "inconsistent", path + ".currencyCode", "External source item currency must match the explicit query currency.");
    if (typeof item.signedMinorUnits !== "string" || !/^(0|-?[1-9][0-9]*)$/.test(item.signedMinorUnits)) {
      add(issues, "invalid-format", path + ".signedMinorUnits", "Source amount must be a canonical signed integer in minor units.");
    }
    if (typeof item.sourceFingerprint !== "string" || !isNonEmptyString(item.sourceFingerprint, 256)) {
      add(issues, "required", path + ".sourceFingerprint", "External item source fingerprint is required.");
    }
    if (!isRecord(item.source) || item.source.system !== descriptor.sourceSystem ||
        typeof item.source.type !== "string" || !isNonEmptyString(item.source.type, 128) ||
        typeof item.source.identifier !== "string" || !isNonEmptyString(item.source.identifier, 256) ||
        typeof item.source.version !== "string" || !isNonEmptyString(item.source.version, 128)) {
      add(issues, "inconsistent", path + ".source", "Item source reference must belong to the declared external system and include an exact record version.");
    }
    if (item.matchingReference !== undefined &&
        (typeof item.matchingReference !== "string" || !isNonEmptyString(item.matchingReference, 256))) {
      add(issues, "invalid-value", path + ".matchingReference", "Matching reference must be non-empty and bounded when supplied.");
    }
  }
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

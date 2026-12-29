import {
  compareDateOnly,
  parseDateOnly,
  type DateOnly,
} from "@thezelijah/quanti-fi";
import type { AccountingDate } from "./types.js";

/**
 * Parses a calendar date through QuantiFi's public date-only implementation.
 * No JavaScript local-time or timezone interpretation is applied.
 * @param value ISO 8601 YYYY-MM-DD date.
 * @returns Validated branded accounting date.
 */
export function parseAccountingDate(value: string): AccountingDate {
  return parseDateOnly(value);
}

/**
 * Compares two calendar dates through QuantiFi's date-only API.
 * @returns -1 when left is earlier, 0 when equal, and 1 when later.
 */
export function compareAccountingDates(
  left: AccountingDate | DateOnly,
  right: AccountingDate | DateOnly,
): -1 | 0 | 1 {
  return compareDateOnly(parseDateOnly(left), parseDateOnly(right));
}

/** Checks a half-open effective-date range: start inclusive, end exclusive. */
export function isAccountingDateInRange(
  date: AccountingDate,
  startInclusive: AccountingDate,
  endExclusive?: AccountingDate,
): boolean {
  if (compareAccountingDates(date, startInclusive) < 0) return false;
  return endExclusive === undefined || compareAccountingDates(date, endExclusive) < 0;
}

/** Checks whether an effective-date range is non-empty and correctly ordered. */
export function isValidAccountingDateRange(
  startInclusive: string,
  endExclusive?: string,
): boolean {
  try {
    const start = parseAccountingDate(startInclusive);
    if (endExclusive === undefined) return true;
    return compareAccountingDates(start, parseAccountingDate(endExclusive)) < 0;
  } catch {
    return false;
  }
}

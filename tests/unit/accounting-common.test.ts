import { describe, expect, it } from "vitest";
import {
  createAccountingIdentifier,
  isAccountingDateInRange,
  isAccountingIdentifier,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../src/index.js";

describe("Accounting shared kernel", () => {
  it("brands stable identifiers after trimming", () => {
    expect(createAccountingIdentifier("entity", " entity:one ")).toBe("entity:one");
    expect(isAccountingIdentifier("entity:one")).toBe(true);
    expect(isAccountingIdentifier("bad id")).toBe(false);
  });

  it("uses QuantiFi date-only validation and half-open ranges", () => {
    const start = parseAccountingDate("2024-02-29");
    const end = parseAccountingDate("2024-03-01");
    expect(isAccountingDateInRange(start, start, end)).toBe(true);
    expect(isAccountingDateInRange(end, start, end)).toBe(false);
    expect(() => parseAccountingDate("2025-02-29")).toThrow();
  });

  it("requires an explicit timezone for audit timestamps", () => {
    expect(parseAccountingInstant("2026-12-30T10:00:00+08:00")).toBe("2026-12-30T10:00:00+08:00");
    expect(() => parseAccountingInstant("2026-12-30T10:00:00")).toThrow();
  });
});

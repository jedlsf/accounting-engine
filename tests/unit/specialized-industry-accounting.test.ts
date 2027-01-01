import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import { createSubledgerProvenance, parseAccountingDate, parseAccountingInstant } from "../../src/index.js";
import { createSpecializedIndustryMeasurement, SpecializedIndustryAccountingValidationError, summarizeSpecializedIndustryMeasurements } from "../../src/core/domains/specialized-industry-accounting/index.js";
import type { SpecializedIndustryMeasurement } from "../../src/core/domains/specialized-industry-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "industry-accounting-tests", type: "measurement", identifier: id, version: "1" },
    recordId: id, recordVersion: 1, eventId: id, sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "industry-accounting-test", kind: "user" },
  });
}
function measurement(entityId: SpecializedIndustryMeasurement["entityId"], id: string, amount: string, currency = "PHP"): SpecializedIndustryMeasurement {
  return {
    id, entityId, sector: "agriculture", factKind: "asset", measuredAmount: MajikMoney.fromMinor(amount, currency),
    measurementDate: parseAccountingDate("2026-12-30"), sourceReference: source(id),
  };
}

describe("Specialized Industry Accounting", () => {
  it("creates detached immutable source-linked measurements", () => {
    const { context } = phase3Fixture();
    const input = measurement(context.entity.id, "industry:1", "100");
    const snapshot = createSpecializedIndustryMeasurement(input);
    expect(snapshot).not.toBe(input);
    expect(snapshot.measuredAmount).toBeInstanceOf(MajikMoney);
    expect(snapshot.measuredAmount).not.toBe(input.measuredAmount);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.sourceReference)).toBe(true);
  });

  it("groups by entity, sector, fact kind and currency using exact signed minor units", () => {
    const { context } = phase3Fixture();
    const summaries = summarizeSpecializedIndustryMeasurements([
      measurement(context.entity.id, "industry:1", "100"),
      measurement(context.entity.id, "industry:2", "-25"),
      measurement(context.entity.id, "industry:3", "75", "USD"),
    ]);
    expect(summaries).toHaveLength(2);
    expect(summaries.find((item) => item.currencyCode === "PHP")?.totalMinorUnits).toBe("75");
    expect(summaries.find((item) => item.currencyCode === "USD")?.totalMinorUnits).toBe("75");
    expect(summaries.find((item) => item.currencyCode === "PHP")?.sources).toHaveLength(2);
    expect(Object.isFrozen(summaries)).toBe(true);
  });

  it("rejects duplicate IDs, unsupported classifications and malformed provenance", () => {
    const { context } = phase3Fixture();
    const first = measurement(context.entity.id, "industry:duplicate", "10");
    expect(() => summarizeSpecializedIndustryMeasurements([first, first])).toThrow(SpecializedIndustryAccountingValidationError);
    expect(() => createSpecializedIndustryMeasurement({ ...first, sector: "unclassified" as SpecializedIndustryMeasurement["sector"] })).toThrow(SpecializedIndustryAccountingValidationError);
    expect(() => createSpecializedIndustryMeasurement({ ...first, sourceReference: { ...source("industry:bad"), sourceFingerprint: "" } })).toThrow(SpecializedIndustryAccountingValidationError);
  });

  it("enforces the bounded input count and preserves source measurements", () => {
    const { context } = phase3Fixture();
    const summary = summarizeSpecializedIndustryMeasurements([measurement(context.entity.id, "industry:bounded", "500")]);
    expect(summary[0]?.sources[0]?.measuredAmount).toBeInstanceOf(MajikMoney);
    expect(() => summarizeSpecializedIndustryMeasurements(new Array(100_001).fill(measurement(context.entity.id, "industry:large", "1")))).toThrow(SpecializedIndustryAccountingValidationError);
  });
});

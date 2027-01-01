import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import { deserializeMajikMoney, serializeMajikMoney } from "../../../src/core/utils/index.js";

describe("MajikMoney utility serialization", () => {
  it("round-trips currency and exact minor units", () => {
    const original = MajikMoney.fromMinor("900719925474099312345", "PHP");
    const restored = deserializeMajikMoney(serializeMajikMoney(original));
    expect(restored.currency.code).toBe("PHP");
    expect(restored.toMinorString()).toBe("900719925474099312345");
  });
  it("rejects malformed and unsupported representations", () => {
    expect(() => deserializeMajikMoney(null)).toThrow();
    expect(() => deserializeMajikMoney({
      schema: "majikah-accounting/majik-money", version: 2, currencyCode: "PHP", minorUnits: "10",
    })).toThrow();
    expect(() => deserializeMajikMoney({
      schema: "majikah-accounting/majik-money", version: 1, currencyCode: "PHP", minorUnits: "1.25",
    })).toThrow();
  });
});

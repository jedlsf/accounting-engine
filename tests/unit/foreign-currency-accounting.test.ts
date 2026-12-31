import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  calculateForeignCurrencyRemeasurement,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createForeignCurrencyExchangeRateQuote,
  createForeignCurrencyPosition,
  createSubledgerProvenance,
  convertForeignCurrencyAmount,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../src/index.js";
import type {
  AccountingPolicyReference,
  ForeignCurrencyExchangeRateQuote,
  ForeignCurrencyPosition,
} from "../../src/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type Context = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "foreign-currency-tests", type: "rate-or-position", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "foreign-currency-test", kind: "user" },
  });
}

function policy(context: Context, id: string, entityId = context.entity.id, effectiveToExclusive = "2030-01-01"): AccountingPolicyReference {
  const sourceReference = {
    system: "foreign-currency-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:fx:" + id),
    entityId,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "measurement",
    subjectCode: "foreign-currency-accounting",
    title: "Foreign currency measurement policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate(effectiveToExclusive),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
      createdBy: { id: "foreign-currency-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T11:01:00+08:00"),
    approvedBy: { id: "foreign-currency-reviewer", kind: "user" },
    reason: "Approved test policy fixture.",
  });
}

function quote(context: Context, id = "fx:quote:1", overrides: Partial<ForeignCurrencyExchangeRateQuote> = {}): ForeignCurrencyExchangeRateQuote {
  return createForeignCurrencyExchangeRateQuote({
    id,
    sourceCurrencyCode: "PHP",
    targetCurrencyCode: "USD",
    rateDate: parseAccountingDate("2026-12-30"),
    observedAt: parseAccountingInstant("2026-12-30T10:00:00+08:00"),
    effectiveFrom: parseAccountingDate("2026-01-01"),
    effectiveToExclusive: parseAccountingDate("2027-01-01"),
    kind: "spot",
    rateConvention: "target-minor-units-per-source-minor-unit",
    targetMinorNumerator: "1",
    sourceMinorDenominator: "2",
    policy: policy(context, id),
    provenance: source(id),
    ...overrides,
  });
}

function position(context: Context, itemSide: "asset" | "liability" = "asset"): ForeignCurrencyPosition {
  return createForeignCurrencyPosition({
    id: "position:fx:1",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    foreignAmount: MajikMoney.fromMinor("10001", "PHP"),
    functionalCarryingAmount: MajikMoney.fromMinor("4900", "USD"),
    measurementDate: parseAccountingDate("2026-01-01"),
    itemSide,
    sourceReference: source("position:fx:1"),
  });
}

describe("foreign-currency accounting", () => {
  it("validates source-backed quotes with explicit direction, convention and effective window", () => {
    const { context } = phase3Fixture();
    const result = quote(context);
    expect(result.rateConvention).toBe("target-minor-units-per-source-minor-unit");
    expect(result.sourceCurrencyCode).toBe("PHP");
    expect(result.targetCurrencyCode).toBe("USD");
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.provenance)).toBe(true);
  });

  it("uses BigInt minor-unit arithmetic with explicit rounding and remainder evidence", () => {
    const { context } = phase3Fixture();
    const rate = quote(context);
    const amount = MajikMoney.fromMinor("10001", "PHP");

    const halfUp = convertForeignCurrencyAmount(amount, rate, "half-up");
    const down = convertForeignCurrencyAmount(amount, rate, "down");
    const up = convertForeignCurrencyAmount(amount, rate, "up");

    expect(halfUp.targetAmount.toMinorBigInt()).toBe(5001n);
    expect(down.targetAmount.toMinorBigInt()).toBe(5000n);
    expect(up.targetAmount.toMinorBigInt()).toBe(5001n);
    expect(halfUp.roundingRemainderNumerator).toBe("-1");
    expect(down.roundingRemainderNumerator).toBe("1");
    expect(up.roundingRemainderNumerator).toBe("-1");
    expect(Object.isFrozen(halfUp.targetAmount)).toBe(true);
  });

  it("rejects unsupported currencies, invalid rational rates and wrong quote direction", () => {
    const { context } = phase3Fixture();
    const valid = quote(context);
    expect(() => convertForeignCurrencyAmount(MajikMoney.fromMinor("100", "USD"), valid, "half-up")).toThrow();

    expect(() => createForeignCurrencyExchangeRateQuote({
      ...valid,
      sourceCurrencyCode: "ZZZ" as ForeignCurrencyExchangeRateQuote["sourceCurrencyCode"],
    })).toThrow();

    expect(() => createForeignCurrencyExchangeRateQuote({
      ...valid,
      targetMinorNumerator: "0",
    })).toThrow();
  });

  it("rejects a quote outside its effective window and an unsupported convention", () => {
    const { context } = phase3Fixture();
    const rate = quote(context);
    expect(() => convertForeignCurrencyAmount(
      MajikMoney.fromMinor("100", "PHP"),
      rate,
      "half-up",
      parseAccountingDate("2027-01-01"),
    )).toThrow();

    expect(() => createForeignCurrencyExchangeRateQuote({
      ...rate,
      rateConvention: "source-major-units-per-target-major-unit" as ForeignCurrencyExchangeRateQuote["rateConvention"],
    })).toThrow();
  });

  it("requires the approved measurement policy to remain effective on the conversion date", () => {
    const { context } = phase3Fixture();
    const expiringRate = quote(context, "fx:quote:expiring-policy", {
      policy: policy(context, "fx:quote:expiring-policy", undefined, "2026-12-31"),
      effectiveToExclusive: parseAccountingDate("2028-01-01"),
    });

    expect(() => convertForeignCurrencyAmount(
      MajikMoney.fromMinor("100", "PHP"),
      expiringRate,
      "half-up",
      parseAccountingDate("2027-01-01"),
    )).toThrow();
  });

  it("validates remeasurement context, recomputes conversion and identifies asset/liability gain or loss", () => {
    const { context } = phase3Fixture();
    const rate = quote(context);
    const assetPosition = position(context, "asset");
    const conversion = convertForeignCurrencyAmount(assetPosition.foreignAmount, rate, "half-up");
    const assetResult = calculateForeignCurrencyRemeasurement(
      assetPosition,
      conversion,
      "profit-or-loss",
      parseAccountingDate("2026-12-30"),
      source("remeasurement:asset"),
    );
    expect(assetResult.outcome).toBe("gain");
    expect(assetResult.differenceAmount.toMinorBigInt()).toBe(101n);

    const liabilityPosition = position(context, "liability");
    const liabilityResult = calculateForeignCurrencyRemeasurement(
      liabilityPosition,
      conversion,
      "other-comprehensive-income",
      parseAccountingDate("2026-12-30"),
      source("remeasurement:liability"),
    );
    expect(liabilityResult.outcome).toBe("loss");
    expect(liabilityResult.recognitionClassification).toBe("other-comprehensive-income");
  });

  it("rejects altered conversion results and mismatched accounting policy scope", () => {
    const { context } = phase3Fixture();
    const rate = quote(context);
    const currentPosition = position(context);
    const conversion = convertForeignCurrencyAmount(currentPosition.foreignAmount, rate, "half-up");
    const altered = {
      ...conversion,
      targetAmount: MajikMoney.fromMinor("5000", "USD"),
    };
    expect(() => calculateForeignCurrencyRemeasurement(
      currentPosition,
      altered,
      "profit-or-loss",
      parseAccountingDate("2026-12-30"),
      source("remeasurement:altered"),
    )).toThrow();

    const foreignEntityId = createAccountingIdentifier("entity", "entity:foreign-scope");
    const foreignScopeRate = quote(context, "fx:quote:other-scope", {
      policy: policy(context, "fx:quote:other-scope", foreignEntityId),
    });
    const foreignScopeConversion = convertForeignCurrencyAmount(
      currentPosition.foreignAmount,
      foreignScopeRate,
      "half-up",
    );
    expect(() => calculateForeignCurrencyRemeasurement(
      currentPosition,
      foreignScopeConversion,
      "profit-or-loss",
      parseAccountingDate("2026-12-30"),
      source("remeasurement:wrong-scope"),
    )).toThrow();

    const invalidProvenance = { ...source("remeasurement:bad-source"), sourceFingerprint: "" };
    expect(() => calculateForeignCurrencyRemeasurement(
      currentPosition,
      conversion,
      "profit-or-loss",
      parseAccountingDate("2026-12-30"),
      invalidProvenance,
    )).toThrow();
  });
});

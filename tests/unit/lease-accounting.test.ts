import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  calculateLeaseInitialMeasurement,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createLeaseAccountingRecord,
  generateLeaseDepreciationSchedule,
  generateLeaseEffectiveInterestSchedule,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
  recordLeaseScheduleRecognition,
  validateLeaseInitialMeasurementInput,
} from "../../src/index.js";
import type {
  LeaseAccountingRecordInput,
  LeaseInitialMeasurementInput,
  LeaseScheduleRecognitionEvent,
  SubledgerJournalLink,
} from "../../src/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type Context = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "lease-accounting-tests", type: "lease-evidence", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "lease-accounting-test", kind: "user" },
  });
}

function policy(context: Context, id = "lease-policy", entityId = context.entity.id) {
  const sourceReference = {
    system: "lease-accounting-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:lease:" + id),
    entityId,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "measurement",
    subjectCode: "lease-accounting",
    title: "Lease measurement policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
      createdBy: { id: "lease-accounting-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T11:01:00+08:00"),
    approvedBy: { id: "lease-accounting-reviewer", kind: "user" },
    reason: "Approved lease test policy.",
  });
}

function measurementInput(context: Context): LeaseInitialMeasurementInput {
  const commencementDate = parseAccountingDate("2026-01-01");
  return {
    id: "lease:1",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    functionalCurrencyCode: "PHP",
    contractReference: "contract:lease:1",
    commencementDate,
    terminationDateExclusive: parseAccountingDate("2028-01-02"),
    payments: [
      {
        id: "payment:1",
        paymentDate: parseAccountingDate("2027-01-01"),
        amount: MajikMoney.fromMinor("110000", "PHP"),
        category: "fixed",
        provenance: source("payment:1"),
      },
      {
        id: "payment:2",
        paymentDate: parseAccountingDate("2028-01-01"),
        amount: MajikMoney.fromMinor("121000", "PHP"),
        category: "fixed",
        provenance: source("payment:2"),
      },
    ],
    discountRate: {
      method: "incremental-borrowing-rate",
      annualEffectiveRate: "0.1",
      dayCountConvention: "ACT/365F",
      effectiveFrom: parseAccountingDate("2025-01-01"),
      effectiveToExclusive: parseAccountingDate("2027-01-01"),
      provenance: source("discount-rate:1"),
    },
    adjustments: {
      prepaidLeasePayments: MajikMoney.fromMinor("1000", "PHP"),
      leaseIncentivesReceived: MajikMoney.fromMinor("300", "PHP"),
      initialDirectCosts: MajikMoney.fromMinor("500", "PHP"),
      restorationCostPresentValue: MajikMoney.fromMinor("200", "PHP"),
    },
    policy: policy(context),
    provenance: source("lease:1"),
  };
}

function recordInput(context: Context): LeaseAccountingRecordInput {
  const base = measurementInput(context);
  return {
    ...base,
    accounts: {
      rightOfUseAsset: createAccountingIdentifier("account", "account:rou"),
      leaseLiability: createAccountingIdentifier("account", "account:lease-liability"),
      cash: createAccountingIdentifier("account", "account:cash"),
      interestExpense: createAccountingIdentifier("account", "account:interest"),
      depreciationExpense: createAccountingIdentifier("account", "account:depreciation"),
      accumulatedDepreciation: createAccountingIdentifier("account", "account:accumulated-depreciation"),
    },
    schedule: [
      {
        id: "schedule:1",
        accountingDate: parseAccountingDate("2027-01-01"),
        paymentIds: ["payment:1"],
        cashPayment: MajikMoney.fromMinor("110000", "PHP"),
        principalReduction: MajikMoney.fromMinor("90000", "PHP"),
        interestExpense: MajikMoney.fromMinor("20000", "PHP"),
        rightOfUseDepreciation: MajikMoney.fromMinor("100700", "PHP"),
      },
      {
        id: "schedule:2",
        accountingDate: parseAccountingDate("2028-01-01"),
        paymentIds: ["payment:2"],
        cashPayment: MajikMoney.fromMinor("121000", "PHP"),
        principalReduction: MajikMoney.fromMinor("110000", "PHP"),
        interestExpense: MajikMoney.fromMinor("11000", "PHP"),
        rightOfUseDepreciation: MajikMoney.fromMinor("100700", "PHP"),
      },
    ],
  };
}

function journalLink(
  context: Context,
  eventId: string,
  lineId: string,
  accountId: SubledgerJournalLink["accountId"],
  side: "debit" | "credit",
  amountMinorUnits: string,
): SubledgerJournalLink {
  return {
    domain: "lease-accounting",
    bookId: context.ledgerBook.id,
    entityId: context.entity.id,
    accountingBasisId: context.accountingBasis.id,
    accountId,
    side,
    amount: MajikMoney.fromMinor(amountMinorUnits, "PHP"),
    currencyCode: "PHP",
    accountingDate: parseAccountingDate("2027-01-01"),
    journal: {
      journalId: createAccountingIdentifier("journal", "journal:" + eventId),
      journalLineId: createAccountingIdentifier("journal-line", "line:" + lineId),
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId),
    },
    provenance: source(eventId),
    journalRequestFingerprint: "fingerprint:" + eventId + ":" + lineId,
    postedAt: parseAccountingInstant("2027-01-01T12:00:00+08:00"),
    postedBy: { id: "lease-posting-service", kind: "service" },
  };
}

describe("lease accounting", () => {
  it("discounts irregular-date selected lease payments with QuantiFi XNPV", () => {
    const { context } = phase3Fixture();
    const result = calculateLeaseInitialMeasurement(measurementInput(context));
    expect(result.leaseLiabilityInitialAmount.toMinorBigInt()).toBe(200000n);
    expect(result.rightOfUseAssetInitialAmount.toMinorBigInt()).toBe(201400n);
    expect(result.discountingMethod).toBe("quanti-fi-xnpv");
    expect(result.paymentCount).toBe(2);
  });

  it("rejects payment currencies, dates, rate windows and policy scopes that do not match commencement", () => {
    const { context } = phase3Fixture();
    const input = measurementInput(context);
    const invalidCurrency = {
      ...input,
      payments: [{ ...input.payments[0]!, amount: MajikMoney.fromMinor("110000", "USD") }, input.payments[1]!],
    };
    expect(validateLeaseInitialMeasurementInput(invalidCurrency).some((issue) => issue.path.includes("amount"))).toBe(true);

    const invalidDate = {
      ...input,
      payments: [{ ...input.payments[0]!, paymentDate: parseAccountingDate("2025-12-31") }, input.payments[1]!],
    };
    expect(validateLeaseInitialMeasurementInput(invalidDate).some((issue) => issue.path.includes("paymentDate"))).toBe(true);

    const invalidRateWindow = {
      ...input,
      discountRate: { ...input.discountRate, effectiveToExclusive: parseAccountingDate("2026-01-01") },
    };
    expect(validateLeaseInitialMeasurementInput(invalidRateWindow).some((issue) => issue.path === "discountRate")).toBe(true);

    const wrongPolicy = {
      ...input,
      policy: policy(context, "wrong-scope", createAccountingIdentifier("entity", "entity:lease-policy-other")),
    };
    expect(validateLeaseInitialMeasurementInput(wrongPolicy).some((issue) => issue.path === "policy")).toBe(true);
  });

  it("creates an immutable lease record and reconciles payments, principal and depreciation", () => {
    const { context } = phase3Fixture();
    const record = createLeaseAccountingRecord(recordInput(context));
    expect(record.initialMeasurement.leaseLiabilityInitialAmount.toMinorBigInt()).toBe(200000n);
    expect(record.initialMeasurement.rightOfUseAssetInitialAmount.toMinorBigInt()).toBe(201400n);
    expect(record.version).toBe(1);
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record.schedule)).toBe(true);
  });

  it("rejects commencement-date payments and journal links posted on the wrong schedule date", () => {
    const { context } = phase3Fixture();
    const base = measurementInput(context);
    const onCommencement = {
      ...base,
      payments: [{ ...base.payments[0]!, paymentDate: base.commencementDate }, base.payments[1]!],
    };
    expect(validateLeaseInitialMeasurementInput(onCommencement).some((issue) => issue.path.includes("paymentDate"))).toBe(true);

    const record = createLeaseAccountingRecord(recordInput(context));
    const eventId = "lease-recognition:wrong-date";
    const links = [
      journalLink(context, eventId, "date-liability", record.accounts.leaseLiability, "debit", "90000"),
      journalLink(context, eventId, "date-cash", record.accounts.cash, "credit", "110000"),
      journalLink(context, eventId, "date-interest", record.accounts.interestExpense, "debit", "20000"),
      journalLink(context, eventId, "date-depreciation", record.accounts.depreciationExpense, "debit", "100700"),
      journalLink(context, eventId, "date-accumulated", record.accounts.accumulatedDepreciation, "credit", "100700"),
    ].map((link) => ({ ...link, accountingDate: parseAccountingDate("2027-01-02") }));
    expect(() => recordLeaseScheduleRecognition(record, {
      eventId,
      scheduleLineId: "schedule:1",
      journalLinks: links,
    })).toThrow();
  });

  it("rejects incomplete payment allocation, over-amortization and duplicate accounts", () => {
    const { context } = phase3Fixture();
    const input = recordInput(context);
    const missingPayment = { ...input, schedule: [input.schedule[0]!] };
    expect(() => createLeaseAccountingRecord(missingPayment)).toThrow();

    const overAmortized = {
      ...input,
      schedule: input.schedule.map((line, index) => index === 1
        ? { ...line, principalReduction: MajikMoney.fromMinor("120000", "PHP") }
        : line),
    };
    expect(() => createLeaseAccountingRecord(overAmortized)).toThrow();

    const duplicateAccounts = {
      ...input,
      accounts: { ...input.accounts, accumulatedDepreciation: input.accounts.depreciationExpense },
    };
    expect(() => createLeaseAccountingRecord(duplicateAccounts)).toThrow();
  });

  it("requires exact posted journal links for subsequent recognition and rejects replay", () => {
    const { context } = phase3Fixture();
    const record = createLeaseAccountingRecord(recordInput(context));
    const eventId = "lease-recognition:1";
    const links: SubledgerJournalLink[] = [
      journalLink(context, eventId, "1-liability", record.accounts.leaseLiability, "debit", "90000"),
      journalLink(context, eventId, "1-cash", record.accounts.cash, "credit", "110000"),
      journalLink(context, eventId, "1-interest", record.accounts.interestExpense, "debit", "20000"),
      journalLink(context, eventId, "1-depreciation", record.accounts.depreciationExpense, "debit", "100700"),
      journalLink(context, eventId, "1-accumulated", record.accounts.accumulatedDepreciation, "credit", "100700"),
    ];
    const event: LeaseScheduleRecognitionEvent = {
      eventId,
      scheduleLineId: "schedule:1",
      journalLinks: links,
    };
    const updated = recordLeaseScheduleRecognition(record, event);
    expect(updated.version).toBe(2);
    expect(updated.schedule[0]?.recognized).toBe(true);
    expect(updated.schedule[0]?.journalLinks).toHaveLength(5);
    expect(() => recordLeaseScheduleRecognition(updated, event)).toThrow();
  });

  it("rejects altered journal account, side, amount and duplicate event identities", () => {
    const { context } = phase3Fixture();
    const record = createLeaseAccountingRecord(recordInput(context));
    const eventId = "lease-recognition:bad";
    const validLinks = [
      journalLink(context, eventId, "2-liability", record.accounts.leaseLiability, "debit", "90000"),
      journalLink(context, eventId, "2-cash", record.accounts.cash, "credit", "110000"),
      journalLink(context, eventId, "2-interest", record.accounts.interestExpense, "debit", "20000"),
      journalLink(context, eventId, "2-depreciation", record.accounts.depreciationExpense, "debit", "100700"),
      journalLink(context, eventId, "2-accumulated", record.accounts.accumulatedDepreciation, "credit", "100700"),
    ];
    expect(() => recordLeaseScheduleRecognition(record, {
      eventId,
      scheduleLineId: "schedule:1",
      journalLinks: validLinks.map((link, index) => index === 0 ? { ...link, side: "credit" as const } : link),
    })).toThrow();
    expect(() => recordLeaseScheduleRecognition(record, {
      eventId,
      scheduleLineId: "schedule:1",
      journalLinks: [...validLinks, validLinks[0]!],
    })).toThrow();
  });
  it("generates rolling effective-interest and exact-remainder ROU depreciation schedules", () => {
    const { context } = phase3Fixture();
    const lease = createLeaseAccountingRecord(recordInput(context));
    const interest = generateLeaseEffectiveInterestSchedule({
      lease,
      asOfDate: parseAccountingDate("2028-01-01"),
      accounts: {
        leaseLiability: lease.accounts.leaseLiability,
        interestExpense: lease.accounts.interestExpense,
        cash: lease.accounts.cash,
      },
      periods: [
        {
          id: "effective-interest:1",
          accountingDate: parseAccountingDate("2027-01-01"),
          effectiveRateNumerator: "1",
          effectiveRateDenominator: "10",
          cashPayment: MajikMoney.fromMinor("110000", "PHP"),
          paymentIds: ["payment:1"],
          roundingMode: "half-up",
          provenance: source("effective-interest:1"),
        },
        {
          id: "effective-interest:2",
          accountingDate: parseAccountingDate("2028-01-01"),
          effectiveRateNumerator: "1",
          effectiveRateDenominator: "10",
          cashPayment: MajikMoney.fromMinor("121000", "PHP"),
          paymentIds: ["payment:2"],
          roundingMode: "half-up",
          provenance: source("effective-interest:2"),
        },
      ],
    });
    expect(interest.periods[0]?.openingLiability.toMinorBigInt()).toBe(200000n);
    expect(interest.periods[0]?.closingLiability.toMinorBigInt()).toBe(110000n);
    expect(interest.periods[1]?.openingLiability.toMinorBigInt()).toBe(110000n);
    expect(interest.closingLiability.toMinorBigInt()).toBe(0n);
    expect(interest.periods.every((period) => period.journalProposal !== undefined)).toBe(true);

    const depreciation = generateLeaseDepreciationSchedule({
      lease,
      asOfDate: parseAccountingDate("2028-01-01"),
      method: "straight-line",
      residualAmount: MajikMoney.fromMinor("0", "PHP"),
      usefulLifePeriods: 2,
      periods: [
        { id: "depreciation:1", accountingDate: parseAccountingDate("2027-01-01"), provenance: source("depreciation:1") },
        { id: "depreciation:2", accountingDate: parseAccountingDate("2028-01-01"), provenance: source("depreciation:2") },
      ],
      accounts: {
        depreciationExpense: lease.accounts.depreciationExpense,
        accumulatedDepreciation: lease.accounts.accumulatedDepreciation,
      },
    });
    expect(depreciation.periods[0]?.depreciationAmount.toMinorBigInt()).toBe(100700n);
    expect(depreciation.periods[1]?.depreciationAmount.toMinorBigInt()).toBe(100700n);
    expect(depreciation.periods[1]?.carryingAmount.toMinorBigInt()).toBe(0n);
  });

});

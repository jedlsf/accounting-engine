import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
  resolveAccountingPolicyReference,
} from "../../src/index.js";
import type {
  AccountingSubledgerDomain,
  GeneralLedgerPosting,
  SubledgerJournalLink,
} from "../../src/index.js";
import {
  calculateForeignCurrencyRemeasurement,
  calculateFundBalance,
  calculateGovernmentBudgetAvailability,
  convertForeignCurrencyAmount,
  createConsolidationScope,
  createGovernmentBudgetControlSnapshot,
  createForeignCurrencyExchangeRateQuote,
  createGovernmentAccountingEffect,
  createFundDefinition,
  createIntercompanyBalanceSnapshot,
  createReportingArtifactManifest,
  findRegulatoryOverlayProfile,
  findSpecializedFrameworkProfile,
  matchIntercompanyBalances,
  projectConsolidatedBalances,
  recordTaxAssessmentResult,
  summarizeSpecializedIndustryMeasurements,
} from "../../src/core/specialized-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "specialized-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "specialized-accounting-test", kind: "user" },
  });
}

function policy(context: TestContext, id: string, subjectCode: string) {
  const sourceReference = {
    system: "specialized-accounting-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:" + id),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "measurement",
    subjectCode,
    title: "Specialized accounting test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "specialized-accounting-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "specialized-accounting-reviewer", kind: "user" },
    reason: "Approved test fixture policy reference.",
  });
}

function link(
  context: TestContext,
  domain: AccountingSubledgerDomain,
  accountId: GeneralLedgerPosting["accountId"],
  side: "debit" | "credit",
  minor: string,
  eventId: string,
): SubledgerJournalLink {
  const journalId = createAccountingIdentifier("journal", "journal:" + eventId);
  const journalLineId = createAccountingIdentifier("journal-line", "line:" + eventId);
  return {
    domain,
    bookId: context.ledgerBook.id,
    entityId: context.entity.id,
    accountingBasisId: context.accountingBasis.id,
    accountId,
    side,
    amount: MajikMoney.fromMinor(minor, "PHP"),
    currencyCode: "PHP",
    accountingDate: context.accountingDate,
    journal: {
      journalId,
      journalLineId,
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId + ":" + side),
    },
    provenance: source(eventId),
    journalRequestFingerprint: "journal:" + eventId + ":" + side,
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

describe("Specialized accounting foundations", () => {
  it("resolves an exact approved accounting policy and rejects an out-of-window date", () => {
    const { context } = phase3Fixture();
    const subjectCode = "foreign-currency-accounting";
    const approvedPolicy = policy(context, "effective", subjectCode);
    const query = {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      kind: approvedPolicy.kind,
      subjectCode,
    };

    expect(resolveAccountingPolicyReference([approvedPolicy], {
      ...query,
      asOfDate: parseAccountingDate("2026-12-30"),
    }).version).toBe(2);
    expect(() => resolveAccountingPolicyReference([approvedPolicy], {
      ...query,
      asOfDate: parseAccountingDate("2030-01-01"),
    })).toThrow();
  });

  it("converts FX amounts using rational minor units and explicit rounding", () => {
    const { context } = phase3Fixture();
    const quote = createForeignCurrencyExchangeRateQuote({
      id: "fx:1",
      sourceCurrencyCode: "PHP",
      targetCurrencyCode: "USD",
      rateDate: parseAccountingDate("2026-12-30"),
      kind: "spot",
      targetMinorNumerator: "1",
      sourceMinorDenominator: "2",
      policy: policy(context, "fx", "foreign-currency-accounting"),
      provenance: source("fx:1"),
    });
    const amount = MajikMoney.fromMinor("10001", "PHP");
    const converted = convertForeignCurrencyAmount(amount, quote, "half-up");

    expect(converted.targetAmount.toMinorBigInt()).toBe(5001n);
    const invalidSource = { ...source("invalid-fx-source"), sourceFingerprint: "" };
    expect(() => createForeignCurrencyExchangeRateQuote({
      id: "fx:invalid-source",
      sourceCurrencyCode: "PHP",
      targetCurrencyCode: "USD",
      rateDate: parseAccountingDate("2026-12-30"),
      kind: "spot",
      targetMinorNumerator: "1",
      sourceMinorDenominator: "2",
      policy: policy(context, "fx-invalid-source", "foreign-currency-accounting"),
      provenance: invalidSource,
    })).toThrow();
    const result = calculateForeignCurrencyRemeasurement(
      {
        id: "position:1",
        foreignAmount: amount,
        functionalCarryingAmount: MajikMoney.fromMinor("4900", "USD"),
        measurementDate: parseAccountingDate("2026-01-01"),
        itemSide: "asset",
        sourceReference: source("position:1"),
      },
      converted,
      "profit-or-loss",
      parseAccountingDate("2026-12-30"),
      source("remeasurement:1"),
    );
    expect(result.outcome).toBe("gain");
    expect(result.differenceAmount.toMinorBigInt()).toBe(101n);
  });

  it("matches reciprocal intercompany balances without auto-netting differences", () => {
    const { context } = phase3Fixture();
    const subsidiary = createAccountingIdentifier("entity", "entity:subsidiary");
    const subsidiaryBook = createAccountingIdentifier("book", "book:subsidiary");
    const make = (
      id: string,
      entityId: typeof context.entity.id | typeof subsidiary,
      counterpartyEntityId: typeof context.entity.id | typeof subsidiary,
      kind: "receivable" | "payable",
      minor: string,
    ) => createIntercompanyBalanceSnapshot({
      id,
      transactionReference: "IC-1",
      entityId,
      counterpartyEntityId,
      bookId: entityId === context.entity.id ? context.ledgerBook.id : subsidiaryBook,
      accountingBasisId: context.accountingBasis.id,
      kind,
      amount: MajikMoney.fromMinor(minor, "PHP"),
      accountingDate: context.accountingDate,
      sourceReference: source(id),
    });
    const left = make("left", context.entity.id, subsidiary, "receivable", "10000");
    const right = make("right", subsidiary, context.entity.id, "payable", "10000");
    const mismatch = make("right-2", subsidiary, context.entity.id, "payable", "9000");

    const matched = matchIntercompanyBalances(left, right);
    const outOfBalance = matchIntercompanyBalances(left, mismatch);

    expect(matched.status).toBe("matched");
    expect(matched.left.amount).toBeInstanceOf(MajikMoney);
    expect(matched.right.amount).toBeInstanceOf(MajikMoney);
    expect(outOfBalance.varianceMinorUnits).toBe("-1000");
  });

  it("projects pre-translated group balances only with in-scope membership and posted elimination evidence", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const subsidiary = createAccountingIdentifier("entity", "entity:subsidiary");
    const subsidiaryBook = createAccountingIdentifier("book", "book:subsidiary");
    const groupScope = createConsolidationScope({
      id: "group:2026",
      parentEntityId: context.entity.id,
      consolidationBookId: context.ledgerBook.id,
      consolidationBasisId: context.accountingBasis.id,
      reportingCurrencyCode: "PHP",
      periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
      periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
      asOfDate: context.accountingDate,
      entities: [
        {
          entityId: context.entity.id,
          bookId: context.ledgerBook.id,
          accountingBasisId: context.accountingBasis.id,
          method: "full",
          ownershipPercentageBasisPoints: 10_000,
          effectiveFrom: parseAccountingDate("2026-01-01"),
          sourceReference: source("parent"),
        },
        {
          entityId: subsidiary,
          bookId: subsidiaryBook,
          accountingBasisId: context.accountingBasis.id,
          method: "full",
          ownershipPercentageBasisPoints: 10_000,
          effectiveFrom: parseAccountingDate("2026-01-01"),
          sourceReference: source("subsidiary"),
        },
      ],
      policy: policy(context, "consolidation", "consolidation-accounting"),
      provenance: source("group"),
    });
    const component = {
      id: "component:cash",
      entityId: subsidiary,
      sourceBookId: subsidiaryBook,
      sourceBasisId: context.accountingBasis.id,
      sourceAccountId: account.id,
      consolidationAccountId: account.id,
      sourceCurrencyCode: "PHP" as const,
      sourceBalanceMinorUnits: "10000",
      reportingCurrencyCode: "PHP" as const,
      translatedBalanceMinorUnits: "10000",
      scopeMethodApplied: true,
      accountingDate: context.accountingDate,
      sourceReference: source("component"),
    };
    const elimination = {
      id: "elim:1",
      consolidationAccountId: account.id,
      signedAmountMinorUnits: "-2000",
      sourceEntityIds: [context.entity.id, subsidiary],
      sourceReference: source("elim:1"),
      journalLink: link(context, "consolidation-accounting", account.id, "credit", "2000", "elim:1"),
    };

    const [projection] = projectConsolidatedBalances(groupScope, [component], [elimination]);
    expect(projection?.consolidatedBalanceMinorUnits).toBe("8000");
    expect(projection?.eliminationSources).toHaveLength(1);
    expect(projection?.eliminationSources[0]?.journalLink.amount).toBeInstanceOf(MajikMoney);
  });

  it("calculates fund balances from posted movements and exposes source catalogues", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const fund = createFundDefinition({
      id: "fund:1",
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: account.id,
      restriction: "donor-restricted",
      openingBalance: MajikMoney.fromMinor("10000", "PHP"),
      restrictionReference: "grant:1",
      policy: policy(context, "fund", "fund-accounting"),
      provenance: source("fund:1"),
    });
    const movement = {
      id: "fund-in:1",
      kind: "contribution" as const,
      amount: MajikMoney.fromMinor("2500", "PHP"),
      accountingDate: context.accountingDate,
      journalLink: link(context, "fund-accounting", account.id, "debit", "2500", "fund-in:1"),
      sourceReference: source("fund-in:1"),
    };

    expect(calculateFundBalance(fund, [movement], context.accountingDate).closingBalanceMinorUnits).toBe("12500");

    const budget = createGovernmentBudgetControlSnapshot({
      id: "budget:1",
      agencyReference: "AGENCY",
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      authorityReference: "GAA-2026",
      appropriation: MajikMoney.fromMinor("10000", "PHP"),
      allotment: MajikMoney.fromMinor("8000", "PHP"),
      obligation: MajikMoney.fromMinor("6000", "PHP"),
      disbursement: MajikMoney.fromMinor("3000", "PHP"),
      asOfDate: context.accountingDate,
      policy: policy(context, "government", "government-accounting"),
      sourceReference: source("budget:1"),
    });
    expect(budget.appropriation).toBeInstanceOf(MajikMoney);
    expect(budget.allotment).toBeInstanceOf(MajikMoney);
    expect(calculateGovernmentBudgetAvailability(budget).unobligatedAllotmentMinorUnits).toBe("2000");

    const governmentEffect = createGovernmentAccountingEffect({
      id: "government-effect:1",
      transactionReference: "GOV-1",
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      kind: "disbursement",
      amount: MajikMoney.fromMinor("3000", "PHP"),
      accountingDate: context.accountingDate,
      authorityReference: "GAA-2026",
      accountId: account.id,
      journalLink: link(context, "government-accounting", account.id, "debit", "3000", "government-effect:1"),
      sourceReference: source("government-effect:1"),
    });
    expect(governmentEffect.amount).toBeInstanceOf(MajikMoney);
    expect(governmentEffect.journalLink.amount).toBeInstanceOf(MajikMoney);

    expect(findSpecializedFrameworkProfile("PH-COOP-PFRF-2022-25")?.effectiveDateModel).toBe("publication-and-filing-dependent");
    expect(findRegulatoryOverlayProfile("PH-IC-CL-2025-04-PFRS17-AFS")?.effectiveFrom).toBe("2027-01-01");

    const manifest = createReportingArtifactManifest({
      id: "manifest:1",
      kind: "regulatory-schedule",
      artifactSystem: "test",
      artifactReference: "report:1",
      mediaType: "application/pdf",
      contentFingerprint: "sha256:report",
      jurisdictionCode: "PH",
      periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
      periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
      asOfDate: context.accountingDate,
      generatedAt: "2026-12-30T15:00:00+08:00",
      regulatoryOverlayId: "PH-IC-CL-2025-04-PFRS17-AFS",
      policyReferences: ["policy:1"],
      sourceReferences: [source("report:source")],
      status: "prepared",
      limitations: ["Not submitted or approved by a regulator."],
    });
    expect(manifest.status).toBe("prepared");
  });

  it("records external tax results and aggregates caller-valued specialist measurements", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const taxEventId = "tax-event:1";
    const taxExpense = MajikMoney.fromMinor("2500", "PHP");
    const recorded = recordTaxAssessmentResult(
      {
        id: "assessment:1",
        jurisdictionCode: "PH",
        taxType: "current-income",
        periodStartDateInclusive: parseAccountingDate("2026-01-01"),
        periodEndDateExclusive: parseAccountingDate("2027-01-01"),
        accountingDate: context.accountingDate,
        entityId: context.entity.id,
        bookId: context.ledgerBook.id,
        accountingBasisId: context.accountingBasis.id,
        taxExpense,
        resultFingerprint: "sha256:external-assessment",
        sourceReference: source("assessment:1"),
      },
      {
        eventId: taxEventId,
        journalLinks: [
          link(context, "tax-accounting", account.id, "debit", "2500", taxEventId),
          link(context, "tax-accounting", account.id, "credit", "2500", taxEventId),
        ],
      },
      context.accountingDate,
    );
    expect(recorded.journalLinks).toHaveLength(2);
    expect(recorded.assessment.taxExpense).toBeInstanceOf(MajikMoney);

    const measurements = summarizeSpecializedIndustryMeasurements([
      {
        id: "industry:1",
        entityId: context.entity.id,
        sector: "agriculture",
        factKind: "asset",
        measuredAmount: MajikMoney.fromMinor("100", "PHP"),
        measurementDate: context.accountingDate,
        sourceReference: source("industry:1"),
      },
      {
        id: "industry:2",
        entityId: context.entity.id,
        sector: "agriculture",
        factKind: "asset",
        measuredAmount: MajikMoney.fromMinor("200", "PHP"),
        measurementDate: context.accountingDate,
        sourceReference: source("industry:2"),
      },
    ]);
    expect(measurements).toHaveLength(1);
    expect(measurements[0]?.totalMinorUnits).toBe("300");
    expect(measurements[0]?.sources).toHaveLength(2);
    expect(measurements[0]?.sources[0]?.measuredAmount).toBeInstanceOf(MajikMoney);
  });
});

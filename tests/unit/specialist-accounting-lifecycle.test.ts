import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  calculateNonControllingInterest,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createConsolidationHierarchySnapshot,
  createForeignCurrencyExchangeRateQuote,
  createForeignCurrencyInitialRecognition,
  createForeignCurrencyOpenItemSnapshot,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
  recordConsolidationOwnershipChange,
  recordForeignCurrencyRemeasurement,
  recordForeignCurrencySettlement,
  resolveConsolidationOwnership,
} from "../../src/index.js";
import type {
  AccountingPolicyReference,
  ForeignCurrencyExchangeRateQuote,
  SubledgerProvenance,
} from "../../src/index.js";
import { createAccountingTestContext } from "./accounting-test-fixtures.js";

function source(id: string): SubledgerProvenance {
  return createSubledgerProvenance({
    source: { system: "specialist-accounting-tests", type: "accounting-source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "sha256:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:00:00+08:00"),
    capturedBy: { id: "specialist-accounting-test", kind: "user" },
  });
}

function policy(
  context: ReturnType<typeof createAccountingTestContext>["context"],
  id: string,
  subjectCode: "foreign-currency-accounting" | "consolidation-accounting",
  kind: "recognition" | "measurement" = "measurement",
): AccountingPolicyReference {
  const policySource = {
    system: "specialist-accounting-tests",
    type: "policy-decision",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:" + id),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind,
    subjectCode,
    title: "Approved " + subjectCode + " policy",
    policySource,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T10:30:00+08:00"),
      createdBy: { id: "specialist-policy-creator", kind: "user" },
      source: policySource,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T10:31:00+08:00"),
    approvedBy: { id: "specialist-policy-reviewer", kind: "user" },
    reason: "Approved test-only policy decision.",
  });
}

function fxQuote(
  context: ReturnType<typeof createAccountingTestContext>["context"],
  id: string,
  rateDate: string,
  numerator: string,
  denominator: string,
  kind: ForeignCurrencyExchangeRateQuote["kind"] = "spot",
): ForeignCurrencyExchangeRateQuote {
  const policyReference = policy(context, "fx:" + id, "foreign-currency-accounting");
  return createForeignCurrencyExchangeRateQuote({
    id,
    sourceCurrencyCode: "PHP",
    targetCurrencyCode: "USD",
    rateDate: parseAccountingDate(rateDate),
    observedAt: parseAccountingInstant(rateDate + "T10:00:00+08:00"),
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    kind,
    rateConvention: "target-minor-units-per-source-minor-unit",
    targetMinorNumerator: numerator,
    sourceMinorDenominator: denominator,
    policy: policyReference,
    provenance: source("quote:" + id),
  });
}

describe("Specialist accounting lifecycles", () => {
  it("remeasures an open FX item before settlement and preserves exact carrying-value lineage", () => {
    const { context } = createAccountingTestContext();
    const positionAccountId = createAccountingIdentifier("account", "account:fx-position");
    const offsetAccountId = createAccountingIdentifier("account", "account:fx-offset");
    const cashAccountId = createAccountingIdentifier("account", "account:fx-cash");
    const gainAccountId = createAccountingIdentifier("account", "account:fx-gain");
    const lossAccountId = createAccountingIdentifier("account", "account:fx-loss");
    const ociGainAccountId = createAccountingIdentifier("account", "account:fx-oci-gain");
    const ociLossAccountId = createAccountingIdentifier("account", "account:fx-oci-loss");

    const recognition = createForeignCurrencyInitialRecognition({
      id: "fx-open-item-1",
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      functionalCurrencyCode: "USD",
      foreignAmount: MajikMoney.fromMinor("10000", "PHP"),
      itemSide: "asset",
      transactionDate: parseAccountingDate("2026-12-30"),
      spotQuote: fxQuote(context, "fx-initial", "2026-12-30", "1", "2"),
      roundingMode: "half-up",
      recognitionPolicy: policy(context, "fx-recognition", "foreign-currency-accounting", "recognition"),
      accounts: { positionAccountId, offsetAccountId },
      provenance: source("fx-recognition-event"),
    });
    expect(recognition.journalProposal.debitTotalMinorUnits).toBe("5000");
    expect(recognition.journalProposal.creditTotalMinorUnits).toBe("5000");

    const initialSnapshot = createForeignCurrencyOpenItemSnapshot(recognition);
    const remeasured = recordForeignCurrencyRemeasurement(initialSnapshot, {
      id: "fx-remeasurement-1",
      idempotencyKey: "fx-remeasurement-key-1",
      quote: fxQuote(context, "fx-closing-1", "2026-12-31", "3", "5", "closing"),
      roundingMode: "half-up",
      recognitionClassification: "profit-or-loss",
      asOfDate: parseAccountingDate("2026-12-31"),
      accounts: {
        positionAccountId,
        profitOrLossGainAccountId: gainAccountId,
        profitOrLossLossAccountId: lossAccountId,
        otherComprehensiveIncomeGainAccountId: ociGainAccountId,
        otherComprehensiveIncomeLossAccountId: ociLossAccountId,
      },
      provenance: source("fx-remeasurement-event"),
    });
    expect(remeasured.outstandingFunctionalCarryingAmount.toMinorBigInt()).toBe(6000n);
    expect(remeasured.remeasurements).toHaveLength(1);

    const settled = recordForeignCurrencySettlement(remeasured, {
      id: "fx-settlement-1",
      idempotencyKey: "fx-settlement-key-1",
      foreignAmount: MajikMoney.fromMinor("10000", "PHP"),
      settlementDate: parseAccountingDate("2027-01-01"),
      quote: fxQuote(context, "fx-settlement-quote", "2027-01-01", "7", "10"),
      roundingMode: "half-up",
      recognitionClassification: "profit-or-loss",
      carryingAllocationRoundingMode: "down",
      accounts: {
        positionAccountId,
        cashAccountId,
        profitOrLossGainAccountId: gainAccountId,
        profitOrLossLossAccountId: lossAccountId,
        otherComprehensiveIncomeGainAccountId: ociGainAccountId,
        otherComprehensiveIncomeLossAccountId: ociLossAccountId,
      },
      provenance: source("fx-settlement-event"),
    });
    expect(settled.settlements[0]?.carryingAmountDerecognized.toMinorBigInt()).toBe(6000n);
    expect(settled.settlements[0]?.exchangeDifference.toMinorBigInt()).toBe(1000n);
    expect(settled.settlements[0]?.outcome).toBe("gain");
    expect(settled.outstandingForeignAmount.toMinorBigInt()).toBe(0n);
    expect(settled.settlements[0]?.journalProposal.debitTotalMinorUnits)
      .toBe(settled.settlements[0]?.journalProposal.creditTotalMinorUnits);
  });

  it("resolves exact nested ownership, calculates NCI and retains prior ownership decisions", () => {
    const { context } = createAccountingTestContext();
    const subsidiaryA = createAccountingIdentifier("entity", "entity:specialist-a");
    const subsidiaryB = createAccountingIdentifier("entity", "entity:specialist-b");
    const hierarchy = createConsolidationHierarchySnapshot({
      id: "group-specialist",
      parentEntityId: context.entity.id,
      consolidationBookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      reportingCurrencyCode: "PHP",
      asOfDate: parseAccountingDate("2026-12-30"),
      relationships: [
        {
          id: "ownership-root-a",
          parentEntityId: context.entity.id,
          subsidiaryEntityId: subsidiaryA,
          ownershipNumerator: "80",
          ownershipDenominator: "100",
          controlConclusion: "controlled",
          method: "full",
          effectiveFrom: parseAccountingDate("2026-01-01"),
          decisionReason: "Caller-approved control decision from the group ownership register.",
          provenance: source("ownership-root-a"),
        },
        {
          id: "ownership-a-b",
          parentEntityId: subsidiaryA,
          subsidiaryEntityId: subsidiaryB,
          ownershipNumerator: "80",
          ownershipDenominator: "100",
          controlConclusion: "controlled",
          method: "full",
          effectiveFrom: parseAccountingDate("2026-01-01"),
          decisionReason: "Caller-approved subsidiary control decision from the ownership register.",
          provenance: source("ownership-a-b"),
        },
      ],
      policy: policy(context, "consolidation-policy", "consolidation-accounting"),
      provenance: source("group-hierarchy"),
    });

    const resolved = resolveConsolidationOwnership(hierarchy);
    const entityB = resolved.find((entry) => entry.entityId === subsidiaryB);
    expect(entityB?.ownershipNumerator).toBe("16");
    expect(entityB?.ownershipDenominator).toBe("25");
    expect(entityB?.effectiveOwnershipBasisPoints).toBe(6400);

    const nci = calculateNonControllingInterest({
      hierarchy,
      subsidiaryEntityId: subsidiaryB,
      attributionKind: "net-assets",
      attributableAmount: MajikMoney.fromMinor("100000", "PHP"),
      roundingMode: "half-up",
      measurementDate: hierarchy.asOfDate,
      provenance: source("nci-net-assets"),
    });
    expect(nci.nonControllingInterestAmount.toMinorBigInt()).toBe(36000n);

    const changed = recordConsolidationOwnershipChange(hierarchy, {
      eventId: "ownership-change-root-a",
      relationshipId: "ownership-root-a",
      effectiveDate: parseAccountingDate("2026-12-31"),
      newOwnershipNumerator: "75",
      newOwnershipDenominator: "100",
      newControlConclusion: "controlled",
      newMethod: "full",
      decisionReason: "Caller-approved ownership change effective on the next reporting date.",
      provenance: source("ownership-change-root-a"),
    });
    expect(changed.ownershipChanges[0]?.previousRelationship.ownershipNumerator).toBe("80");
    expect(changed.ownershipChanges[0]?.replacementRelationshipId).toBe("ownership-root-a:v2");
    expect(hierarchy.relationships[0]?.ownershipNumerator).toBe("80");
  });
});

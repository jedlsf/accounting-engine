import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../src/index.js";
import type {
  AccountingDate,
  FundMovementKind,
  FundMovementDirection,
  FundMovement,
  FundDefinition,
  FundTransferInput,
  FundRestrictionReleaseInput,
  SubledgerJournalLink,
  SubledgerProvenance,
} from "../../src/index.js";
import {
  createFundDefinition,
  projectFundBalance,
  recordFundTransfer,
  recordFundRestrictionRelease,
  reconcileFundBalanceToGeneralLedger,
} from "../../src/core/domains/fund-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string): SubledgerProvenance {
  return createSubledgerProvenance({
    source: { system: "fund-lifecycle-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "fund-lifecycle-requester", kind: "user" },
  });
}

function createPolicy(context: TestContext) {
  const sourceReference = {
    system: "fund-lifecycle-tests",
    type: "policy-reference",
    identifier: "policy:fund-accounting",
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:fund-accounting"),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "measurement",
    subjectCode: "fund-accounting",
    title: "Fund lifecycle test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "fund-lifecycle-requester", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "fund-policy-approver", kind: "user" },
    reason: "Approved fund lifecycle test policy.",
  });
}

function journalLink(
  context: TestContext,
  accountId: FundDefinition["controlAccountId"],
  amount: MajikMoney,
  eventId: string,
  accountingDate: AccountingDate,
): SubledgerJournalLink {
  return {
    domain: "fund-accounting",
    bookId: context.ledgerBook.id,
    entityId: context.entity.id,
    accountingBasisId: context.accountingBasis.id,
    accountId,
    side: "debit",
    amount,
    currencyCode: amount.currency.code,
    accountingDate,
    journal: {
      journalId: createAccountingIdentifier("journal", "journal:" + eventId),
      journalLineId: createAccountingIdentifier("journal-line", "line:" + eventId),
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId),
    },
    provenance: source(eventId),
    journalRequestFingerprint: "journal:" + eventId,
    postedAt: parseAccountingInstant(accountingDate + "T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

interface Fixture {
  readonly context: TestContext;
  readonly restrictedFund: FundDefinition;
  readonly unrestrictedFund: FundDefinition;
}

function fixture(): Fixture {
  const { context, chart } = phase3Fixture();
  const account = chart.accounts.find((candidate) => candidate.code === "1010");
  if (!account) throw new Error("Fixture account missing.");
  const approvedPolicy = createPolicy(context);
  const restrictedFund = createFundDefinition({
    id: "fund:restricted",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    controlAccountId: account.id,
    restriction: "donor-restricted",
    openingBalance: MajikMoney.fromMinor("10000", "PHP"),
    openingBalanceAsOfDate: context.accountingPeriod.startDateInclusive,
    restrictionReference: "grant:community-program",
    policy: approvedPolicy,
    provenance: source("fund:restricted"),
  });
  const unrestrictedFund = createFundDefinition({
    id: "fund:unrestricted",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    controlAccountId: account.id,
    restriction: "unrestricted",
    openingBalance: MajikMoney.fromMinor("0", "PHP"),
    openingBalanceAsOfDate: context.accountingPeriod.startDateInclusive,
    policy: approvedPolicy,
    provenance: source("fund:unrestricted"),
  });
  return { context, restrictedFund, unrestrictedFund };
}

function restrictedDestination(fund: FundDefinition): FundDefinition {
  return createFundDefinition({
    ...fund,
    id: "fund:restricted-destination",
    openingBalance: MajikMoney.fromMinor("0", "PHP"),
    provenance: source("fund:restricted-destination"),
  });
}

function movement(
  context: TestContext,
  fund: FundDefinition,
  input: {
    readonly id: string;
    readonly kind: FundMovementKind;
    readonly direction: FundMovementDirection;
    readonly amount: MajikMoney;
    readonly eventId: string;
    readonly accountingDate?: AccountingDate;
  },
): FundMovement {
  const accountingDate = input.accountingDate ?? context.accountingDate;
  return {
    id: input.id,
    fundId: fund.id,
    kind: input.kind,
    direction: input.direction,
    amount: input.amount,
    accountingDate,
    journalLink: journalLink(context, fund.controlAccountId, input.amount, input.eventId, accountingDate),
    sourceReference: source(input.eventId),
  };
}

function transferInput(
  context: TestContext,
  sourceFund: FundDefinition,
  destinationFund: FundDefinition,
  kind: "transfer" | "release",
  amount: MajikMoney,
): FundTransferInput {
  const movementKind: FundMovementKind = kind;
  return {
    id: "transfer:" + kind,
    accountingDate: context.accountingDate,
    amount,
    sourceMovement: movement(context, sourceFund, {
      id: "movement:" + kind + ":source",
      kind: movementKind,
      direction: "decrease",
      amount,
      eventId: "event:" + kind + ":source",
    }),
    destinationMovement: movement(context, destinationFund, {
      id: "movement:" + kind + ":destination",
      kind: movementKind,
      direction: "increase",
      amount,
      eventId: "event:" + kind + ":destination",
    }),
    sourcePriorMovements: [],
    destinationPriorMovements: [],
    provenance: source("event:" + kind + ":instruction"),
  };
}

describe("Fund Accounting lifecycle workflows", () => {
  it("records equal-and-opposite inter-fund transfers and recalculates both balances", () => {
    const { context, restrictedFund } = fixture();
    const destinationFund = restrictedDestination(restrictedFund);
    const input = transferInput(
      context,
      restrictedFund,
      destinationFund,
      "transfer",
      MajikMoney.fromMinor("1500", "PHP"),
    );
    const record = recordFundTransfer(restrictedFund, destinationFund, input);

    expect(record.transferKind).toBe("inter-fund-transfer");
    expect(record.sourceBalanceAfter.closingBalance.toMinorString()).toBe("8500");
    expect(record.destinationBalanceAfter.closingBalance.toMinorString()).toBe("1500");
    expect(record.sourceMovement.direction).toBe("decrease");
    expect(record.destinationMovement.direction).toBe("increase");
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record.sourceBalanceAfter.movements)).toBe(true);
  });

  it("records restriction releases only with all declared conditions and independent approvals", () => {
    const { context, restrictedFund, unrestrictedFund } = fixture();
    const base = transferInput(
      context,
      restrictedFund,
      unrestrictedFund,
      "release",
      MajikMoney.fromMinor("1200", "PHP"),
    );
    const terms = {
      id: "terms:community-grant",
      fundId: restrictedFund.id,
      authorityReference: "grant:community-program",
      effectiveFrom: parseAccountingDate("2026-01-01"),
      effectiveToExclusive: parseAccountingDate("2028-01-01"),
      requiredConditionIds: ["program-deliverables-complete", "final-report-accepted"],
      minimumApprovalCount: 1,
      policyId: restrictedFund.policy.id,
      policyVersion: restrictedFund.policy.version,
      provenance: source("terms:community-grant"),
    };
    const input: FundRestrictionReleaseInput = {
      ...base,
      terms,
      conditionEvidence: [
        {
          conditionId: "program-deliverables-complete",
          evidenceReference: "evidence:deliverables",
          satisfied: true,
          provenance: source("evidence:deliverables"),
        },
        {
          conditionId: "final-report-accepted",
          evidenceReference: "evidence:final-report",
          satisfied: true,
          provenance: source("evidence:final-report"),
        },
      ],
      approvals: [
        {
          id: "approval:finance-director",
          approvedAt: "2026-12-30T12:00:00+08:00",
          approvedBy: { id: "finance-director", kind: "user" },
          reason: "Required grant evidence was reviewed.",
          provenance: source("approval:finance-director"),
        },
      ],
    };
    const record = recordFundRestrictionRelease(restrictedFund, unrestrictedFund, input);

    expect(record.transfer.transferKind).toBe("restriction-release");
    expect(record.transfer.sourceBalanceAfter.closingBalance.toMinorString()).toBe("8800");
    expect(record.transfer.destinationBalanceAfter.closingBalance.toMinorString()).toBe("1200");
    expect(record.conditionEvidence).toHaveLength(2);
    expect(Object.isFrozen(record.approvals)).toBe(true);

    expect(() => recordFundRestrictionRelease(restrictedFund, unrestrictedFund, {
      ...input,
      conditionEvidence: input.conditionEvidence.slice(0, 1),
    })).toThrow();

    expect(() => recordFundRestrictionRelease(restrictedFund, unrestrictedFund, {
      ...input,
      approvals: [{
        ...input.approvals[0]!,
        approvedBy: { id: "fund-lifecycle-requester", kind: "user" },
      }],
    })).toThrow();

    expect(() => recordFundRestrictionRelease(restrictedFund, unrestrictedFund, {
      ...input,
      terms: {
        ...input.terms,
        requiredConditionIds: null as never,
      },
    })).toThrow();
  });

  it("rejects unequal movements, restricted-to-unrestricted bypasses, and insufficient source funds", () => {
    const { context, restrictedFund, unrestrictedFund } = fixture();
    const destinationFund = restrictedDestination(restrictedFund);
    const input = transferInput(
      context,
      restrictedFund,
      destinationFund,
      "transfer",
      MajikMoney.fromMinor("1500", "PHP"),
    );
    expect(() => recordFundTransfer(restrictedFund, destinationFund, {
      ...input,
      destinationMovement: {
        ...input.destinationMovement,
        amount: MajikMoney.fromMinor("1499", "PHP"),
      },
    })).toThrow();

    expect(() => recordFundTransfer(restrictedFund, unrestrictedFund, input)).toThrow();

    const futureMovement = movement(context, restrictedFund, {
      id: "movement:future-prior",
      kind: "adjustment",
      direction: "increase",
      amount: MajikMoney.fromMinor("10", "PHP"),
      eventId: "event:future-prior",
      accountingDate: parseAccountingDate("2027-01-01"),
    });
    expect(() => recordFundTransfer(restrictedFund, destinationFund, {
      ...input,
      sourcePriorMovements: [futureMovement],
    })).toThrow();

    expect(() => recordFundTransfer(restrictedFund, destinationFund, {
      ...input,
      amount: MajikMoney.fromMinor("10001", "PHP"),
      sourceMovement: {
        ...input.sourceMovement,
        amount: MajikMoney.fromMinor("10001", "PHP"),
        journalLink: {
          ...input.sourceMovement.journalLink,
          amount: MajikMoney.fromMinor("10001", "PHP"),
        },
      },
      destinationMovement: {
        ...input.destinationMovement,
        amount: MajikMoney.fromMinor("10001", "PHP"),
        journalLink: {
          ...input.destinationMovement.journalLink,
          amount: MajikMoney.fromMinor("10001", "PHP"),
        },
      },
    })).toThrow();
  });

  it("reconciles a fund projection to an exact normalized General Ledger balance", () => {
    const { context, restrictedFund } = fixture();
    const projection = projectFundBalance(restrictedFund, [], context.accountingDate);
    const matching = reconcileFundBalanceToGeneralLedger(projection, {
      fundId: restrictedFund.id,
      entityId: restrictedFund.entityId,
      bookId: restrictedFund.bookId,
      accountingBasisId: restrictedFund.accountingBasisId,
      controlAccountId: restrictedFund.controlAccountId,
      currencyCode: "PHP",
      asOfDate: context.accountingDate,
      fundBalanceEquivalent: MajikMoney.fromMinor("10000", "PHP"),
      ledgerRevision: 7,
      provenance: source("gl:snapshot"),
    });
    expect(matching.status).toBe("matched");
    expect(matching.variance.toMinorString()).toBe("0");
    expect(matching.fundProjection).not.toBe(projection);
    expect(matching.fundProjection.closingBalance).not.toBe(projection.closingBalance);
    expect(Object.isFrozen(matching.fundProjection)).toBe(true);
    expect(Object.isFrozen(matching.fundProjection.movements)).toBe(true);

    const outOfBalance = reconcileFundBalanceToGeneralLedger(projection, {
      fundId: restrictedFund.id,
      entityId: restrictedFund.entityId,
      bookId: restrictedFund.bookId,
      accountingBasisId: restrictedFund.accountingBasisId,
      controlAccountId: restrictedFund.controlAccountId,
      currencyCode: "PHP",
      asOfDate: context.accountingDate,
      fundBalanceEquivalent: MajikMoney.fromMinor("9999", "PHP"),
      ledgerRevision: 8,
      provenance: source("gl:snapshot:mismatch"),
    });
    expect(outOfBalance.status).toBe("out-of-balance");
    expect(outOfBalance.variance.toMinorString()).toBe("-1");
    expect(() => reconcileFundBalanceToGeneralLedger(projection, {
      ...matching.generalLedgerBalance,
      fundId: "fund:another-fund",
    })).toThrow();

    const alteredProjection = {
      ...projection,
      closingBalance: MajikMoney.fromMinor("10001", "PHP"),
    };
    expect(() => reconcileFundBalanceToGeneralLedger(
      alteredProjection,
      matching.generalLedgerBalance,
    )).toThrow();

    expect(() => reconcileFundBalanceToGeneralLedger({
      ...projection,
      movements: [null],
      movementCount: 1,
    } as never, matching.generalLedgerBalance)).toThrow();

    expect(() => reconcileFundBalanceToGeneralLedger({
      ...projection,
      increases: MajikMoney.fromMinor("10", "PHP"),
      closingBalance: MajikMoney.fromMinor("10010", "PHP"),
    }, matching.generalLedgerBalance)).toThrow();
  });
});

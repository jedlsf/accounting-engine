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
import type { AccountingDate, GeneralLedgerPosting, SubledgerJournalLink } from "../../src/index.js";
import {
  calculateGovernmentBudgetAvailability,
  createGovernmentAccountingEffect,
  createGovernmentBudgetControlSnapshot,
  validateGovernmentAccountingEffect,
  validateGovernmentBudgetControlSnapshot,
} from "../../src/core/domains/government-accounting/index.js";
import type {
  GovernmentAccountingEffect,
  GovernmentBudgetControlSnapshot,
} from "../../src/core/domains/government-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "government-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "government-accounting-test", kind: "user" },
  });
}

function policy(context: TestContext, id = "government") {
  const sourceReference = {
    system: "government-accounting-tests",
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
    subjectCode: "government-accounting",
    title: "Government accounting test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "government-accounting-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "government-accounting-reviewer", kind: "user" },
    reason: "Approved test fixture policy reference.",
  });
}

function link(
  context: TestContext,
  accountId: GeneralLedgerPosting["accountId"],
  amount: MajikMoney,
  eventId: string,
  accountingDate: AccountingDate = context.accountingDate,
): SubledgerJournalLink {
  return {
    domain: "government-accounting",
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
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

function fixture() {
  const { context, chart } = phase3Fixture();
  const account = chart.accounts.find((candidate) => candidate.code === "1010");
  if (!account) throw new Error("Fixture account missing.");
  const snapshot = createGovernmentBudgetControlSnapshot({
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
    policy: policy(context),
    sourceReference: source("budget:1"),
  });
  return { context, account, snapshot };
}

function effectInput(
  context: TestContext,
  accountId: GeneralLedgerPosting["accountId"],
): GovernmentAccountingEffect {
  const amount = MajikMoney.fromMinor("3000", "PHP");
  const eventId = "government-effect:1";
  return {
    id: "government-effect:1",
    transactionReference: "GOV-1",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "disbursement",
    amount,
    accountingDate: context.accountingDate,
    authorityReference: "GAA-2026",
    accountId,
    policy: policy(context),
    journalLink: link(context, accountId, amount, eventId),
    sourceReference: source(eventId),
  };
}

describe("Government Accounting", () => {
  it("creates immutable caller-supplied budget-control snapshots", () => {
    const { snapshot } = fixture();
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.appropriation)).toBe(true);
    expect(Object.isFrozen(snapshot.policy)).toBe(true);
    expect(snapshot.appropriation.toMinorString()).toBe("10000");
    expect(snapshot.disbursement.toMinorString()).toBe("3000");
  });

  it("calculates exact budget availability in MajikMoney minor units", () => {
    const { snapshot } = fixture();
    const availability = calculateGovernmentBudgetAvailability(snapshot);
    expect(availability.unobligatedAppropriation.toMinorString()).toBe("2000");
    expect(availability.unobligatedAllotment.toMinorString()).toBe("2000");
    expect(availability.unpaidObligations.toMinorString()).toBe("3000");
    expect(availability.disbursed.toMinorString()).toBe("3000");
    expect(Object.isFrozen(availability)).toBe(true);
    expect(Object.isFrozen(availability.unobligatedAppropriation)).toBe(true);
  });

  it("rejects budget snapshots with invalid sequence, currency, source or policy scope", () => {
    const { snapshot } = fixture();
    expect(() => createGovernmentBudgetControlSnapshot({
      ...snapshot,
      allotment: MajikMoney.fromMinor("10001", "PHP"),
    })).toThrow();
    expect(() => createGovernmentBudgetControlSnapshot({
      ...snapshot,
      disbursement: MajikMoney.fromMinor("1", "USD"),
    })).toThrow();
    expect(() => createGovernmentBudgetControlSnapshot({
      ...snapshot,
      policy: { ...snapshot.policy, subjectCode: "fund-accounting" },
    })).toThrow();
    expect(() => createGovernmentBudgetControlSnapshot({
      ...snapshot,
      sourceReference: null as never,
    })).toThrow();
  });

  it("validates and freezes posted government effects with exact journal evidence", () => {
    const { context, account } = fixture();
    const input = effectInput(context, account.id);
    expect(validateGovernmentAccountingEffect(input)).toHaveLength(0);
    const effect = createGovernmentAccountingEffect(input);
    expect(Object.isFrozen(effect)).toBe(true);
    expect(Object.isFrozen(effect.journalLink)).toBe(true);
    expect(Object.isFrozen(effect.policy)).toBe(true);
    expect(effect.amount.toMinorString()).toBe("3000");
    expect(effect.journalLink.amount).toBeInstanceOf(MajikMoney);
  });

  it("rejects effects whose journal line differs in scope, account, amount, currency or source", () => {
    const { context, account } = fixture();
    const input = effectInput(context, account.id);
    expect(() => createGovernmentAccountingEffect({
      ...input,
      amount: MajikMoney.fromMinor("3001", "PHP"),
    })).toThrow();
    expect(() => createGovernmentAccountingEffect({
      ...input,
      accountId: createAccountingIdentifier("account", "account:other"),
    })).toThrow();
    expect(() => createGovernmentAccountingEffect({
      ...input,
      amount: MajikMoney.fromMinor("3000", "USD"),
    })).toThrow();
    expect(() => createGovernmentAccountingEffect({
      ...input,
      journalLink: { ...input.journalLink, domain: "fund-accounting" },
    })).toThrow();
    expect(() => createGovernmentAccountingEffect({
      ...input,
      journalLink: { ...input.journalLink, provenance: source("different-event") },
    })).toThrow();
    expect(() => createGovernmentAccountingEffect({
      ...input,
      policy: { ...input.policy, subjectCode: "tax-accounting" },
    })).toThrow();
  });

  it("returns validation findings for malformed nested and out-of-range input without dereferencing it", () => {
    const { context, account, snapshot } = fixture();
    const malformed = {
      ...effectInput(context, account.id),
      journalLink: null,
    } as unknown as GovernmentAccountingEffect;
    expect(validateGovernmentAccountingEffect(malformed).length).toBeGreaterThan(0);
    expect(() => createGovernmentAccountingEffect(malformed)).toThrow();

    const malformedSnapshot = {
      ...snapshot,
      appropriation: undefined,
    } as unknown as GovernmentBudgetControlSnapshot;
    expect(validateGovernmentBudgetControlSnapshot(malformedSnapshot).length).toBeGreaterThan(0);
    expect(() => calculateGovernmentBudgetAvailability(malformedSnapshot)).toThrow();
  });

  it("rejects budget snapshots whose approved policy is no longer effective", () => {
    const { snapshot } = fixture();
    expect(() => createGovernmentBudgetControlSnapshot({
      ...snapshot,
      asOfDate: parseAccountingDate("2030-01-01"),
    })).toThrow();
  });
});

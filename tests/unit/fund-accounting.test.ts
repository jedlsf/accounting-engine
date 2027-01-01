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
import { createFundDefinition, createFundMovement, projectFundBalance } from "../../src/core/domains/fund-accounting/index.js";
import type { FundMovement } from "../../src/core/domains/fund-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "fund-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "fund-accounting-test", kind: "user" },
  });
}

function policy(context: TestContext) {
  const sourceReference = {
    system: "fund-accounting-tests",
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
    title: "Fund accounting test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "fund-accounting-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "fund-accounting-reviewer", kind: "user" },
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

function fixture() {
  const { context, chart } = phase3Fixture();
  const account = chart.accounts.find((candidate) => candidate.code === "1010");
  if (!account) throw new Error("Fixture account missing.");
  const fund = createFundDefinition({
    id: "fund:community-program",
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    controlAccountId: account.id,
    restriction: "donor-restricted",
    openingBalance: MajikMoney.fromMinor("10000", "PHP"),
    openingBalanceAsOfDate: context.accountingPeriod.startDateInclusive,
    restrictionReference: "grant:community-program",
    policy: policy(context),
    provenance: source("fund:community-program"),
  });
  return { context, account, fund };
}

function movement(
  context: TestContext,
  accountId: GeneralLedgerPosting["accountId"],
  input: {
    id: string;
    kind: "contribution" | "funded-expense" | "adjustment";
    direction: "increase" | "decrease";
    amount: MajikMoney;
    eventId?: string;
    accountingDate?: AccountingDate;
  },
): FundMovement {
  const eventId = input.eventId ?? input.id;
  const accountingDate = input.accountingDate ?? context.accountingDate;
  return {
    id: input.id,
    fundId: "fund:community-program",
    kind: input.kind,
    direction: input.direction,
    amount: input.amount,
    accountingDate,
    journalLink: link(context, accountId, input.amount, eventId, accountingDate),
    sourceReference: source(eventId),
  };
}

describe("Fund Accounting", () => {
  it("creates an immutable fund definition with approved policy and restriction evidence", () => {
    const { fund } = fixture();
    expect(Object.isFrozen(fund)).toBe(true);
    expect(Object.isFrozen(fund.openingBalance)).toBe(true);
    expect(fund.openingBalance.toMinorString()).toBe("10000");
    expect(fund.restrictionReference).toBe("grant:community-program");
    expect(() => createFundDefinition({ ...fund, restrictionReference: "" })).toThrow();
  });

  it("rejects definitions with mismatched policy scope or missing restriction references", () => {
    const { fund } = fixture();
    expect(() => createFundDefinition({
      ...fund,
      policy: { ...fund.policy, subjectCode: "government-accounting" },
    })).toThrow();
    expect(() => createFundDefinition({
      ...fund,
      restriction: "statutory-restricted",
      restrictionReference: "",
    })).toThrow();
    expect(() => createFundDefinition({
      ...fund,
      openingBalance: MajikMoney.fromMinor("-1", "PHP"),
    })).toThrow();
  });

  it("creates movements only when exact posted journal and source evidence match", () => {
    const { context, account, fund } = fixture();
    const input = movement(context, account.id, {
      id: "fund-movement:contribution",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("2500", "PHP"),
    });
    const created = createFundMovement(fund, input);
    expect(Object.isFrozen(created)).toBe(true);
    expect(Object.isFrozen(created.journalLink)).toBe(true);
    expect(created.journalLink.amount).toBeInstanceOf(MajikMoney);
    expect(() => createFundMovement(fund, {
      ...input,
      amount: MajikMoney.fromMinor("2501", "PHP"),
    })).toThrow();
    expect(() => createFundMovement(fund, {
      ...input,
      journalLink: { ...input.journalLink, accountId: createAccountingIdentifier("account", "account:other") },
    })).toThrow();
  });

  it("projects exact cut-off balances using BigInt minor units and preserves movement lineage", () => {
    const { context, account, fund } = fixture();
    const increase = movement(context, account.id, {
      id: "fund-movement:contribution",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("2500", "PHP"),
    });
    const decrease = movement(context, account.id, {
      id: "fund-movement:expense",
      kind: "funded-expense",
      direction: "decrease",
      amount: MajikMoney.fromMinor("1200", "PHP"),
    });
    const future = movement(context, account.id, {
      id: "fund-movement:future",
      kind: "adjustment",
      direction: "increase",
      amount: MajikMoney.fromMinor("999", "PHP"),
      accountingDate: parseAccountingDate("2027-01-01"),
    });
    const projection = projectFundBalance(fund, [increase, decrease, future], context.accountingDate);
    expect(projection.openingBalance.toMinorString()).toBe("10000");
    expect(projection.increases.toMinorString()).toBe("2500");
    expect(projection.decreases.toMinorString()).toBe("1200");
    expect(projection.closingBalance.toMinorString()).toBe("11300");
    expect(projection.movementCount).toBe(2);
    expect(projection.movements.map((item) => item.id)).toEqual(["fund-movement:contribution", "fund-movement:expense"]);
    expect(Object.isFrozen(projection)).toBe(true);
    expect(Object.isFrozen(projection.movements)).toBe(true);
    expect(projection.movements[0]?.journalLink.amount).toBeInstanceOf(MajikMoney);
  });

  it("rejects duplicated movement identities and reuse of a posted journal line", () => {
    const { context, account, fund } = fixture();
    const first = movement(context, account.id, {
      id: "fund-movement:one",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("100", "PHP"),
      eventId: "shared-event",
    });
    const second = movement(context, account.id, {
      id: "fund-movement:two",
      kind: "adjustment",
      direction: "increase",
      amount: MajikMoney.fromMinor("100", "PHP"),
      eventId: "shared-event",
    });
    expect(() => projectFundBalance(fund, [first, first], context.accountingDate)).toThrow();
    expect(() => projectFundBalance(fund, [first, second], context.accountingDate)).toThrow();
  });

  it("rejects out-of-range balances, wrong currency, wrong scope and pre-opening movements", () => {
    const { context, account, fund } = fixture();
    const expense = movement(context, account.id, {
      id: "fund-movement:overdraw",
      kind: "funded-expense",
      direction: "decrease",
      amount: MajikMoney.fromMinor("10001", "PHP"),
    });
    expect(() => projectFundBalance(fund, [expense], context.accountingDate)).toThrow();

    const foreignCurrency = movement(context, account.id, {
      id: "fund-movement:foreign",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("10", "USD"),
    });
    expect(() => projectFundBalance(fund, [foreignCurrency], context.accountingDate)).toThrow();

    const preOpening = movement(context, account.id, {
      id: "fund-movement:pre-opening",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("10", "PHP"),
      accountingDate: parseAccountingDate("2019-12-31"),
    });
    expect(() => projectFundBalance(fund, [preOpening], context.accountingDate)).toThrow();
  });

  it("rejects malformed and over-sized movement histories", () => {
    const { context, account, fund } = fixture();
    expect(() => projectFundBalance(fund, null as never, context.accountingDate)).toThrow();
    const validMovement = movement(context, account.id, {
      id: "fund-movement:malformed",
      kind: "contribution",
      direction: "increase",
      amount: MajikMoney.fromMinor("10", "PHP"),
    });
    expect(() => projectFundBalance(
      fund,
      [{ ...validMovement, amount: undefined } as never],
      context.accountingDate,
    )).toThrow();
    expect(() => projectFundBalance(
      fund,
      Array.from({ length: 100_001 }, (_, index) => ({ id: "unused:" + index })) as never,
      context.accountingDate,
    )).toThrow();
  });
});

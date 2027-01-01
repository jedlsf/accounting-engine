import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createIntercompanyBalanceSnapshot,
  createIntercompanyLedgerSnapshot,
  createSubledgerProvenance,
  matchIntercompanyBalances,
  parseAccountingDate,
  parseAccountingInstant,
  reconcileIntercompanyBalances,
  recordIntercompanyBalance,
  recordIntercompanyConfirmation,
  recordIntercompanySettlement,
  validateIntercompanyBalanceSnapshot,
} from "../../src/index.js";
import type {
  AccountingBasisId,
  AccountingEntityId,
  AccountingPeriodReference,
  AccountingIdentifier,
  LedgerBookId,
  IntercompanyBalanceInput,
  IntercompanySettlementInput,
} from "../../src/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type Fixture = ReturnType<typeof phase3Fixture>;

interface BookScope {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly accountingPeriod: AccountingPeriodReference;
}

interface BalanceOptions {
  readonly counterpartyEntityId?: AccountingEntityId;
  readonly transactionReference?: string;
  readonly kind?: "receivable" | "payable";
  readonly balanceSide?: "debit" | "credit";
  readonly amountMinor?: string;
  readonly currencyCode?: string;
  readonly accountingDate?: string;
  readonly asOfDate?: string;
  readonly accountId?: AccountingIdentifier<"account">;
}

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "intercompany-accounting-tests", type: "source-event", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "intercompany-accounting-test", kind: "user" },
  });
}

function policy(scope: BookScope, id: string) {
  const policySource = {
    system: "intercompany-accounting-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:intercompany:" + id),
    entityId: scope.entityId,
    bookId: scope.bookId,
    accountingBasisId: scope.accountingBasisId,
    kind: "measurement",
    subjectCode: "intercompany-accounting",
    title: "Intercompany accounting policy",
    policySource,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
      createdBy: { id: "intercompany-policy-creator", kind: "user" },
      source: policySource,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T11:01:00+08:00"),
    approvedBy: { id: "intercompany-policy-reviewer", kind: "user" },
    reason: "Approved test policy fixture.",
  });
}

function journalLink(input: {
  readonly scope: BookScope;
  readonly id: string;
  readonly accountId: AccountingIdentifier<"account">;
  readonly side: "debit" | "credit";
  readonly amount: MajikMoney;
  readonly currencyCode: string;
  readonly accountingDate: string;
  readonly provenance: ReturnType<typeof source>;
}) {
  return {
    domain: "intercompany-accounting" as const,
    entityId: input.scope.entityId,
    bookId: input.scope.bookId,
    accountingBasisId: input.scope.accountingBasisId,
    accountId: input.accountId,
    side: input.side,
    amount: input.amount,
    currencyCode: input.currencyCode,
    accountingDate: parseAccountingDate(input.accountingDate),
    journal: {
      journalId: createAccountingIdentifier("journal", "journal:" + input.id),
      journalLineId: createAccountingIdentifier("journal-line", "line:" + input.id),
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + input.id),
    },
    provenance: input.provenance,
    journalRequestFingerprint: "journal-request:" + input.id,
    postedAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
    postedBy: { id: "intercompany-posting-service", kind: "service" as const },
  };
}

function makeBalance(id: string, scope: BookScope, options: BalanceOptions = {}) {
  const amount = MajikMoney.fromMinor(options.amountMinor ?? "10000", options.currencyCode ?? "PHP");
  const currencyCode = options.currencyCode ?? "PHP";
  const accountingDate = options.accountingDate ?? "2026-12-30";
  const asOfDate = options.asOfDate ?? "2026-12-30";
  const accountId = options.accountId ?? createAccountingIdentifier("account", "account:intercompany:" + id);
  const sourceReference = source("balance-source:" + id);
  const input: IntercompanyBalanceInput = {
    id,
    transactionReference: options.transactionReference ?? "intercompany-transaction:1001",
    entityId: scope.entityId,
    counterpartyEntityId: options.counterpartyEntityId ?? createAccountingIdentifier("entity", "entity:partner"),
    bookId: scope.bookId,
    accountingBasisId: scope.accountingBasisId,
    accountingPeriod: scope.accountingPeriod,
    accountId,
    kind: options.kind ?? "receivable",
    balanceSide: options.balanceSide ?? "debit",
    currencyCode,
    accountingDate: parseAccountingDate(accountingDate),
    asOfDate: parseAccountingDate(asOfDate),
    originalAmount: amount,
    journalLink: journalLink({
      scope,
      id: "original:" + id,
      accountId,
      side: options.balanceSide ?? "debit",
      amount,
      currencyCode,
      accountingDate,
      provenance: sourceReference,
    }),
    sourceReference,
    policy: policy(scope, id),
  };
  return createIntercompanyBalanceSnapshot(input);
}

function settlement(balance: ReturnType<typeof makeBalance>, id: string, amountMinor = "2000"): IntercompanySettlementInput {
  const amount = MajikMoney.fromMinor(amountMinor, balance.currencyCode);
  const provenance = source("settlement-event:" + id);
  return {
    id,
    idempotencyKey: "settlement-key:" + id,
    settlementReference: "remittance:" + id,
    settlementDate: balance.accountingDate,
    amount,
    journalLink: journalLink({
      scope: {
        entityId: balance.entityId,
        bookId: balance.bookId,
        accountingBasisId: balance.accountingBasisId,
        accountingPeriod: balance.accountingPeriod,
      },
      id: "settlement:" + id,
      accountId: balance.accountId,
      side: balance.balanceSide === "debit" ? "credit" : "debit",
      amount,
      currencyCode: balance.currencyCode,
      accountingDate: balance.accountingDate,
      provenance,
    }),
    provenance,
  };
}

function baseScope(fixture: Fixture): BookScope {
  return {
    entityId: fixture.context.entity.id,
    bookId: fixture.context.ledgerBook.id,
    accountingBasisId: fixture.context.accountingBasis.id,
    accountingPeriod: fixture.context.accountingPeriod,
  };
}

function partnerScope(fixture: Fixture): BookScope {
  const bookId = createAccountingIdentifier("book", "book:intercompany-partner");
  const accountingBasisId = createAccountingIdentifier("basis", "basis:intercompany-partner");
  const period: AccountingPeriodReference = Object.freeze({
    ...fixture.context.accountingPeriod,
    id: createAccountingIdentifier("period", "period:intercompany-partner-2026-12"),
    bookId,
  });
  return {
    entityId: createAccountingIdentifier("entity", "entity:partner"),
    bookId,
    accountingBasisId,
    accountingPeriod: period,
  };
}

describe("intercompany accounting", () => {
  it("creates an immutable, fully scoped balance with the original posted journal evidence", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:1", baseScope(fixture));

    expect(balance.outstandingAmount.toMinorBigInt()).toBe(10_000n);
    expect(balance.accountingPeriod.id).toBe(fixture.context.accountingPeriod.id);
    expect(balance.journalLink.accountId).toBe(balance.accountId);
    expect(balance.version).toBe(1);
    expect(Object.isFrozen(balance)).toBe(true);
    expect(Object.isFrozen(balance.originalAmount)).toBe(true);
  });

  it("rejects an original journal link with the wrong account, side, date, or source event", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:2", baseScope(fixture));
    const malformed = {
      ...balance,
      journalLink: {
        ...balance.journalLink,
        side: "credit" as const,
      },
    };

    expect(() => matchIntercompanyBalances(balance, malformed)).toThrow();
  });

  it("imports balances into an entity/book/basis/period ledger with idempotent source replay", () => {
    const fixture = phase3Fixture();
    const scope = baseScope(fixture);
    const balance = makeBalance("ic:balance:3", scope);
    const ledger = createIntercompanyLedgerSnapshot({
      id: "ic:ledger:2026-12",
      entityId: scope.entityId,
      bookId: scope.bookId,
      accountingBasisId: scope.accountingBasisId,
      functionalCurrencyCode: "PHP",
      asOfDate: parseAccountingDate("2026-12-30"),
      accountingPeriod: scope.accountingPeriod,
    });

    const imported = recordIntercompanyBalance(ledger, balance);
    const initialReplay = recordIntercompanyBalance(imported.ledger, balance);
    const successorBalance = recordIntercompanySettlement(
      balance,
      settlement(balance, "ic:settlement:ledger-update", "1000"),
    ).balance;
    const updated = recordIntercompanyBalance(imported.ledger, successorBalance);
    const successorReplay = recordIntercompanyBalance(updated.ledger, successorBalance);

    expect(imported.outcome).toBe("imported");
    expect(imported.ledger.balances).toHaveLength(1);
    expect(imported.ledger.version).toBe(2);
    expect(initialReplay.outcome).toBe("replayed");
    expect(initialReplay.ledger.version).toBe(2);
    expect(updated.outcome).toBe("updated");
    expect(updated.ledger.balances[0]?.outstandingAmount.toMinorBigInt()).toBe(9000n);
    expect(updated.ledger.version).toBe(3);
    expect(successorReplay.outcome).toBe("replayed");
    expect(successorReplay.ledger.version).toBe(3);
    expect(() => recordIntercompanyBalance(imported.ledger, makeBalance("ic:balance:3", scope, { amountMinor: "9000" }))).toThrow();
    expect(() => recordIntercompanyBalance(ledger, makeBalance("ic:balance:other-as-of", scope, {
      asOfDate: "2026-12-29",
    }))).toThrow();
  });

  it("supports prior-period balances and settlements in a current-period as-of snapshot", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:prior-period", baseScope(fixture), {
      accountingDate: "2026-11-20",
      asOfDate: "2026-12-30",
    });
    expect(balance.accountingDate).toBe("2026-11-20");
    expect(balance.asOfDate).toBe("2026-12-30");

    const priorSettlement = settlement(balance, "ic:settlement:prior-period", "1500");
    const updated = recordIntercompanySettlement(balance, priorSettlement).balance;
    expect(updated.outstandingAmount.toMinorBigInt()).toBe(8500n);

    expect(() => makeBalance("ic:balance:outside-period", baseScope(fixture), {
      accountingDate: "2026-11-20",
      asOfDate: "2027-01-01",
    })).toThrow();
  });

  it("matches reciprocal entities and preserves the exact right-minus-left variance", () => {
    const fixture = phase3Fixture();
    const leftScope = baseScope(fixture);
    const rightScope = partnerScope(fixture);
    const left = makeBalance("ic:left:1", leftScope, {
      counterpartyEntityId: rightScope.entityId,
      kind: "receivable",
      balanceSide: "debit",
    });
    const right = makeBalance("ic:right:1", rightScope, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
    });

    expect(matchIntercompanyBalances(left, right).status).toBe("matched");
    const smallerRight = makeBalance("ic:right:2", rightScope, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
      amountMinor: "9000",
    });
    const mismatch = matchIntercompanyBalances(left, smallerRight);
    expect(mismatch.status).toBe("out-of-balance");
    expect(mismatch.varianceMinorUnits).toBe("-1000");
    expect(mismatch.exceptions.map((item) => item.code)).toContain("out-of-balance");
  });

  it("retains period and currency mismatches rather than attempting implicit conversion", () => {
    const fixture = phase3Fixture();
    const leftScope = baseScope(fixture);
    const rightScope = partnerScope(fixture);
    const left = makeBalance("ic:left:period", leftScope, { counterpartyEntityId: rightScope.entityId });
    const shiftedPeriod: AccountingPeriodReference = Object.freeze({
      ...rightScope.accountingPeriod,
      startDateInclusive: parseAccountingDate("2026-11-01"),
    });
    const wrongPeriod = makeBalance("ic:right:period", { ...rightScope, accountingPeriod: shiftedPeriod }, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
    });
    expect(matchIntercompanyBalances(left, wrongPeriod).status).toBe("period-mismatch");

    const wrongCurrency = makeBalance("ic:right:currency", rightScope, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
      currencyCode: "USD",
    });
    expect(matchIntercompanyBalances(left, wrongCurrency).status).toBe("currency-mismatch");

    const wrongPeriodAndCurrency = makeBalance("ic:right:period-currency", {
      ...rightScope,
      accountingPeriod: shiftedPeriod,
    }, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
      currencyCode: "USD",
    });
    const combined = matchIntercompanyBalances(left, wrongPeriodAndCurrency);
    expect(combined.exceptions.map((item) => item.code)).toContain("period-mismatch");
    expect(combined.exceptions.map((item) => item.code)).toContain("currency-mismatch");
    expect(combined.varianceMinorUnits).toBeUndefined();
  });

  it("records reciprocal confirmations and exposes pending, confirmed, disputed, and mismatch states", () => {
    const fixture = phase3Fixture();
    const leftScope = baseScope(fixture);
    const rightScope = partnerScope(fixture);
    const left = makeBalance("ic:left:confirm", leftScope, { counterpartyEntityId: rightScope.entityId });
    const right = makeBalance("ic:right:confirm", rightScope, {
      counterpartyEntityId: leftScope.entityId,
      kind: "payable",
      balanceSide: "credit",
    });

    expect(matchIntercompanyBalances(left, right).confirmationStatus).toBe("pending");
    const leftConfirmed = recordIntercompanyConfirmation(left, {
      id: "ic:confirmation:left",
      confirmedByEntityId: rightScope.entityId,
      confirmedAmount: MajikMoney.fromMinor("10000", "PHP"),
      asOfDate: left.asOfDate,
      status: "confirmed",
      provenance: source("confirmation:left"),
    }).balance;
    const rightConfirmed = recordIntercompanyConfirmation(right, {
      id: "ic:confirmation:right",
      confirmedByEntityId: leftScope.entityId,
      confirmedAmount: MajikMoney.fromMinor("10000", "PHP"),
      asOfDate: right.asOfDate,
      status: "confirmed",
      provenance: source("confirmation:right"),
    }).balance;
    expect(matchIntercompanyBalances(leftConfirmed, rightConfirmed).confirmationStatus).toBe("confirmed");

    const mismatchConfirmation = recordIntercompanyConfirmation(left, {
      id: "ic:confirmation:mismatch",
      confirmedByEntityId: rightScope.entityId,
      confirmedAmount: MajikMoney.fromMinor("9000", "PHP"),
      asOfDate: left.asOfDate,
      status: "confirmed",
      provenance: source("confirmation:mismatch"),
    }).balance;
    expect(matchIntercompanyBalances(mismatchConfirmation, rightConfirmed).confirmationStatus).toBe("mismatch");

    const disputed = recordIntercompanyConfirmation(left, {
      id: "ic:confirmation:disputed",
      confirmedByEntityId: rightScope.entityId,
      confirmedAmount: MajikMoney.fromMinor("10000", "PHP"),
      asOfDate: left.asOfDate,
      status: "disputed",
      provenance: source("confirmation:disputed"),
    }).balance;
    expect(matchIntercompanyBalances(disputed, rightConfirmed).confirmationStatus).toBe("disputed");
  });

  it("applies partial settlements, recomputes outstanding amounts, and replays identical events", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:settlement", baseScope(fixture));
    const event = settlement(balance, "ic:settlement:1", "2500");

    const result = recordIntercompanySettlement(balance, event);
    const replay = recordIntercompanySettlement(result.balance, event);

    expect(result.outcome).toBe("settled");
    expect(result.balance.outstandingAmount.toMinorBigInt()).toBe(7500n);
    expect(result.balance.settlements).toHaveLength(1);
    expect(result.balance.version).toBe(2);
    expect(replay.outcome).toBe("replayed");
    expect(replay.balance.version).toBe(2);

    const alteredJournalActor: IntercompanySettlementInput = {
      ...event,
      journalLink: {
        ...event.journalLink,
        postedBy: { id: "different-posting-actor", kind: "system" },
      },
    };
    expect(() => recordIntercompanySettlement(result.balance, alteredJournalActor)).toThrow();

    const reusedKey = {
      ...settlement(result.balance, "ic:settlement:2", "1000"),
      idempotencyKey: event.idempotencyKey,
    };
    expect(() => recordIntercompanySettlement(result.balance, reusedKey)).toThrow();
  });

  it("rejects over-settlement and settlement journal effects that do not reduce the balance", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:settlement-invalid", baseScope(fixture));

    expect(() => recordIntercompanySettlement(balance, settlement(balance, "ic:settlement:too-large", "10001"))).toThrow();

    const invalidSide = settlement(balance, "ic:settlement:wrong-side");
    const invalidEvent: IntercompanySettlementInput = {
      ...invalidSide,
      journalLink: { ...invalidSide.journalLink, side: "debit" },
    };
    expect(() => recordIntercompanySettlement(balance, invalidEvent)).toThrow();

    const settlementEvent = settlement(balance, "ic:settlement:duplicate-source");
    const duplicatedSourceEvent = {
      ...balance,
      settlements: [{
        ...settlementEvent,
        provenance: balance.sourceReference,
        journalLink: {
          ...settlementEvent.journalLink,
          provenance: balance.sourceReference,
        },
      }],
      outstandingAmount: MajikMoney.fromMinor("8000", "PHP"),
    };
    expect(validateIntercompanyBalanceSnapshot(duplicatedSourceEvent).some((item) =>
      item.path.endsWith(".provenance.eventId") && item.code === "duplicate"
    )).toBe(true);
  });

  it("prevents settlement and confirmation events from reusing each other's source identity", () => {
    const fixture = phase3Fixture();
    const balance = makeBalance("ic:balance:cross-event-reuse", baseScope(fixture));
    const confirmed = recordIntercompanyConfirmation(balance, {
      id: "ic:confirmation:cross-event",
      confirmedByEntityId: balance.counterpartyEntityId,
      confirmedAmount: MajikMoney.fromMinor("10000", "PHP"),
      asOfDate: balance.asOfDate,
      status: "confirmed",
      provenance: source("cross-event:shared"),
    }).balance;
    const settlementEvent = settlement(balance, "ic:settlement:cross-event");
    const conflictingSettlement: IntercompanySettlementInput = {
      ...settlementEvent,
      provenance: confirmed.confirmations[0]!.provenance,
      journalLink: {
        ...settlementEvent.journalLink,
        provenance: confirmed.confirmations[0]!.provenance,
      },
    };
    expect(() => recordIntercompanySettlement(confirmed, conflictingSettlement)).toThrow();
  });

  it("rejects confirmations from the wrong entity and makes conflicting event reuse fail", () => {
    const fixture = phase3Fixture();
    const scope = baseScope(fixture);
    const balance = makeBalance("ic:balance:confirmation-invalid", scope);
    const confirmation = {
      id: "ic:confirmation:invalid",
      confirmedByEntityId: scope.entityId,
      confirmedAmount: MajikMoney.fromMinor("10000", "PHP"),
      asOfDate: balance.asOfDate,
      status: "confirmed" as const,
      provenance: source("confirmation:invalid"),
    };

    expect(() => recordIntercompanyConfirmation(balance, confirmation)).toThrow();
    const valid = {
      ...confirmation,
      id: "ic:confirmation:valid",
      confirmedByEntityId: balance.counterpartyEntityId,
    };
    const recorded = recordIntercompanyConfirmation(balance, valid).balance;
    const conflicting = {
      ...valid,
      confirmedAmount: MajikMoney.fromMinor("9000", "PHP"),
    };
    expect(() => recordIntercompanyConfirmation(recorded, conflicting)).toThrow();
  });
  it("runs a date-pinned reciprocal reconciliation and preserves pending-confirmation exceptions", () => {
    const fixture = phase3Fixture();
    const parent = scope(fixture.context);
    const counterparty = partnerScope(fixture.context);
    const parentBalance = makeBalance("ic:reconcile:parent", parent, {
      counterpartyEntityId: counterparty.entityId,
      kind: "receivable",
      balanceSide: "debit",
    });
    const counterpartyBalance = makeBalance("ic:reconcile:counterparty", counterparty, {
      counterpartyEntityId: parent.entityId,
      kind: "payable",
      balanceSide: "credit",
    });

    const run = reconcileIntercompanyBalances({
      id: "ic:reconciliation:2026-12-30",
      asOfDate: parseAccountingDate("2026-12-30"),
      balances: [parentBalance, counterpartyBalance],
    });

    expect(run.sourceBalanceCount).toBe(2);
    expect(run.pairedBalanceCount).toBe(2);
    expect(run.pairs).toHaveLength(1);
    expect(run.pairs[0]?.match.status).toBe("matched");
    expect(run.pairs[0]?.match.confirmationStatus).toBe("pending");
    expect(run.exceptions.some((exception) => exception.code === "confirmation-pending")).toBe(true);
    expect(run.completed).toBe(false);
    expect(Object.isFrozen(run)).toBe(true);
  });

});

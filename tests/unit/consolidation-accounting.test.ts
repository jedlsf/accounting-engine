import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createForeignCurrencyExchangeRateQuote,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../src/index.js";
import type {
  AccountingSubledgerDomain,
  GeneralLedgerPosting,
  SubledgerJournalLink,
  AccountingEntityId,
  AccountingBasisId,
  LedgerBookId,
} from "../../src/index.js";
import {
  createConsolidationBalanceComponentSet,
  createConsolidationEliminationEvidence,
  createConsolidationScopeSnapshot,
  projectConsolidatedBalances,
  projectConsolidatedFinancialStatements,
} from "../../src/core/domains/consolidation-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "consolidation-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "consolidation-test", kind: "user" },
  });
}

function policyFor(
  context: TestContext,
  id: string,
  subjectCode: string,
  entityId = context.entity.id,
  bookId = context.ledgerBook.id,
  accountingBasisId = context.accountingBasis.id,
) {
  const sourceReference = {
    system: "consolidation-accounting-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:" + id),
    entityId,
    bookId,
    accountingBasisId,
    kind: "measurement",
    subjectCode,
    title: "Consolidation accounting test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "consolidation-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "consolidation-reviewer", kind: "user" },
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
  accountingDate = context.accountingDate,
): SubledgerJournalLink {
  return {
    domain,
    bookId: context.ledgerBook.id,
    entityId: context.entity.id,
    accountingBasisId: context.accountingBasis.id,
    accountId,
    side,
    amount: MajikMoney.fromMinor(minor, "PHP"),
    currencyCode: "PHP",
    accountingDate,
    journal: {
      journalId: createAccountingIdentifier("journal", "journal:" + eventId),
      journalLineId: createAccountingIdentifier("journal-line", "line:" + eventId),
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId + ":" + side),
    },
    provenance: source(eventId),
    journalRequestFingerprint: "journal:" + eventId + ":" + side,
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

function fixtures() {
  const { context, chart } = phase3Fixture();
  const account = chart.accounts.find((candidate) => candidate.code === "1010");
  if (!account) throw new Error("Fixture account missing.");
  const subsidiaryId = createAccountingIdentifier("entity", "entity:subsidiary");
  const subsidiaryBookId = createAccountingIdentifier("book", "book:subsidiary");
  const parentSource = source("scope-parent");
  const subsidiarySource = source("scope-subsidiary");
  const scope = createConsolidationScopeSnapshot({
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
        effectiveFrom: parseAccountingDate("2020-01-01"),
        sourceReference: parentSource,
      },
      {
        entityId: subsidiaryId,
        bookId: subsidiaryBookId,
        accountingBasisId: context.accountingBasis.id,
        method: "full",
        ownershipPercentageBasisPoints: 7_500,
        effectiveFrom: parseAccountingDate("2020-01-01"),
        sourceReference: subsidiarySource,
      },
    ],
    policy: policyFor(context, "scope", "consolidation-accounting"),
    provenance: source("scope"),
  });
  return { context, account, subsidiaryId, subsidiaryBookId, scope };
}

function componentSet(
  entityId: AccountingEntityId,
  bookId: LedgerBookId,
  accountingBasisId: AccountingBasisId,
  asOfDate: string,
  id: string,
  componentRecords: ReturnType<typeof component>[],
) {
  return {
    id,
    entityId,
    bookId,
    accountingBasisId,
    asOfDate: parseAccountingDate(asOfDate),
    complete: true as const,
    components: componentRecords,
    sourceReference: source(id),
    version: 1,
  };
}

function component(
  entityId: AccountingEntityId,
  sourceBookId: LedgerBookId,
  sourceBasisId: AccountingBasisId,
  accountId: GeneralLedgerPosting["accountId"],
  id: string,
  amount: MajikMoney,
) {
  return {
    id,
    entityId,
    sourceBookId,
    sourceBasisId,
    sourceAccountId: accountId,
    consolidationAccountId: accountId,
    sourceBalance: amount,
    translatedBalance: MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code),
    scopeMethodApplied: true as const,
    methodApplicationReference: source("method:" + id),
    sourceReference: source(id),
  };
}

describe("Consolidation Accounting", () => {
  it("creates a detached scope snapshot with a unique, effective parent and approved policy", () => {
    const { scope } = fixtures();
    expect(scope.version).toBe(1);
    expect(Object.isFrozen(scope)).toBe(true);
    expect(Object.isFrozen(scope.entities)).toBe(true);
    expect(() => {
      createConsolidationScopeSnapshot({
        ...scope,
        entities: [...scope.entities, scope.entities[1]!],
      });
    }).toThrow();
    expect(() => {
      createConsolidationScopeSnapshot({
        ...scope,
        entities: scope.entities.filter((member) => member.entityId !== scope.parentEntityId),
      });
    }).toThrow();
    expect(() => createConsolidationScopeSnapshot({
      ...scope,
      entities: scope.entities.map((member) => member.entityId === scope.parentEntityId
        ? member
        : { ...member, accountingBasisId: createAccountingIdentifier("basis", "basis:incompatible") }),
    })).toThrow();
  });

  it("requires exactly one complete source snapshot per member at the same cut-off", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const parentSet = componentSet(
      context.entity.id,
      context.ledgerBook.id,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:parent",
      [component(context.entity.id, context.ledgerBook.id, context.accountingBasis.id, account.id, "parent:cash", MajikMoney.fromMinor("10000", "PHP"))],
    );
    const subsidiarySet = componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:subsidiary",
      [component(subsidiaryId, subsidiaryBookId, context.accountingBasis.id, account.id, "subsidiary:cash", MajikMoney.fromMinor("25000", "PHP"))],
    );
    const snapshots = [
      createConsolidationBalanceComponentSet(scope, parentSet),
      createConsolidationBalanceComponentSet(scope, subsidiarySet),
    ];
    expect(projectConsolidatedBalances(scope, snapshots, [])).toHaveLength(1);
    expect(() => projectConsolidatedBalances(scope, [snapshots[0]!], [])).toThrow();
    expect(() => createConsolidationBalanceComponentSet(scope, { ...subsidiarySet, asOfDate: parseAccountingDate("2026-12-29") })).toThrow();
  });

  it("recomputes signed foreign-currency translation through the shared FX API", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const quotePolicy = policyFor(
      context,
      "subsidiary-fx",
      "foreign-currency-accounting",
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
    );
    const quote = createForeignCurrencyExchangeRateQuote({
      id: "fx:usd-php:closing",
      sourceCurrencyCode: "USD",
      targetCurrencyCode: "PHP",
      rateDate: scope.asOfDate,
      observedAt: parseAccountingInstant("2026-12-30T10:00:00+08:00"),
      effectiveFrom: parseAccountingDate("2020-01-01"),
      kind: "closing",
      rateConvention: "target-minor-units-per-source-minor-unit",
      targetMinorNumerator: "2",
      sourceMinorDenominator: "1",
      policy: quotePolicy,
      provenance: source("fx-quote"),
    });
    const signedSource = MajikMoney.fromMinor("-1500", "USD");
    const translated = MajikMoney.fromMinor("-3000", "PHP");
    const fxComponent = {
      ...component(subsidiaryId, subsidiaryBookId, context.accountingBasis.id, account.id, "subsidiary:fx-cash", signedSource),
      translatedBalance: translated,
      translation: {
        quote,
        conversionDate: scope.asOfDate,
        roundingMode: "half-up" as const,
      },
    };
    const set = componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:subsidiary-fx",
      [fxComponent],
    );
    expect(createConsolidationBalanceComponentSet(scope, set).components[0]?.translatedBalance.toMinorString()).toBe("-3000");
    expect(() => createConsolidationBalanceComponentSet(scope, {
      ...set,
      components: [{ ...fxComponent, translatedBalance: MajikMoney.fromMinor("-2999", "PHP") }],
    })).toThrow();
    expect(() => createConsolidationBalanceComponentSet(scope, {
      ...set,
      components: [{
        ...fxComponent,
        translation: { ...fxComponent.translation, quote: { ...quote, kind: "average" as const } },
      }],
    })).toThrow();
  });

  it("accepts only posted elimination lines matching the exact group-book evidence", () => {
    const { context, account, subsidiaryId, scope } = fixtures();
    const evidence = {
      id: "elimination:investment",
      kind: "investment" as const,
      consolidationAccountId: account.id,
      amount: MajikMoney.fromMinor("2000", "PHP"),
      side: "credit" as const,
      accountingDate: scope.asOfDate,
      sourceEntityIds: [context.entity.id, subsidiaryId],
      sourceReference: source("elimination:investment"),
      journalLink: link(context, "consolidation-accounting", account.id, "credit", "2000", "elimination:investment"),
    };
    const snapshot = createConsolidationEliminationEvidence(scope, evidence);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(snapshot.journalLink.amount).toBeInstanceOf(MajikMoney);
    expect(() => createConsolidationEliminationEvidence(scope, {
      ...evidence,
      amount: MajikMoney.fromMinor("2001", "PHP"),
    })).toThrow();
    expect(() => createConsolidationEliminationEvidence(scope, {
      ...evidence,
      sourceEntityIds: [context.entity.id, createAccountingIdentifier("entity", "entity:outside")],
    })).toThrow();
    const lateEntryScope = createConsolidationScopeSnapshot({
      ...scope,
      entities: scope.entities.map((member) => member.entityId === subsidiaryId
        ? { ...member, effectiveFrom: parseAccountingDate("2026-06-01") }
        : member),
    });
    const beforeMembership = parseAccountingDate("2026-05-31");
    expect(() => createConsolidationEliminationEvidence(lateEntryScope, {
      ...evidence,
      accountingDate: beforeMembership,
      journalLink: link(context, "consolidation-accounting", account.id, "credit", "2000", "elimination:investment", beforeMembership),
    })).toThrow();
  });

  it("projects deterministically with exact signed minor-unit arithmetic and retained lineage", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const parent = componentSet(
      context.entity.id,
      context.ledgerBook.id,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:parent",
      [component(context.entity.id, context.ledgerBook.id, context.accountingBasis.id, account.id, "parent:cash", MajikMoney.fromMinor("10000", "PHP"))],
    );
    const subsidiary = componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:subsidiary",
      [component(subsidiaryId, subsidiaryBookId, context.accountingBasis.id, account.id, "subsidiary:cash", MajikMoney.fromMinor("25000", "PHP"))],
    );
    const elimination = {
      id: "elimination:investment",
      kind: "investment" as const,
      consolidationAccountId: account.id,
      amount: MajikMoney.fromMinor("2000", "PHP"),
      side: "credit" as const,
      accountingDate: scope.asOfDate,
      sourceEntityIds: [context.entity.id, subsidiaryId],
      sourceReference: source("elimination:investment"),
      journalLink: link(context, "consolidation-accounting", account.id, "credit", "2000", "elimination:investment"),
    };
    const projections = projectConsolidatedBalances(
      scope,
      [
        createConsolidationBalanceComponentSet(scope, subsidiary),
        createConsolidationBalanceComponentSet(scope, parent),
      ],
      [createConsolidationEliminationEvidence(scope, elimination)],
    );
    expect(projections[0]?.balance.toMinorString()).toBe("33000");
    expect(projections[0]?.componentSources).toHaveLength(2);
    expect(projections[0]?.eliminationSources).toHaveLength(1);
    expect(Object.isFrozen(projections)).toBe(true);
    expect(Object.isFrozen(projections[0]?.componentSources)).toBe(true);
  });

  it("returns validation errors for malformed nested component and elimination evidence", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const malformedSet = componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:malformed",
      [null as unknown as ReturnType<typeof component>],
    );
    expect(() => createConsolidationBalanceComponentSet(scope, malformedSet)).toThrow();
    const malformedElimination = {
      id: "elimination:malformed",
      kind: "intercompany" as const,
      consolidationAccountId: account.id,
      amount: MajikMoney.fromMinor("1000", "PHP"),
      side: "debit" as const,
      accountingDate: scope.asOfDate,
      sourceEntityIds: [context.entity.id, subsidiaryId],
      sourceReference: source("elimination:malformed"),
      journalLink: null as unknown as SubledgerJournalLink,
    };
    expect(() => createConsolidationEliminationEvidence(scope, malformedElimination)).toThrow();
  });

  it("rejects duplicate elimination journal lines and duplicate component identities", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const parent = createConsolidationBalanceComponentSet(scope, componentSet(
      context.entity.id,
      context.ledgerBook.id,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:parent",
      [component(context.entity.id, context.ledgerBook.id, context.accountingBasis.id, account.id, "duplicate:id", MajikMoney.fromMinor("10000", "PHP"))],
    ));
    const subsidiary = createConsolidationBalanceComponentSet(scope, componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "source:subsidiary",
      [component(subsidiaryId, subsidiaryBookId, context.accountingBasis.id, account.id, "duplicate:id", MajikMoney.fromMinor("25000", "PHP"))],
    ));
    expect(() => projectConsolidatedBalances(scope, [parent, subsidiary], [])).toThrow();
    const one = {
      id: "elimination:one",
      kind: "intercompany" as const,
      consolidationAccountId: account.id,
      amount: MajikMoney.fromMinor("1000", "PHP"),
      side: "debit" as const,
      accountingDate: scope.asOfDate,
      sourceEntityIds: [context.entity.id, subsidiaryId],
      sourceReference: source("elimination:one"),
      journalLink: link(context, "consolidation-accounting", account.id, "debit", "1000", "elimination:one"),
    };
    const two = {
      ...one,
      id: "elimination:two",
      sourceReference: source("elimination:two"),
      journalLink: link(context, "consolidation-accounting", account.id, "debit", "1000", "elimination:two"),
    };
    expect(() => projectConsolidatedBalances(scope, [parent, subsidiary], [
      createConsolidationEliminationEvidence(scope, one),
      createConsolidationEliminationEvidence(scope, two),
    ])).toThrow();
  });
  it("projects statement lines from validated complete member snapshots and exposes reconciliation outcomes", () => {
    const { context, account, subsidiaryId, subsidiaryBookId, scope } = fixtures();
    const parentSet = createConsolidationBalanceComponentSet(scope, componentSet(
      context.entity.id,
      context.ledgerBook.id,
      context.accountingBasis.id,
      scope.asOfDate,
      "statements:parent",
      [component(context.entity.id, context.ledgerBook.id, context.accountingBasis.id, account.id, "statements:parent-cash", MajikMoney.fromMinor("10000", "PHP"))],
    ));
    const subsidiarySet = createConsolidationBalanceComponentSet(scope, componentSet(
      subsidiaryId,
      subsidiaryBookId,
      context.accountingBasis.id,
      scope.asOfDate,
      "statements:subsidiary",
      [component(subsidiaryId, subsidiaryBookId, context.accountingBasis.id, account.id, "statements:subsidiary-cash", MajikMoney.fromMinor("25000", "PHP"))],
    ));

    const statements = projectConsolidatedFinancialStatements({
      scope,
      mappingSetVersion: 1,
      mappings: [{
        consolidationAccountId: account.id,
        statementType: "statement-of-financial-position",
        lineCode: "cash-and-cash-equivalents",
        label: "Cash and cash equivalents",
        category: "asset",
        normalBalanceSide: "debit",
        displayOrder: 1,
      }],
      balanceComponentSets: [parentSet, subsidiarySet],
      eliminationEvidence: [],
      periodActivity: [],
      cashFlowMovements: [],
      openingCash: MajikMoney.fromMinor("35000", "PHP"),
      closingCash: MajikMoney.fromMinor("35000", "PHP"),
      nonControllingInterests: [],
    });

    expect(statements.statementOfFinancialPosition.lines).toHaveLength(1);
    expect(statements.statementOfFinancialPosition.lines[0]?.amount.toMinorBigInt()).toBe(35000n);
    expect(statements.statementOfFinancialPositionReconciled).toBe(false);
    expect(statements.statementOfCashFlows.reconciled).toBe(true);
    expect(statements.statementOfCashFlows.netCashMovement.toMinorBigInt()).toBe(0n);
  });

});

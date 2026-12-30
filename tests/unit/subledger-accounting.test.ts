import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  allocateReceipt,
  calculateManagementAccountingView,
  calculateOpenItemAging,
  calculateProjectAccountingView,
  calculateReceivableControlBalances,
  calculateReceivableAging,
  createAccountingIdentifier,
  createReceivable,
  createSubledgerControlBalance,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
  reconcileSubledgerControlAccounts,
} from "../../src/index.js";
import type { GeneralLedgerPosting } from "../../src/index.js";
import { phase3Audit, phase3Fixture } from "./phase3-fixtures.js";

function provenance(id: string) {
  return createSubledgerProvenance({
    source: { system: "wave-c-tests", type: "source-record", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id + ":event",
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "test-user", kind: "user" },
  });
}

function ledgerPosting(
  context: ReturnType<typeof phase3Fixture>["context"],
  chart: ReturnType<typeof phase3Fixture>["chart"],
  accountId: GeneralLedgerPosting["accountId"],
  dimensionId?: GeneralLedgerPosting["dimensions"][number]["dimensionId"],
): GeneralLedgerPosting {
  const journalId = createAccountingIdentifier("journal", "journal:wave-c-source");
  const journalLineId = createAccountingIdentifier("journal-line", "journal-line:wave-c-source");
  return {
    id: { journalId, journalLineId },
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    accountingPeriodId: context.accountingPeriod.id,
    chartOfAccountsId: chart.id,
    journalId,
    journalLineId,
    journalType: "general",
    effectiveJournalType: "general",
    accountingDate: context.accountingDate,
    accountId,
    lineNumber: 1,
    side: "debit",
    amount: MajikMoney.fromMinor("10000", "PHP"),
    currencyCode: "PHP",
    dimensions: dimensionId === undefined ? [] : [{ dimensionId, valueCode: "OPERATIONS", valueLabel: "Operations" }],
    sourceJournalBatchId: createAccountingIdentifier("posting-batch", "batch:wave-c-source"),
    sourceJournalRequestFingerprint: "journal-fingerprint:wave-c-source",
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

describe("Wave C — Subledger Accounting", () => {
  it("reconciles an exact subledger control balance to General Ledger source lines", () => {
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected fixture cash account.");
    const source = provenance("receivable:1001");
    const balance = createSubledgerControlBalance({
      domain: "accounts-receivable",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: cash.id,
      currencyCode: "PHP",
      asOfDate: context.accountingDate,
      balanceMinorUnits: "10000",
      sourceRecordCount: 1,
      sourceFingerprint: "ar-control-fingerprint",
      sourceReferences: [source],
    });
    const posting = ledgerPosting(context, chart, cash.id);
    const [result] = reconcileSubledgerControlAccounts({
      balances: [balance],
      postings: [posting],
      asOfDate: context.accountingDate,
    });
    expect(result?.status).toBe("reconciled");
    expect(result?.varianceMinorUnits).toBe("0");
    expect(result?.ledgerSources).toHaveLength(1);
    expect(result?.ledgerSources[0]?.sourceFingerprint).toBe(posting.sourceJournalRequestFingerprint);
  });

  it("supports idempotent receipt allocation and exact aging buckets", () => {
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    const capital = chart.accounts.find((account) => account.code === "3000");
    if (cash === undefined || capital === undefined) throw new Error("Expected fixture accounts.");
    const item = createReceivable({
      id: "ar:invoice-1001",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: cash.id,
      partyReference: { system: "crm", type: "customer", identifier: "customer-1" },
      documentReference: "INV-1001",
      documentDate: parseAccountingDate("2026-11-01"),
      dueDate: parseAccountingDate("2026-11-30"),
      amount: MajikMoney.fromMinor("10000", "PHP"),
      provenance: provenance("invoice:1001"),
    });
    const allocation = {
      id: "receipt-allocation:1",
      idempotencyKey: "receipt:event:1",
      amount: MajikMoney.fromMinor("3500", "PHP"),
      settlementDate: context.accountingDate,
      settlementReference: "receipt:1",
      provenance: provenance("receipt:1"),
    };
    const first = allocateReceipt(item, allocation);
    const replay = allocateReceipt(first.item, allocation);
    expect(first.outcome).toBe("allocated");
    expect(replay.outcome).toBe("replayed");
    expect(replay.item.outstandingAmount.toMinorBigInt()).toBe(6500n);
    const [aging] = calculateOpenItemAging([first.item], context.accountingDate);
    expect(aging?.buckets.days1To30.toMinorBigInt()).toBe(6500n);
    expect(aging?.openItemCount).toBe(1);
  });

  it("calculates management and project views while preserving posted journal provenance", () => {
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected fixture cash account.");
    const dimensionId = createAccountingIdentifier("dimension", "dimension:department");
    const source = provenance("mapping:operations");
    const center = {
      id: "center:operations",
      code: "OPS",
      name: "Operations",
      kind: "cost" as const,
      dimensionId,
      dimensionValueCode: "OPERATIONS",
      version: 1,
      provenance: source,
    };
    const classification = {
      accountId: cash.id,
      category: "expense" as const,
      positiveSide: "debit" as const,
      provenance: source,
    };
    const posting = ledgerPosting(context, chart, cash.id, dimensionId);
    const management = calculateManagementAccountingView({
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
      periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
      asOfDate: context.accountingDate,
      dimensionId,
      centers: [center],
      classifications: [classification],
      postings: [posting],
    });
    expect(management.rows[0]?.signedAmountMinorUnits).toBe("10000");
    expect(management.rows[0]?.sources[0]?.journalLineId).toBe(posting.journalLineId);
    expect(management.rows[0]?.sources[0]?.sourceFingerprint).toBe(posting.sourceJournalRequestFingerprint);

    const project = calculateProjectAccountingView({
      project: {
        id: "project:alpha",
        code: "ALPHA",
        name: "Project Alpha",
        bookId: context.ledgerBook.id,
        entityId: context.entity.id,
        accountingBasisId: context.accountingBasis.id,
        dimensionId,
        dimensionValueCode: "OPERATIONS",
        version: 1,
        provenance: source,
      },
      periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
      periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
      asOfDate: context.accountingDate,
      currencyCode: "PHP",
      classifications: [{ accountId: cash.id, category: "direct-cost", positiveSide: "debit", provenance: source }],
      postings: [posting],
    });
    expect(project.directCostMinorUnits).toBe("10000");
    expect(project.contributionMinorUnits).toBe("-10000");
    expect(project.sources[0]?.journalId).toBe(posting.journalId);
    expect(project.sources[0]?.sourceFingerprint).toBe(posting.sourceJournalRequestFingerprint);
  });

  it("returns the AR control position with exact source references", () => {
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected fixture cash account.");
    const item = createReceivable({
      id: "ar:invoice-2001",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: cash.id,
      partyReference: { system: "crm", type: "customer", identifier: "customer-2" },
      documentReference: "INV-2001",
      documentDate: context.accountingDate,
      dueDate: context.accountingDate,
      amount: MajikMoney.fromMinor("2500", "PHP"),
      provenance: provenance("invoice:2001"),
    });
    const [balance] = calculateReceivableControlBalances([item], context.accountingDate);
    expect(balance?.balanceMinorUnits).toBe("2500");
    expect(balance?.sourceReferences[0]?.recordId).toBe("invoice:2001");
  });
  it("excludes future-dated open items from aging and control balances", () => {
    const { context, chart } = phase3Fixture();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected fixture cash account.");
    const futureItem = createReceivable({
      id: "ar:future-invoice",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: cash.id,
      partyReference: { system: "crm", type: "customer", identifier: "customer-future" },
      documentReference: "INV-FUTURE",
      documentDate: parseAccountingDate("2026-12-31"),
      dueDate: parseAccountingDate("2027-01-30"),
      amount: MajikMoney.fromMinor("5000", "PHP"),
      provenance: provenance("invoice:future"),
    });
    expect(calculateReceivableAging([futureItem], context.accountingDate)).toEqual([]);
    expect(calculateReceivableControlBalances([futureItem], context.accountingDate)).toEqual([]);
  });

});

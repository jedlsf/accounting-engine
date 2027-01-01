import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  createAccountingIdentifier,
  createDepreciationSchedule,
  createExpenseSchedule,
  createFixedAsset,
  createInventoryIssue,
  createInventoryValuationSnapshot,
  createRevenueRecognitionSchedule,
  matchBankStatementLine,
  parseAccountingDate,
  parseAccountingInstant,
  prepareBankStatementImport,
  recordDepreciation,
  recordExpenseRecognition,
  recordRevenueRecognition,
} from "../../src/index.js";
import type { AccountingSubledgerDomain, GeneralLedgerPosting, SubledgerJournalLink, SubledgerProvenance } from "../../src/index.js";
import { createAccountingTestContext } from "./accounting-test-fixtures.js";

function source(id: string): SubledgerProvenance {
  return {
    source: { system: "subledger-accounting-tests", type: "record", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "test-user", kind: "user" },
  };
}

function link(
  context: ReturnType<typeof createAccountingTestContext>["context"],
  domain: AccountingSubledgerDomain,
  accountId: GeneralLedgerPosting["accountId"],
  side: "debit" | "credit",
  amount: string,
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
    amount: MajikMoney.fromMinor(amount, "PHP"),
    currencyCode: "PHP",
    accountingDate: context.accountingDate,
    journal: {
      journalId,
      journalLineId,
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId),
    },
    provenance: source(eventId),
    journalRequestFingerprint: "journal-fingerprint:" + eventId,
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

function statementPosting(
  context: ReturnType<typeof createAccountingTestContext>["context"],
  accountId: ReturnType<typeof createAccountingIdentifier<"account">>,
): GeneralLedgerPosting {
  const journalId = createAccountingIdentifier("journal", "journal:bank-line");
  const journalLineId = createAccountingIdentifier("journal-line", "line:bank-line");
  return {
    id: { journalId, journalLineId },
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    accountingPeriodId: context.accountingPeriod.id,
    chartOfAccountsId: createAccountingIdentifier("chart", "chart:bank-test"),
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
    dimensions: [],
    sourceJournalBatchId: createAccountingIdentifier("posting-batch", "batch:bank-line"),
    sourceJournalRequestFingerprint: "bank-journal-fingerprint",
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    postedBy: { id: "posting-service", kind: "service" },
  };
}

describe("Cash, asset, inventory, revenue, and expense domains", () => {
  it("imports immutable bank lines and matches only an exact caller-selected GL posting", () => {
    const { context, chart } = createAccountingTestContext();
    const cash = chart.accounts.find((account) => account.code === "1010");
    if (cash === undefined) throw new Error("Expected fixture cash account.");
    const statement = prepareBankStatementImport({
      id: "statement:2026-12",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      controlAccountId: cash.id,
      bankAccountReference: { system: "bank-core", type: "account", identifier: "masked-account-1" },
      statementReference: "STMT-2026-12",
      statementStartDate: parseAccountingDate("2026-12-01"),
      statementEndDate: parseAccountingDate("2026-12-31"),
      currencyCode: "PHP",
      importedAt: parseAccountingInstant("2026-12-30T14:00:00+08:00"),
      provenance: source("statement:2026-12"),
      lines: [{
        id: "bank-line:1",
        sourceLineReference: "BANK-001",
        transactionDate: context.accountingDate,
        valueDate: context.accountingDate,
        direction: "inflow",
        amount: MajikMoney.fromMinor("10000", "PHP"),
        bankReference: "deposit-001",
        provenance: source("bank-line:1"),
      }],
    });
    const match = matchBankStatementLine(statement.lines[0]!, statementPosting(context, cash.id), statement);
    expect(statement.fingerprint.length).toBeGreaterThan(0);
    expect(match.status).toBe("matched");
    expect(match.expectedLedgerSide).toBe("debit");
  });

  it("creates caller-calculated depreciation schedules and records posted recognition", () => {
    const { context, chart } = createAccountingTestContext();
    const cash = chart.accounts.find((account) => account.code === "1010");
    const capital = chart.accounts.find((account) => account.code === "3000");
    if (cash === undefined || capital === undefined) throw new Error("Expected fixture accounts.");
    const asset = createFixedAsset({
      id: "asset:equipment-1",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      grossAssetAccountId: cash.id,
      accumulatedDepreciationAccountId: capital.id,
      assetReference: "FA-001",
      description: "Equipment",
      acquisitionDate: parseAccountingDate("2026-01-01"),
      grossCost: MajikMoney.fromMinor("10000", "PHP"),
      openingAccumulatedDepreciation: MajikMoney.fromMinor("0", "PHP"),
      residualValue: MajikMoney.fromMinor("1000", "PHP"),
      usefulLifeMonths: 36,
      depreciationMethodCode: "STRAIGHT_LINE",
      depreciationPolicy: { id: "policy:depreciation", version: 1 },
      provenance: source("asset:equipment-1"),
    });
    const schedule = createDepreciationSchedule(asset, {
      id: "depreciation:asset-1",
      assetId: asset.id,
      policy: { id: "policy:depreciation", version: 1 },
      lines: [{ id: "depreciation-line:1", accountingPeriodId: context.accountingPeriod.id, accountingDate: context.accountingDate, plannedAmount: MajikMoney.fromMinor("9000", "PHP") }],
      provenance: source("depreciation:schedule-1"),
    });
    const next = recordDepreciation(schedule, {
      eventId: "depreciation:event-1",
      scheduleLineId: "depreciation-line:1",
      amount: MajikMoney.fromMinor("1000", "PHP"),
      journalLink: link(context, "fixed-asset-accounting", capital.id, "credit", "1000", "depreciation:event-1"),
    });
    expect(next.version).toBe(2);
    expect(next.lines[0]?.recognizedAmount.toMinorBigInt()).toBe(1000n);
  });

  it("accepts inventory issues only with explicit valuation and balanced journal evidence", () => {
    const { context, chart } = createAccountingTestContext();
    const inventory = chart.accounts.find((account) => account.code === "1010");
    const capital = chart.accounts.find((account) => account.code === "3000");
    if (inventory === undefined || capital === undefined) throw new Error("Expected fixture accounts.");
    const snapshot = createInventoryValuationSnapshot({
      id: "inventory:snapshot-1",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      inventoryControlAccountId: inventory.id,
      itemReference: "SKU-1",
      quantity: "10.000",
      unitOfMeasure: "each",
      valuationDate: context.accountingDate,
      carryingValue: MajikMoney.fromMinor("10000", "PHP"),
      valuationMethodCode: "WEIGHTED_AVERAGE",
      valuationPolicy: { id: "policy:inventory", version: 1 },
      provenance: source("inventory:snapshot-1"),
    });
    const issue = createInventoryIssue(snapshot, {
      id: "inventory:issue-1",
      inventorySnapshotId: snapshot.id,
      bookId: context.ledgerBook.id,
      itemReference: snapshot.itemReference,
      quantity: "2",
      unitOfMeasure: "each",
      accountingDate: context.accountingDate,
      inventoryControlAccountId: inventory.id,
      costOfGoodsSoldAccountId: capital.id,
      totalCost: MajikMoney.fromMinor("2000", "PHP"),
      journalLinks: [
        link(context, "inventory-accounting", inventory.id, "credit", "2000", "inventory:issue-1:credit"),
        link(context, "inventory-accounting", capital.id, "debit", "2000", "inventory:issue-1:debit"),
      ],
      provenance: source("inventory:issue-1"),
    });
    expect(issue.version).toBe(1);
    expect(issue.totalCost.toMinorBigInt()).toBe(2000n);
    expect(issue.journalLinks).toHaveLength(2);
  });

  it("records revenue and expense only against explicit schedules and posted journal links", () => {
    const { context, chart } = createAccountingTestContext();
    const cash = chart.accounts.find((account) => account.code === "1010");
    const capital = chart.accounts.find((account) => account.code === "3000");
    if (cash === undefined || capital === undefined) throw new Error("Expected fixture accounts.");
    const revenueSchedule = createRevenueRecognitionSchedule({
      id: "revenue:schedule-1",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      contractReference: "contract-001",
      deferredRevenueControlAccountId: capital.id,
      transactionPrice: MajikMoney.fromMinor("10000", "PHP"),
      policy: { id: "policy:revenue", version: 1 },
      lines: [
        { id: "revenue-line-1", accountingPeriodId: context.accountingPeriod.id, accountingDate: context.accountingDate, plannedAmount: MajikMoney.fromMinor("5000", "PHP") },
        { id: "revenue-line-2", accountingPeriodId: context.accountingPeriod.id, accountingDate: context.accountingDate, plannedAmount: MajikMoney.fromMinor("5000", "PHP") },
      ],
      provenance: source("revenue:schedule-1"),
    });
    const recognized = recordRevenueRecognition(revenueSchedule, {
      eventId: "revenue:event-1",
      scheduleLineId: "revenue-line-1",
      amount: MajikMoney.fromMinor("5000", "PHP"),
      journalLink: link(context, "revenue-recognition", capital.id, "credit", "5000", "revenue:event-1"),
      provenance: source("revenue:event-1"),
    });
    expect(recognized.lines[0]?.recognizedAmount.toMinorBigInt()).toBe(5000n);

    const expenseSchedule = createExpenseSchedule({
      id: "expense:schedule-1",
      bookId: context.ledgerBook.id,
      entityId: context.entity.id,
      accountingBasisId: context.accountingBasis.id,
      kind: "prepaid",
      sourceReference: "supplier-invoice-1",
      controlAccountId: capital.id,
      expenseAccountId: cash.id,
      totalAmount: MajikMoney.fromMinor("10000", "PHP"),
      policy: { id: "policy:expense", version: 1 },
      lines: [
        { id: "expense-line-1", accountingPeriodId: context.accountingPeriod.id, accountingDate: context.accountingDate, plannedAmount: MajikMoney.fromMinor("5000", "PHP") },
        { id: "expense-line-2", accountingPeriodId: context.accountingPeriod.id, accountingDate: context.accountingDate, plannedAmount: MajikMoney.fromMinor("5000", "PHP") },
      ],
      provenance: source("expense:schedule-1"),
    });
    const expensed = recordExpenseRecognition(expenseSchedule, {
      eventId: "expense:event-1",
      scheduleLineId: "expense-line-1",
      amount: MajikMoney.fromMinor("5000", "PHP"),
      journalLink: link(context, "expense-accounting", cash.id, "debit", "5000", "expense:event-1"),
      provenance: source("expense:event-1"),
    });
    expect(expensed.lines[0]?.recognizedAmount.toMinorBigInt()).toBe(5000n);
  });
});

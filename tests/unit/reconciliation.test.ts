import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import type { AccountingSourceReference } from "../../src/core/common/audit.js";
import type { AccountingActualsSnapshot } from "../../src/core/domains/accounting-actuals/types.js";
import type { BankStatementImport } from "../../src/core/domains/cash-and-bank-accounting/types.js";
import {
  createReconciliationRun,
  toReconciliationItemsFromBankStatementImport,
  validateReconciliationRunInput,
} from "../../src/core/domains/reconciliation/index.js";
import type { ReconciliationRunInput } from "../../src/core/domains/reconciliation/types.js";
import { createAccountingStore, readAccountingActuals } from "../../src/index.js";
import { phase3Fixture, phase3PostJournal } from "./phase3-fixtures.js";

const source = (identifier: string): AccountingSourceReference => ({
  system: "source-ledger",
  type: "transaction",
  identifier,
  version: "v1",
});

async function verifiedActuals(): Promise<AccountingActualsSnapshot> {
  const store = createAccountingStore();
  const fixture = phase3Fixture();
  await phase3PostJournal(store, {
    id: "wave-e-reconciliation",
    context: fixture.context,
    chart: fixture.chart,
  });
  return readAccountingActuals(store, {
    context: fixture.context,
    chart: fixture.chart,
    asOfDate: parseAccountingDate("2026-12-30"),
    stage: "unadjusted",
  });
}

function reconciliationInput(actuals: AccountingActualsSnapshot): ReconciliationRunInput {
  const sourceItems = actuals.postings.map((posting, index) => {
    const amount = posting.amount.toMinorBigInt();
    return {
      id: `external-line-${index + 1}`,
      accountId: posting.accountId,
      accountingDate: posting.accountingDate,
      currencyCode: posting.currencyCode,
      signedMinorUnits: (posting.side === "debit" ? amount : -amount).toString(),
      source: source(`external-line-${index + 1}`),
      sourceFingerprint: `source-fingerprint-${index + 1}`,
      matchingReference: `source-match-${index + 1}`,
    };
  });
  return {
    id: createAccountingIdentifier("reconciliation-run", "reconciliation:wave-e:2026"),
    version: 1,
    scope: {
      entityId: actuals.entityId,
      bookId: actuals.bookId,
      accountingBasisId: actuals.accountingBasisId,
      accountingPeriodId: actuals.accountingPeriodId,
      periodStartDateInclusive: actuals.periodStartDateInclusive,
      periodEndDateExclusive: actuals.periodEndDateExclusive,
      asOfDate: actuals.asOfDate,
      currencyCode: actuals.trialBalance.currencyCode,
    },
    mode: "period-movement",
    sourceSnapshot: {
      id: "source-snapshot:2026",
      domain: "external-subledger",
      source: source("source-snapshot:2026"),
      sourceRevision: "source-revision-1",
      sourceFingerprint: "source-snapshot-fingerprint",
      capturedAt: parseAccountingInstant("2026-12-31T10:00:00+08:00"),
      complete: true,
    },
    sourceItems,
    ledgerHistory: actuals,
    ledgerMatchingReferences: actuals.postings.map((posting, index) => ({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      matchingReference: `source-match-${index + 1}`,
    })),
    audit: {
      createdAt: parseAccountingInstant("2026-12-31T10:01:00+08:00"),
      createdBy: { id: "reconciliation-service", kind: "service" },
      source: source("reconciliation-run:2026"),
    },
  };
}

describe("Unified Reconciliation", () => {
  it("compares source movements against the complete, revision-pinned Accounting Actuals snapshot", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const run = createReconciliationRun(input);

    expect(run.status).toBe("reconciled");
    expect(run.inputComplete).toBe(true);
    expect(run.matches).toHaveLength(input.sourceItems.length);
    expect(run.accounts.every((account) => account.varianceMinorUnits === "0")).toBe(true);
    expect(run.ledgerHistory.sourceHistoryRevision).toBe(input.ledgerHistory.sourceHistoryRevision);
    expect(run.ledgerHistory.projectionRevision).toBe(input.ledgerHistory.projectionRevision);
    expect(run.ledgerHistory.reconciliationStatus).toBe("reconciled");
    expect(run.ledgerHistory.stage).toBe(input.ledgerHistory.stage);
    expect(run.ledgerHistory.chartOfAccounts).toEqual(input.ledgerHistory.chartOfAccounts);
    expect(Object.isFrozen(run.ledgerHistory.chartOfAccounts)).toBe(true);
    expect(Object.isFrozen(run)).toBe(true);
    expect(Object.isFrozen(run.exceptions)).toBe(true);
  });

  it("reports an exact account variance without adjusting or posting a balancing journal", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const first = input.sourceItems[0];
    if (first === undefined) throw new Error("Expected a source item.");
    const invalid: ReconciliationRunInput = {
      ...input,
      sourceItems: [
        { ...first, signedMinorUnits: (BigInt(first.signedMinorUnits) + 1n).toString() },
        ...input.sourceItems.slice(1),
      ],
    };
    const run = createReconciliationRun(invalid);

    expect(run.status).toBe("out-of-balance");
    expect(run.accounts.some((account) => account.varianceMinorUnits !== "0")).toBe(true);
    expect(run.ledgerLines).toHaveLength(input.ledgerHistory.postings.length);
  });

  it("preserves missing and unmatched exact-key references as review exceptions", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const invalid: ReconciliationRunInput = {
      ...input,
      sourceItems: input.sourceItems.map((item, index) => ({
        ...item,
        matchingReference: `wrong-key-${index + 1}`,
      })),
    };
    const run = createReconciliationRun(invalid);

    expect(run.status).toBe("requires-review");
    expect(run.matches).toHaveLength(0);
    expect(run.exceptions.some((exception) => exception.code === "source-without-ledger-match")).toBe(true);
    expect(run.exceptions.some((exception) => exception.code === "ledger-without-source-match")).toBe(true);
  });

  it("retains external adapter identity and version on the immutable reconciliation source snapshot", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const adapter = {
      id: "payables-connector",
      version: "2.0.0",
    };
    const run = createReconciliationRun({
      ...input,
      sourceSnapshot: { ...input.sourceSnapshot, adapter },
    });
    expect(run.sourceSnapshot.adapter).toEqual(adapter);
  });

  it("marks a source extraction incomplete even when its known balances reconcile", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const run = createReconciliationRun({
      ...input,
      sourceSnapshot: { ...input.sourceSnapshot, complete: false },
    });

    expect(run.status).toBe("incomplete");
    expect(run.inputComplete).toBe(false);
  });

  it("rejects currency and actuals-scope mismatches before calculating", async () => {
    const input = reconciliationInput(await verifiedActuals());
    const currencyMismatch: ReconciliationRunInput = {
      ...input,
      sourceItems: input.sourceItems.map((item) => ({ ...item, currencyCode: "USD" })),
    };
    expect(validateReconciliationRunInput(currencyMismatch).some((issue) => issue.path.endsWith(".currencyCode"))).toBe(true);

    const wrongBook: ReconciliationRunInput = {
      ...input,
      scope: { ...input.scope, bookId: createAccountingIdentifier("book", "book:other") },
    };
    expect(validateReconciliationRunInput(wrongBook).some((issue) => issue.path === "ledgerHistory")).toBe(true);
  });

  it("normalizes bank inflows as positive and outflows as negative using the selected statement date", () => {
    const accountId = createAccountingIdentifier("account", "account:cash");
    const date = parseAccountingDate("2026-12-30");
    const bankImport = {
      controlAccountId: accountId,
      currencyCode: "PHP",
      lines: [
        {
          id: "bank-line:in",
          sourceLineReference: "source-line:in",
          transactionDate: date,
          valueDate: parseAccountingDate("2026-12-31"),
          direction: "inflow",
          amount: MajikMoney.fromMinor("1250", "PHP"),
          bankReference: "bank-ref:in",
          provenance: {
            source: source("bank:statement"),
            recordVersion: 2,
            sourceFingerprint: "bank-line-in",
          },
        },
        {
          id: "bank-line:out",
          sourceLineReference: "source-line:out",
          transactionDate: date,
          valueDate: date,
          direction: "outflow",
          amount: MajikMoney.fromMinor("300", "PHP"),
          provenance: {
            source: source("bank:statement"),
            recordVersion: 2,
            sourceFingerprint: "bank-line-out",
          },
        },
      ],
    } as unknown as BankStatementImport;

    const items = toReconciliationItemsFromBankStatementImport(bankImport, { dateBasis: "transaction-date" });
    expect(items.map((item) => item.signedMinorUnits)).toEqual(["1250", "-300"]);
    expect(items[0]?.accountingDate).toBe(date);
    expect(items[0]?.matchingReference).toBe("bank-ref:in");
  });
});

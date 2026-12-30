import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  AccountingValidationError,
  JournalIdempotencyConflictError,
  approveJournalEntry,
  commitJournalPostingBatch,
  createAccountingBasisDefinition,
  createAccountingContext,
  createAccountingIdentifier,
  createAccountingPeriodReference,
  createChartOfAccountsDefinition,
  createFiscalCalendarDefinition,
  createJournalEntry,
  createLedgerBookDefinition,
  createLegalEntityReference,
  createReversalJournal,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  rejectJournalEntry,
  reopenRejectedJournal,
  submitJournalEntry,
  validateJournalEntry,
} from "../../src/index.js";
import type {
  JournalPostingPort,
  AccountingContext,
  ChartOfAccountsDefinition,
  JournalEntry,
  JournalLifecycleCommand,
  JournalPostingItem,
  LedgerBookDefinition,
  JournalEntryInput,
  JournalPostingCommitResult,
  PreparedJournalPostingBatch,
} from "../../src/index.js";

function audit(sourceId = "journal-fixture") {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "accountant-1", kind: "user" as const },
    source: { system: "accounting-engine-tests", type: "fixture", identifier: sourceId },
  };
}

function fixtures(): {
  context: AccountingContext;
  chart: ChartOfAccountsDefinition;
  book: LedgerBookDefinition;
} {
  const entity = createLegalEntityReference({
    id: createAccountingIdentifier("entity", "entity:acme-ph"),
    legalName: "Acme Philippines, Inc.",
    jurisdictionCode: "PH",
    audit: audit("entity"),
  });
  const basis = createAccountingBasisDefinition({
    id: createAccountingIdentifier("basis", "basis:pfrs"),
    code: "PFRS",
    name: "Philippine Financial Reporting Standards",
    family: "PFRS",
    authority: "FSRSC",
    version: 1,
    jurisdictionCode: "PH",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    sourceReferences: ["https://example.test/pfrs"],
    audit: audit("basis"),
  });
  const calendar = createFiscalCalendarDefinition({
    id: createAccountingIdentifier("calendar", "calendar:year"),
    code: "CAL",
    name: "Calendar Year",
    version: 1,
    yearStartMonth: 1,
    yearStartDay: 1,
    periodization: { kind: "monthly" },
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: audit("calendar"),
  });
  const book = createLedgerBookDefinition({
    id: createAccountingIdentifier("book", "book:acme-main"),
    entityId: entity.id,
    code: "MAIN",
    name: "Primary Ledger",
    accountingBasisId: basis.id,
    functionalCurrencyCode: "PHP",
    fiscalCalendarId: calendar.id,
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: audit("book"),
  });
  const period = createAccountingPeriodReference({
    id: createAccountingIdentifier("period", "period:2026-12"),
    bookId: book.id,
    fiscalCalendarId: calendar.id,
    fiscalYearLabel: "2026",
    sequence: 12,
    code: "2026-12",
    name: "December 2026",
    startDateInclusive: parseAccountingDate("2026-12-01"),
    endDateExclusive: parseAccountingDate("2027-01-01"),
    kind: "standard",
    version: 1,
    audit: audit("period"),
  });
  const context = createAccountingContext({
    id: createAccountingIdentifier("context", "context:december"),
    entity,
    accountingBasis: basis,
    ledgerBook: book,
    fiscalCalendar: calendar,
    accountingPeriod: period,
    accountingDate: parseAccountingDate("2026-12-30"),
    dimensions: [],
    audit: audit("context"),
  });
  const assetsId = createAccountingIdentifier("account", "account:assets");
  const cashId = createAccountingIdentifier("account", "account:cash");
  const capitalId = createAccountingIdentifier("account", "account:capital");
  const chart = createChartOfAccountsDefinition({
    id: createAccountingIdentifier("chart", "chart:main-v1"),
    bookId: book.id,
    code: "MAIN-COA",
    name: "Main Chart",
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    accounts: [
      {
        id: assetsId,
        code: "1000",
        name: "Assets",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "header",
      },
      {
        id: cashId,
        code: "1010",
        name: "Cash",
        accountType: "asset",
        normalBalance: "debit",
        postingBehavior: "postable",
        parentAccountId: assetsId,
      },
      {
        id: capitalId,
        code: "3000",
        name: "Capital",
        accountType: "equity",
        normalBalance: "credit",
        postingBehavior: "postable",
      },
    ],
    mappings: [],
    audit: audit("chart"),
  }, book);
  return { context, chart, book };
}

function journalInput(
  id = "journal:opening",
  debit = "150000",
  credit = "150000",
): JournalEntryInput {
  const { context, chart } = fixtures();
  const cash = chart.accounts.find((account) => account.code === "1010");
  const capital = chart.accounts.find((account) => account.code === "3000");
  if (cash === undefined || capital === undefined) throw new Error("Test chart fixture is incomplete.");
  return {
    id: createAccountingIdentifier("journal", id),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    accountingPeriodId: context.accountingPeriod.id,
    chartOfAccountsId: chart.id,
    journalType: "opening",
    accountingDate: parseAccountingDate("2026-12-30"),
    documentDate: parseAccountingDate("2026-12-29"),
    transactionDate: parseAccountingDate("2026-12-30"),
    memo: "Record opening cash and owner capital.",
    reference: "OPEN-2026-001",
    lines: [
      {
        id: createAccountingIdentifier("journal-line", id + ":line-1"),
        lineNumber: 1,
        accountId: cash.id,
        side: "debit",
        amount: MajikMoney.fromMinor(debit, "PHP"),
        description: "Cash introduced",
      },
      {
        id: createAccountingIdentifier("journal-line", id + ":line-2"),
        lineNumber: 2,
        accountId: capital.id,
        side: "credit",
        amount: MajikMoney.fromMinor(credit, "PHP"),
        description: "Owner capital",
      },
    ],
    audit: audit(id),
  };
}

const lifecycleCommand = (reason?: string): JournalLifecycleCommand => ({
  actor: { id: "reviewer-1", kind: "user" },
  occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
  ...(reason === undefined ? {} : { reason }),
});

function createApprovedJournal(
  id = "journal:opening",
  debit = "150000",
  credit = "150000",
): { journal: JournalEntry; context: AccountingContext; chart: ChartOfAccountsDefinition } {
  const { context, chart } = fixtures();
  const created = createJournalEntry(journalInput(id, debit, credit), { context, chart });
  const submitted = submitJournalEntry(created, lifecycleCommand("Ready for review"), { context, chart });
  const approved = approveJournalEntry(submitted, lifecycleCommand("Reviewed and approved"), { context, chart });
  return { journal: approved, context, chart };
}

function postingItem(id: string): JournalPostingItem {
  const { journal, context, chart } = createApprovedJournal(id);
  return { journal, context, chart };
}

class InMemoryPostingPort implements JournalPostingPort {
  private readonly results = new Map<string, JournalPostingCommitResult>();

  public async commitBatch(batch: PreparedJournalPostingBatch): Promise<JournalPostingCommitResult> {
    const key = batch.bookId + ":" + batch.idempotencyKey;
    const existing = this.results.get(key);
    if (existing !== undefined) {
      if (existing.requestFingerprint !== batch.requestFingerprint) {
        throw new JournalIdempotencyConflictError(batch.bookId, batch.idempotencyKey);
      }
      return { ...existing, outcome: "replayed" };
    }
    const result: JournalPostingCommitResult = {
      outcome: "committed",
      batchId: batch.id,
      requestFingerprint: batch.requestFingerprint,
      journals: batch.journals,
      reversedOriginals: batch.reversedOriginals,
    };
    this.results.set(key, result);
    return result;
  }
}

function prepareBatch(
  id = "posting-batch:december",
  idempotencyKey = "acme:main:december:batch-001",
  items: readonly JournalPostingItem[] = [postingItem("journal:one")],
): PreparedJournalPostingBatch {
  return prepareJournalPostingBatch({
    id: createAccountingIdentifier("posting-batch", id),
    idempotencyKey,
    occurredAt: parseAccountingInstant("2026-12-30T11:30:00+08:00"),
    actor: { id: "posting-service", kind: "service" },
    source: { system: "accounting-engine-tests", type: "posting-batch", identifier: id },
    items,
  });
}

describe("Journal Accounting", () => {
  it("allows incomplete draft amounts but rejects unbalanced journals at submission", () => {
    const { context, chart } = fixtures();
    const draft = createJournalEntry(journalInput("journal:unbalanced", "150000", "149999"), { context, chart });

    expect(draft.status).toBe("draft");
    expect(() => submitJournalEntry(draft, lifecycleCommand(), { context, chart })).toThrow(AccountingValidationError);
  });

  it("enforces caller-declared required line dimensions", () => {
    const { context, chart } = fixtures();
    const definition = {
      id: createAccountingIdentifier("dimension", "dimension:department"),
      code: "DEPARTMENT",
      name: "Department",
      isRequired: true,
      allowedValues: [{ code: "OPS", label: "Operations" }],
      version: 1,
      audit: audit("dimension:department"),
    };

    expect(() => createJournalEntry(journalInput("journal:missing-dimension"), {
      context,
      chart,
      dimensionDefinitions: [definition],
    })).toThrow(AccountingValidationError);

    const base = journalInput("journal:with-dimension");
    const withDimension: JournalEntryInput = {
      ...base,
      lines: base.lines.map((line) => ({
        ...line,
        dimensions: [{ dimensionId: definition.id, valueCode: "OPS" }],
      })),
    };
    expect(createJournalEntry(withDimension, {
      context,
      chart,
      dimensionDefinitions: [definition],
    }).lines[0]?.dimensions?.[0]?.valueCode).toBe("OPS");
  });

  it("uses exact MajikMoney arithmetic for amounts above Number.MAX_SAFE_INTEGER", () => {
    const large = "900719925474099312345678901234567890";
    const { journal, context, chart } = createApprovedJournal("journal:large", large, large);
    const balance = validateJournalEntry(journal, { context, chart }, { requireBalanced: true });

    expect(balance).toHaveLength(0);
    expect(journal.lines[0]?.amount.toMinorBigInt()).toBe(BigInt(large));
  });

  it("rejects mismatched currencies and non-positive line amounts", () => {
    const { context, chart } = fixtures();
    const mismatchBase = journalInput("journal:currency");
    const mismatched: JournalEntryInput = {
      ...mismatchBase,
      lines: mismatchBase.lines.map((line, index) =>
        index === 0 ? { ...line, amount: MajikMoney.fromMinor("150000", "USD") } : line,
      ),
    };
    expect(() => createJournalEntry(mismatched, { context, chart })).toThrow(AccountingValidationError);

    const zeroBase = journalInput("journal:zero");
    const zero: JournalEntryInput = {
      ...zeroBase,
      lines: zeroBase.lines.map((line, index) =>
        index === 0 ? { ...line, amount: MajikMoney.fromMinor("0", "PHP") } : line,
      ),
    };
    expect(() => createJournalEntry(zero, { context, chart })).toThrow(AccountingValidationError);
  });

  it("reports invalid debit/credit sides as validation findings", () => {
    const { context, chart } = fixtures();
    const base = journalInput("journal:invalid-side");
    const malformed: JournalEntryInput = {
      ...base,
      lines: base.lines.map((line, index) =>
        index === 0 ? { ...line, side: "sideways" as "debit" } : line,
      ),
    };

    expect(() => createJournalEntry(malformed, { context, chart })).toThrow(AccountingValidationError);
  });

  it("rejects header accounts as journal posting targets", () => {
    const { context, chart } = fixtures();
    const base = journalInput("journal:header");
    const input: JournalEntryInput = {
      ...base,
      lines: base.lines.map((line, index) =>
        index === 0 ? { ...line, accountId: chart.accounts[0]!.id } : line,
      ),
    };
    expect(() => createJournalEntry(input, { context, chart })).toThrow(AccountingValidationError);
  });

  it("enforces draft → submitted → approved transitions", () => {
    const { context, chart } = fixtures();
    const draft = createJournalEntry(journalInput(), { context, chart });
    const submitted = submitJournalEntry(draft, lifecycleCommand("Ready"), { context, chart });
    const approved = approveJournalEntry(submitted, lifecycleCommand("Approved"), { context, chart });

    expect(draft.status).toBe("draft");
    expect(submitted.status).toBe("submitted");
    expect(approved.status).toBe("approved");
    expect(approved.version).toBe(3);
    expect(approved.lifecycleEvents).toHaveLength(3);
  });

  it("supports rejection and explicit reopening without mutating the prior snapshot", () => {
    const { context, chart } = fixtures();
    const draft = createJournalEntry(journalInput(), { context, chart });
    const submitted = submitJournalEntry(draft, lifecycleCommand("Ready"), { context, chart });
    const rejected = rejectJournalEntry(submitted, lifecycleCommand("Missing evidence"));
    const reopened = reopenRejectedJournal(rejected, lifecycleCommand("Evidence supplied"));

    expect(submitted.status).toBe("submitted");
    expect(rejected.status).toBe("rejected");
    expect(reopened.status).toBe("draft");
    expect(reopened.version).toBe(4);
  });

  it("creates a reversal journal with opposite sides and traces each original line", () => {
    const { journal: original } = createApprovedJournal("journal:original");
    const postingBatch = prepareBatch(
      "posting-batch:original",
      "original-post",
      [postingItem("journal:original")],
    );
    const postedOriginal = postingBatch.journals[0];
    if (postedOriginal === undefined) throw new Error("Expected posted journal.");

    const { context, chart } = fixtures();
    const reversal = createReversalJournal(postedOriginal, {
      id: createAccountingIdentifier("journal", "journal:reversal"),
      lineIds: [
        createAccountingIdentifier("journal-line", "journal:reversal:line-1"),
        createAccountingIdentifier("journal-line", "journal:reversal:line-2"),
      ],
      accountingDate: parseAccountingDate("2026-12-30"),
      audit: audit("journal:reversal"),
    }, { context, chart });

    expect(reversal.status).toBe("draft");
    expect(reversal.reversalOfJournalId).toBe(postedOriginal.id);
    expect(reversal.lines[0]?.side).toBe("credit");
    expect(reversal.lines[0]?.reversesLineId).toBe(original.lines[0]?.id);
  });

  it("commits a reversal and the original reversed snapshot through one atomic posting batch", async () => {
    const originalBatch = prepareBatch("posting-batch:original", "original-post", [postingItem("journal:source")]);
    const original = originalBatch.journals[0];
    if (original === undefined) throw new Error("Expected posted original.");
    const { context, chart } = fixtures();
    const reversalDraft = createReversalJournal(original, {
      id: createAccountingIdentifier("journal", "journal:source-reversal"),
      lineIds: [
        createAccountingIdentifier("journal-line", "journal:source-reversal:1"),
        createAccountingIdentifier("journal-line", "journal:source-reversal:2"),
      ],
      accountingDate: parseAccountingDate("2026-12-30"),
      audit: audit("journal:source-reversal"),
    }, { context, chart });
    const reversalSubmitted = submitJournalEntry(reversalDraft, lifecycleCommand(), { context, chart });
    const reversalApproved = approveJournalEntry(reversalSubmitted, lifecycleCommand(), { context, chart });
    const reversalBatch = prepareBatch("posting-batch:reversal", "reversal-post", [
      { journal: reversalApproved, context, chart, reversesJournal: original },
    ]);
    const postedReversal = reversalBatch.journals[0];
    const reversed = reversalBatch.reversedOriginals[0];
    if (postedReversal === undefined || reversed === undefined) {
      throw new Error("Expected a posted reversal and an atomically reversed original snapshot.");
    }

    expect(reversed.status).toBe("reversed");
    expect(reversed.reversedByJournalId).toBe(postedReversal.id);
    expect(original.status).toBe("posted");

    const port = new InMemoryPostingPort();
    const committed = await commitJournalPostingBatch(reversalBatch, port);
    const replayed = await commitJournalPostingBatch(reversalBatch, port);

    expect(committed.outcome).toBe("committed");
    expect(committed.journals[0]?.id).toBe(postedReversal.id);
    expect(committed.reversedOriginals[0]?.status).toBe("reversed");
    expect(replayed.outcome).toBe("replayed");
    expect(replayed.reversedOriginals[0]?.reversedByJournalId).toBe(postedReversal.id);
  });

  it("rejects a reversal whose amounts or accounts do not exactly reverse the original", () => {
    const originalBatch = prepareBatch("posting-batch:original", "original-post", [postingItem("journal:reverse-check")]);
    const original = originalBatch.journals[0];
    if (original === undefined) throw new Error("Expected posted original.");
    const { context, chart } = fixtures();
    const badReversal = createJournalEntry({
      ...journalInput("journal:bad-reversal"),
      journalType: "reversal",
      reversalOfJournalId: original.id,
      lines: journalInput("journal:bad-reversal").lines.map((line, index) => {
        const originalLine = original.lines[index];
        if (originalLine === undefined) {
          throw new Error("Expected an original journal line for every reversal test line.");
        }
        return {
          ...line,
          id: createAccountingIdentifier("journal-line", "journal:bad-reversal:" + index),
          side: index === 0 ? "credit" as const : "debit" as const,
          reversesLineId: originalLine.id,
          amount: MajikMoney.fromMinor("1", "PHP"),
        };
      }),
    }, { context, chart });
    const badSubmitted = submitJournalEntry(badReversal, lifecycleCommand(), { context, chart });
    const badApproved = approveJournalEntry(badSubmitted, lifecycleCommand(), { context, chart });
    expect(() => prepareBatch("posting-batch:bad-reversal", "bad-reversal", [
      { journal: badApproved, context, chart, reversesJournal: original },
    ])).toThrow(AccountingValidationError);
  });

  it("prepares a single-book, single-period batch and commits it once", async () => {
    const prepared = prepareBatch();
    expect(prepared.journals[0]?.status).toBe("posted");
    expect(prepared.journals[0]?.posting?.idempotencyKey).toBe(prepared.idempotencyKey);
    const port = new InMemoryPostingPort();

    const first = await commitJournalPostingBatch(prepared, port);
    const replay = await commitJournalPostingBatch(prepared, port);

    expect(first.outcome).toBe("committed");
    expect(replay.outcome).toBe("replayed");
    expect(replay.journals).toHaveLength(1);
  });

  it("rejects an idempotency key reused for a different payload", async () => {
    const port = new InMemoryPostingPort();
    const first = prepareBatch("posting-batch:first", "shared-key", [postingItem("journal:first")]);
    const second = prepareBatch("posting-batch:second", "shared-key", [postingItem("journal:second")]);
    await port.commitBatch(first);

    await expect(port.commitBatch(second)).rejects.toMatchObject({
      code: "POSTING_IDEMPOTENCY_CONFLICT",
    });
  });

  it("does not prepare batches across different books or periods", () => {
    const item = postingItem("journal:single");
    const secondContext = {
      ...item.context,
      accountingPeriod: {
        ...item.context.accountingPeriod,
        id: createAccountingIdentifier("period", "period:other"),
      },
    };
    const second = { ...item, journal: { ...item.journal, id: createAccountingIdentifier("journal", "journal:two") }, context: secondContext };
    expect(() => prepareBatch("posting-batch:mixed", "mixed-period", [item, second])).toThrow(AccountingValidationError);
  });

  it("requires an explicit journal context and chart for all posting boundaries", () => {
    const { context, chart } = fixtures();
    const draft = createJournalEntry(journalInput(), { context, chart });
    const issues = validateJournalEntry(draft, { context, chart }, { requireBalanced: true });

    expect(issues).toHaveLength(0);
  });
});

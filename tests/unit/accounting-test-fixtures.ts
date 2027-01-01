import { MajikMoney } from "@thezelijah/majik-money";
import {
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
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  submitJournalEntry,
} from "../../src/index.js";
import type {
  AccountingContext,
  ChartOfAccountsDefinition,
  JournalEntry,
  JournalEntryInput,
  JournalEntryType,
  JournalLifecycleCommand,
  LedgerBookDefinition,
  AccountingStore,
} from "../../src/index.js";

/** Stable audit metadata used by all Accounting test unit fixtures. */
export function createAccountingTestAuditMetadata(sourceId: string) {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "accountant-1", kind: "user" as const },
    source: { system: "accounting-engine-tests", type: "accounting-test-fixture", identifier: sourceId },
  };
}

/** Creates a complete, minimal ledger context for one explicit accounting period. */
export function createAccountingTestContext(period: {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly date: string;
} = {
  id: "period:2026-12",
  start: "2026-12-01",
  end: "2027-01-01",
  date: "2026-12-30",
}): {
  readonly context: AccountingContext;
  readonly chart: ChartOfAccountsDefinition;
  readonly book: LedgerBookDefinition;
} {
  const entity = createLegalEntityReference({
    id: createAccountingIdentifier("entity", "entity:accountingTest-fixture"),
    legalName: "Accounting test Fixture Company",
    jurisdictionCode: "PH",
    audit: createAccountingTestAuditMetadata("entity"),
  });
  const basis = createAccountingBasisDefinition({
    id: createAccountingIdentifier("basis", "basis:accountingTest-fixture"),
    code: "PFRS",
    name: "Philippine Financial Reporting Standards",
    family: "PFRS",
    authority: "FSRSC",
    version: 1,
    jurisdictionCode: "PH",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    sourceReferences: ["https://example.test/pfrs"],
    audit: createAccountingTestAuditMetadata("basis"),
  });
  const calendar = createFiscalCalendarDefinition({
    id: createAccountingIdentifier("calendar", "calendar:accountingTest-fixture"),
    code: "CAL",
    name: "Calendar Year",
    version: 1,
    yearStartMonth: 1,
    yearStartDay: 1,
    periodization: { kind: "monthly" },
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: createAccountingTestAuditMetadata("calendar"),
  });
  const book = createLedgerBookDefinition({
    id: createAccountingIdentifier("book", "book:accountingTest-fixture"),
    entityId: entity.id,
    code: "MAIN",
    name: "Primary Ledger",
    accountingBasisId: basis.id,
    functionalCurrencyCode: "PHP",
    fiscalCalendarId: calendar.id,
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: createAccountingTestAuditMetadata("book"),
  });
  const accountingPeriod = createAccountingPeriodReference({
    id: createAccountingIdentifier("period", period.id),
    bookId: book.id,
    fiscalCalendarId: calendar.id,
    fiscalYearLabel: "2026",
    sequence: period.id.includes("11") ? 11 : 12,
    code: period.id,
    name: period.id,
    startDateInclusive: parseAccountingDate(period.start),
    endDateExclusive: parseAccountingDate(period.end),
    kind: "standard",
    version: 1,
    audit: createAccountingTestAuditMetadata(period.id),
  });
  const context = createAccountingContext({
    id: createAccountingIdentifier("context", "context:" + period.id),
    entity,
    accountingBasis: basis,
    ledgerBook: book,
    fiscalCalendar: calendar,
    accountingPeriod,
    accountingDate: parseAccountingDate(period.date),
    dimensions: [],
    audit: createAccountingTestAuditMetadata("context:" + period.id),
  });
  const assetsId = createAccountingIdentifier("account", "account:accountingTest-assets");
  const cashId = createAccountingIdentifier("account", "account:accountingTest-cash");
  const capitalId = createAccountingIdentifier("account", "account:accountingTest-capital");
  const chart = createChartOfAccountsDefinition({
    id: createAccountingIdentifier("chart", "chart:accountingTest-v1"),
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
    audit: createAccountingTestAuditMetadata("chart"),
  }, book);
  return { context, chart, book };
}

/** Creates a balanced journal fixture in the supplied period and chart. */
export function createAccountingTestJournalInput(input: {
  readonly id: string;
  readonly context: AccountingContext;
  readonly chart: ChartOfAccountsDefinition;
  readonly journalType?: JournalEntryType;
  readonly debitMinor?: string;
  readonly creditMinor?: string;
}): JournalEntryInput {
  const cash = input.chart.accounts.find((account) => account.code === "1010");
  const capital = input.chart.accounts.find((account) => account.code === "3000");
  if (cash === undefined || capital === undefined) throw new Error("Accounting test chart fixture is incomplete.");
  return {
    id: createAccountingIdentifier("journal", input.id),
    entityId: input.context.entity.id,
    bookId: input.context.ledgerBook.id,
    accountingBasisId: input.context.accountingBasis.id,
    accountingPeriodId: input.context.accountingPeriod.id,
    chartOfAccountsId: input.chart.id,
    journalType: input.journalType ?? "general",
    accountingDate: input.context.accountingDate,
    documentDate: input.context.accountingDate,
    transactionDate: input.context.accountingDate,
    memo: "Accounting test accounting fixture.",
    reference: input.id,
    lines: [
      {
        id: createAccountingIdentifier("journal-line", input.id + ":line-1"),
        lineNumber: 1,
        accountId: cash.id,
        side: input.journalType === "closing" ? "credit" : "debit",
        amount: MajikMoney.fromMinor(input.debitMinor ?? "10000", "PHP"),
        description: "Cash movement",
      },
      {
        id: createAccountingIdentifier("journal-line", input.id + ":line-2"),
        lineNumber: 2,
        accountId: capital.id,
        side: input.journalType === "closing" ? "debit" : "credit",
        amount: MajikMoney.fromMinor(input.creditMinor ?? "10000", "PHP"),
        description: "Capital movement",
      },
    ],
    audit: createAccountingTestAuditMetadata(input.id),
  };
}

function command(reason: string): JournalLifecycleCommand {
  return {
    actor: { id: "accountant-1", kind: "user" },
    occurredAt: parseAccountingInstant("2026-12-30T11:00:00+08:00"),
    reason,
  };
}

/** Persists a journal's draft, submitted, and approved snapshots through the repository. */
export async function createApprovedAccountingTestJournal(
  store: AccountingStore,
  input: {
    readonly id: string;
    readonly context: AccountingContext;
    readonly chart: ChartOfAccountsDefinition;
    readonly journalType?: JournalEntryType;
    readonly debitMinor?: string;
    readonly creditMinor?: string;
  },
): Promise<JournalEntry> {
  const draft = createJournalEntry(createAccountingTestJournalInput(input), {
    context: input.context,
    chart: input.chart,
  });
  await store.journals.createDraft(draft);
  const submitted = submitJournalEntry(draft, command("Ready for approval."), {
    context: input.context,
    chart: input.chart,
  });
  await store.journals.appendSnapshot(submitted, draft.version);
  const approved = approveJournalEntry(submitted, command("Approved for posting."), {
    context: input.context,
    chart: input.chart,
  });
  await store.journals.appendSnapshot(approved, submitted.version);
  return approved;
}

/** Posts and projects a journal through the complete Accounting test store workflow. */
export async function postAccountingTestJournal(
  store: AccountingStore,
  input: {
    readonly id: string;
    readonly context: AccountingContext;
    readonly chart: ChartOfAccountsDefinition;
    readonly journalType?: JournalEntryType;
    readonly debitMinor?: string;
    readonly creditMinor?: string;
  },
): Promise<JournalEntry> {
  const approved = await createApprovedAccountingTestJournal(store, input);
  const prepared = prepareJournalPostingBatch({
    id: createAccountingIdentifier("posting-batch", "batch:" + input.id),
    idempotencyKey: "key:" + input.id,
    occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    actor: { id: "posting-service", kind: "service" },
    source: { system: "accountingTest-tests", type: "journal", identifier: input.id },
    items: [{ journal: approved, context: input.context, chart: input.chart }],
  });
  const committed = await commitJournalPostingBatch(prepared, store.journals);
  await store.projectJournalBatch(committed);
  const posted = committed.journals[0];
  if (posted === undefined) throw new Error("Expected the Accounting test fixture journal to be posted.");
  return posted;
}

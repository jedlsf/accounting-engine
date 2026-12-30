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
  createJournalPostingRequestFingerprint,
  createJournalPostingBatch,
  createJournalPostingBatchId,
  createJournalPostingBatchInput,
  createJournalPostingBatchInput,
  createJournalPostingBatchInput,
  createReversalJournal,
  parseAccountingDate,
  parseAccountingInstant,
  prepareJournalPostingBatch,
  rejectJournalEntry,
  reopenRejectedJournal,
  submitJournalEntry,
} from "../../src/index.js";
import type {
  AccountingContext,
  ChartOfAccountsDefinition,
  JournalEntry,
  JournalEntryInput,
  JournalEntryType,
  JournalLifecycleCommand,
  JournalPostingItem,
  LedgerBookDefinition,
  AccountingStore,
} from "../../src/index.js";

/** Stable audit metadata used by all Phase 3 unit fixtures. */
export function phase3Audit(sourceId: string) {
  return {
    createdAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    createdBy: { id: "accountant-1", kind: "user" as const },
    source: { system: "accounting-engine-tests", type: "phase-3-fixture", identifier: sourceId },
  };
}

/** Creates a complete, minimal ledger context for one explicit accounting period. */
export function phase3Fixture(period: {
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
    id: createAccountingIdentifier("entity", "entity:phase3-fixture"),
    legalName: "Phase 3 Fixture Company",
    jurisdictionCode: "PH",
    audit: phase3Audit("entity"),
  });
  const basis = createAccountingBasisDefinition({
    id: createAccountingIdentifier("basis", "basis:phase3-fixture"),
    code: "PFRS",
    name: "Philippine Financial Reporting Standards",
    family: "PFRS",
    authority: "FSRSC",
    version: 1,
    jurisdictionCode: "PH",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    sourceReferences: ["https://example.test/pfrs"],
    audit: phase3Audit("basis"),
  });
  const calendar = createFiscalCalendarDefinition({
    id: createAccountingIdentifier("calendar", "calendar:phase3-fixture"),
    code: "CAL",
    name: "Calendar Year",
    version: 1,
    yearStartMonth: 1,
    yearStartDay: 1,
    periodization: { kind: "monthly" },
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: phase3Audit("calendar"),
  });
  const book = createLedgerBookDefinition({
    id: createAccountingIdentifier("book", "book:phase3-fixture"),
    entityId: entity.id,
    code: "MAIN",
    name: "Primary Ledger",
    accountingBasisId: basis.id,
    functionalCurrencyCode: "PHP",
    fiscalCalendarId: calendar.id,
    version: 1,
    effectiveFrom: parseAccountingDate("2026-01-01"),
    audit: phase3Audit("book"),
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
    audit: phase3Audit(period.id),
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
    audit: phase3Audit("context:" + period.id),
  });
  const assetsId = createAccountingIdentifier("account", "account:phase3-assets");
  const cashId = createAccountingIdentifier("account", "account:phase3-cash");
  const capitalId = createAccountingIdentifier("account", "account:phase3-capital");
  const chart = createChartOfAccountsDefinition({
    id: createAccountingIdentifier("chart", "chart:phase3-v1"),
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
    audit: phase3Audit("chart"),
  }, book);
  return { context, chart, book };
}

/** Creates a balanced journal fixture in the supplied period and chart. */
export function phase3JournalInput(input: {
  readonly id: string;
  readonly context: AccountingContext;
  readonly chart: ChartOfAccountsDefinition;
  readonly journalType?: JournalEntryType;
  readonly debitMinor?: string;
  readonly creditMinor?: string;
}): JournalEntryInput {
  const cash = input.chart.accounts.find((account) => account.code === "1010");
  const capital = input.chart.accounts.find((account) => account.code === "3000");
  if (cash === undefined || capital === undefined) throw new Error("Phase 3 chart fixture is incomplete.");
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
    memo: "Phase 3 accounting fixture.",
    reference: input.id,
    lines: [
      {
        id: createAccountingIdentifier("journal-line", input.id + ":line-1"),
        lineNumber: 1,
        accountId: cash.id,
        side: "debit",
        amount: MajikMoney.fromMinor(input.debitMinor ?? "10000", "PHP"),
        description: "Cash movement",
      },
      {
        id: createAccountingIdentifier("journal-line", input.id + ":line-2"),
        lineNumber: 2,
        accountId: capital.id,
        side: "credit",
        amount: MajikMoney.fromMinor(input.creditMinor ?? "10000", "PHP"),
        description: "Capital movement",
      },
    ],
    audit: phase3Audit(input.id),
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
export async function phase3CreateApproved(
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
  const draft = createJournalEntry(phase3JournalInput(input), {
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

/** Posts and projects a journal through the complete Phase 3 store workflow. */
export async function phase3PostJournal(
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
  const approved = await phase3CreateApproved(store, input);
  const prepared = prepareJournalPostingBatch({
    id: createAccountingIdentifier("posting-batch", "batch:" + input.id),
    idempotencyKey: "key:" + input.id,
    occurredAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"),
    actor: { id: "posting-service", kind: "service" },
    source: { system: "phase3-tests", type: "journal", identifier: input.id },
    items: [{ journal: approved, context: input.context, chart: input.chart }],
  });
  const committed = await commitJournalPostingBatch(prepared, store.journals);
  await store.projectJournalBatch(committed);
  const posted = committed.journals[0];
  if (posted === undefined) throw new Error("Expected the Phase 3 fixture journal to be posted.");
  return posted;
}

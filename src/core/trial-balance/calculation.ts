import { MajikMoney } from "@thezelijah/majik-money";
import { TrialBalanceValidationError } from "./errors.js";
import { MAX_REVERSAL_CHAIN_DEPTH } from "../general-ledger/projection.js";
import type {
  TrialBalance,
  TrialBalanceDimensionValue,
  TrialBalanceCalculationInput,
  TrialBalanceRow,
  TrialBalanceStage,
} from "./types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AccountDefinition } from "../chart-of-accounts/types.js";

/** Maximum number of General Ledger postings accepted by one pure Trial Balance calculation. */
export const MAX_TRIAL_BALANCE_POSTINGS = 1_000_000;

/**
 * Calculates an unadjusted, adjusted, or post-closing Trial Balance.
 *
 * The caller supplies complete relevant ledger history. Prior-period postings
 * become opening balances; current-period movements are filtered by stage.
 * All monetary aggregation uses exact minor-unit BigInt values.
 *
 * @param input Explicit context, chart, as-of date, stage, and General Ledger history.
 * @returns Immutable account-level Trial Balance projection.
 * @throws TrialBalanceValidationError If the selected context, chart, posting history,
 * or reversal lineage is inconsistent.
 */
export function calculateTrialBalance(input: TrialBalanceCalculationInput): TrialBalance {
  if (input.postings.length > MAX_TRIAL_BALANCE_POSTINGS) {
    throw new TrialBalanceValidationError([
      issue("postings", `A Trial Balance calculation may include at most ${MAX_TRIAL_BALANCE_POSTINGS} postings.`),
    ]);
  }
  const { context, chart } = input;
  const period = context.accountingPeriod;
  const currencyCode = context.ledgerBook.functionalCurrencyCode;
  const issues: AccountingValidationIssue[] = [];

  if (chart.bookId !== context.ledgerBook.id) {
    issues.push(issue("chart.bookId", "Chart of accounts must belong to the selected ledger book."));
  }
  if (input.asOfDate < period.startDateInclusive || input.asOfDate >= period.endDateExclusive) {
    issues.push(issue("asOfDate", "Trial Balance as-of date must fall inside the selected accounting period."));
  }
  if (input.stage !== "unadjusted" && input.stage !== "adjusted" && input.stage !== "post-closing") {
    issues.push(issue("stage", "Trial Balance stage must be unadjusted, adjusted, or post-closing."));
  }

  const accounts = new Map<string, AccountDefinition>();
  for (const account of chart.accounts) accounts.set(account.id, account);
  const seen = new Set<string>();
  const journalClassifications = new Map<string, { readonly journalType: GeneralLedgerPosting["journalType"]; readonly reversalOfJournalId?: string }>();

  for (const [index, posting] of input.postings.entries()) {
    const path = `postings[${index}]`;
    if (posting.bookId !== context.ledgerBook.id ||
        posting.entityId !== context.entity.id ||
        posting.accountingBasisId !== context.accountingBasis.id) {
      issues.push(issue(path, "Ledger posting book, entity, and basis must match the selected context."));
    }
    if (!(posting.amount instanceof MajikMoney)) {
      issues.push(issue(`${path}.amount`, "Ledger posting amount must be a MajikMoney instance."));
    } else {
      if (posting.currencyCode !== currencyCode || posting.amount.currency.code !== currencyCode) {
        issues.push(issue(`${path}.amount`, "Ledger posting currency must match the book functional currency."));
      }
      if (posting.amount.toMinorBigInt() <= 0n) {
        issues.push(issue(`${path}.amount`, "Ledger posting amount must be positive."));
      }
    }
    if (posting.side !== "debit" && posting.side !== "credit") {
      issues.push(issue(`${path}.side`, "Ledger posting side must be debit or credit."));
    }
    const supportedJournalTypes = ["general", "adjusting", "opening", "closing", "reversal", "system"];
    if (!supportedJournalTypes.includes(posting.journalType) ||
        !supportedJournalTypes.includes(posting.effectiveJournalType)) {
      issues.push(issue(`${path}.journalType`, "Ledger posting contains an unsupported journal classification."));
    }
    if (posting.chartOfAccountsId !== chart.id) {
      issues.push(issue(`${path}.chartOfAccountsId`, "Every included posting must reference the selected chart version."));
    }
    const account = accounts.get(posting.accountId);
    if (account === undefined || account.postingBehavior !== "postable") {
      issues.push(issue(`${path}.accountId`, "Every ledger posting must resolve to a postable account in the selected chart."));
    }
    const identity = postingKey(posting);
    if (seen.has(identity)) issues.push(issue(path, "Ledger history contains a duplicate journal-line posting."));
    seen.add(identity);

    if (posting.accountingDate >= period.startDateInclusive &&
        posting.accountingDate < period.endDateExclusive &&
        posting.accountingPeriodId !== period.id) {
      issues.push(issue(`${path}.accountingPeriodId`, "A posting dated inside the selected period must reference that period."));
    }
    if (posting.journalType === "reversal" && posting.reversalOfJournalId === undefined) {
      issues.push(issue(`${path}.reversalOfJournalId`, "Reversal posting is missing its original journal reference."));
    }
    const existing = journalClassifications.get(posting.journalId);
    if (existing !== undefined &&
        (existing.journalType !== posting.journalType ||
         existing.reversalOfJournalId !== posting.reversalOfJournalId)) {
      issues.push(issue(path, "Lines from one journal contain inconsistent journal classification metadata."));
    } else if (existing === undefined) {
      journalClassifications.set(posting.journalId, {
        journalType: posting.journalType,
        ...(posting.reversalOfJournalId === undefined ? {} : { reversalOfJournalId: posting.reversalOfJournalId }),
      });
    }
  }

  const effectiveTypes = new Map<string, GeneralLedgerPosting["journalType"]>();
  const resolve = (journalId: string, visiting: Set<string>): GeneralLedgerPosting["journalType"] | undefined => {
    const cached = effectiveTypes.get(journalId);
    if (cached !== undefined) return cached;
    const source = journalClassifications.get(journalId);
    if (source === undefined) {
      issues.push(issue("postings.reversalOfJournalId", `Reversal original journal ${journalId} is not present in the supplied ledger history.`));
      return undefined;
    }
    if (source.journalType !== "reversal") {
      effectiveTypes.set(journalId, source.journalType);
      return source.journalType;
    }
    if (visiting.has(journalId)) {
      issues.push(issue("postings.reversalOfJournalId", "Reversal journal lineage contains a cycle."));
      return undefined;
    }
    if (visiting.size >= MAX_REVERSAL_CHAIN_DEPTH) {
      issues.push(issue("postings.reversalOfJournalId", `Reversal journal lineage exceeds the maximum depth of ${MAX_REVERSAL_CHAIN_DEPTH}.`));
      return undefined;
    }
    const originalId = source.reversalOfJournalId;
    if (originalId === undefined) {
      issues.push(issue("postings.reversalOfJournalId", "Reversal journal lineage is incomplete."));
      return undefined;
    }
    visiting.add(journalId);
    const resolved = resolve(originalId, visiting);
    visiting.delete(journalId);
    if (resolved !== undefined) effectiveTypes.set(journalId, resolved);
    return resolved;
  };

  for (const journalId of journalClassifications.keys()) resolve(journalId, new Set<string>());
  for (const posting of input.postings) {
    if (effectiveTypes.get(posting.journalId) !== posting.effectiveJournalType) {
      issues.push(issue("postings.effectiveJournalType", "Stored effective journal classification does not match the resolved reversal lineage."));
    }
  }
  if (issues.length > 0) throw new TrialBalanceValidationError(issues);

  const filters = input.dimensionFilters ?? [];
  const requestedGroupIds = input.groupByDimensionIds ?? [];
  const groupIds = [...new Set(requestedGroupIds)].sort();
  if (groupIds.length !== requestedGroupIds.length) {
    issues.push(issue("groupByDimensionIds", "A dimension may appear only once in Trial Balance grouping."));
  }
  const requestedAccounts = input.accountIds ?? [];
  for (const [index, accountId] of requestedAccounts.entries()) {
    const account = accounts.get(accountId);
    if (account === undefined || account.postingBehavior !== "postable") {
      issues.push(issue(`accountIds[${index}]`, "Account filter must reference a postable account in the selected chart."));
    }
  }
  if (issues.length > 0) throw new TrialBalanceValidationError(issues);
  const selectedAccounts = input.accountIds === undefined
    ? chart.accounts.filter((account) => account.postingBehavior === "postable")
    : chart.accounts.filter((account) => input.accountIds!.includes(account.id) && account.postingBehavior === "postable");
  const buckets = new Map<string, MutableRow>();
  const selectedPostings = input.postings.filter((posting) =>
    posting.accountingDate <= input.asOfDate &&
    (input.accountIds === undefined || input.accountIds.includes(posting.accountId)) &&
    matchesDimensions(posting, filters) &&
    (posting.accountingDate < period.startDateInclusive ||
      (posting.accountingPeriodId === period.id &&
       isIncludedInStage(effectiveTypes.get(posting.journalId), input.stage))));

  for (const posting of selectedPostings) {
    if (posting.accountingDate >= period.startDateInclusive &&
        (posting.accountingPeriodId !== period.id ||
         !isIncludedInStage(effectiveTypes.get(posting.journalId), input.stage))) {
      continue;
    }
    const account = accounts.get(posting.accountId);
    if (account === undefined) continue;
    const dimensionValues = groupIds.map((dimensionId) => {
      const assignment = posting.dimensions.find((item) => item.dimensionId === dimensionId);
      return Object.freeze({
        dimensionId,
        valueCode: assignment?.valueCode ?? null,
        ...(assignment?.valueLabel === undefined ? {} : { valueLabel: assignment.valueLabel }),
      });
    });
    const key = rowKey(account.id, dimensionValues);
    let row = buckets.get(key);
    if (row === undefined) {
      row = newMutableRow(account, dimensionValues, currencyCode);
      buckets.set(key, row);
    }
    const amount = posting.amount.toMinorBigInt();
    if (posting.accountingDate < period.startDateInclusive) {
      if (posting.side === "debit") row.openingDebitMinor += amount;
      else row.openingCreditMinor += amount;
      continue;
    }
    if (posting.accountingPeriodId !== period.id ||
        !isIncludedInStage(effectiveTypes.get(posting.journalId), input.stage)) {
      continue;
    }
    if (posting.side === "debit") row.periodDebitMinor += amount;
    else row.periodCreditMinor += amount;
  }

  if (input.includeZeroBalances === true) {
    const unassignedDimensions: readonly TrialBalanceDimensionValue[] = Object.freeze(groupIds.map((dimensionId) =>
      Object.freeze({ dimensionId, valueCode: null })));
    for (const account of selectedAccounts) {
      const key = rowKey(account.id, unassignedDimensions);
      if (!buckets.has(key)) {
        buckets.set(key, newMutableRow(account, unassignedDimensions, currencyCode));
      }
    }
  }

  const rows = [...buckets.values()]
    .map(toTrialBalanceRow)
    .sort((left, right) =>
      left.accountCode.localeCompare(right.accountCode) ||
      left.accountId.localeCompare(right.accountId) ||
      dimensionSortKey(left.dimensions).localeCompare(dimensionSortKey(right.dimensions)));
  let debitTotal = 0n;
  let creditTotal = 0n;
  for (const row of rows) {
    debitTotal += row.debitBalance.toMinorBigInt();
    creditTotal += row.creditBalance.toMinorBigInt();
  }

  return Object.freeze({
    bookId: context.ledgerBook.id,
    accountingPeriodId: period.id,
    periodStartDateInclusive: period.startDateInclusive,
    periodEndDateExclusive: period.endDateExclusive,
    asOfDate: input.asOfDate,
    stage: input.stage,
    currencyCode,
    rows: Object.freeze(rows),
    totalDebitBalance: money(debitTotal, currencyCode),
    totalCreditBalance: money(creditTotal, currencyCode),
    balanced: debitTotal === creditTotal,
    includedPostingCount: selectedPostings.filter((posting) =>
      posting.accountingDate < period.startDateInclusive ||
      (posting.accountingPeriodId === period.id &&
       isIncludedInStage(effectiveTypes.get(posting.journalId), input.stage))).length,
    queryScope: Object.freeze({
      accountFilterApplied: input.accountIds !== undefined,
      dimensionFilterCount: filters.length,
      groupByDimensionIds: Object.freeze([...groupIds]),
      includeZeroBalances: input.includeZeroBalances === true,
    }),
  });
}

/** Mutable internal accumulator; never exposed from the public API. */
interface MutableRow {
  readonly account: AccountDefinition;
  readonly currencyCode: TrialBalance["currencyCode"];
  readonly dimensions: readonly TrialBalanceDimensionValue[];
  openingDebitMinor: bigint;
  openingCreditMinor: bigint;
  periodDebitMinor: bigint;
  periodCreditMinor: bigint;
}

function newMutableRow(
  account: AccountDefinition,
  dimensions: readonly TrialBalanceDimensionValue[],
  currencyCode: TrialBalance["currencyCode"],
): MutableRow {
  return {
    account,
    currencyCode,
    dimensions: Object.freeze([...dimensions]),
    openingDebitMinor: 0n,
    openingCreditMinor: 0n,
    periodDebitMinor: 0n,
    periodCreditMinor: 0n,
  };
}

function toTrialBalanceRow(row: MutableRow): TrialBalanceRow {
  const openingNet = row.openingDebitMinor - row.openingCreditMinor;
  const periodNet = row.periodDebitMinor - row.periodCreditMinor;
  const endingNet = openingNet + periodNet;
  return Object.freeze({
    accountId: row.account.id,
    accountCode: row.account.code,
    accountName: row.account.name,
    accountType: row.account.accountType,
    normalBalance: row.account.normalBalance,
    dimensions: row.dimensions,
    openingDebitBalance: money(openingNet > 0n ? openingNet : 0n, row.currencyCode),
    openingCreditBalance: money(openingNet < 0n ? -openingNet : 0n, row.currencyCode),
    periodDebitMovements: money(row.periodDebitMinor, row.currencyCode),
    periodCreditMovements: money(row.periodCreditMinor, row.currencyCode),
    debitBalance: money(endingNet > 0n ? endingNet : 0n, row.currencyCode),
    creditBalance: money(endingNet < 0n ? -endingNet : 0n, row.currencyCode),
    netBalanceMinorUnits: endingNet.toString(),
  });
}

function isIncludedInStage(
  effectiveType: GeneralLedgerPosting["journalType"] | undefined,
  stage: TrialBalanceStage,
): boolean {
  if (effectiveType === undefined) return false;
  if (stage === "unadjusted") return effectiveType !== "adjusting" && effectiveType !== "closing";
  if (stage === "adjusted") return effectiveType !== "closing";
  return true;
}

function matchesDimensions(
  posting: GeneralLedgerPosting,
  filters: readonly import("../accounting-foundations/types.js").AccountingDimensionAssignment[],
): boolean {
  return filters.every((filter) => posting.dimensions.some((assignment) =>
    assignment.dimensionId === filter.dimensionId && assignment.valueCode === filter.valueCode));
}

function rowKey(accountId: string, dimensions: readonly TrialBalanceDimensionValue[]): string {
  return accountId + "\u0000" + dimensionSortKey(dimensions);
}

function dimensionSortKey(dimensions: readonly TrialBalanceDimensionValue[]): string {
  return dimensions.map((item) => `${item.dimensionId}=${item.valueCode ?? ""}`).join("\u0000");
}

function postingKey(posting: GeneralLedgerPosting): string {
  return posting.journalId + "\u0000" + posting.journalLineId;
}

function money(minorUnits: bigint, currencyCode: TrialBalance["currencyCode"]): MajikMoney {
  return MajikMoney.fromMinor(minorUnits.toString(), currencyCode);
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

import { cloneAndFreeze } from "../common/immutable.js";
import { ReconciliationValidationError } from "./errors.js";
import type {
  ReconciliationAccountResult,
  ReconciliationException,
  ReconciliationLedgerLine,
  ReconciliationMatch,
  ReconciliationRun,
  ReconciliationRunInput,
  ReconciliationSourceItem,
} from "./types.js";
import { validateReconciliationRunInput } from "./validation.js";

/**
 * Creates an immutable reconciliation from a source snapshot and verified Accounting Actuals.
 *
 * Only caller-supplied matching references are used for line-level pairing. Items without
 * a shared reference still participate in account/currency aggregation, but are not
 * assigned speculative matches. The factory never creates journals or changes balances.
 *
 * @param input Exact source snapshot, readAccountingActuals result, scope, and explicit match keys.
 * @returns Immutable reconciliation run retaining both revision numbers and all exceptions.
 * @throws ReconciliationValidationError When source or actuals scope violates the contract.
 */
export function createReconciliationRun(input: ReconciliationRunInput): ReconciliationRun {
  const issues = validateReconciliationRunInput(input);
  if (issues.length > 0) throw new ReconciliationValidationError(issues);

  const { scope, mode } = input;
  const sourceItems = input.sourceItems.filter((item) => isIncluded(item.accountingDate, scope, mode));
  const matchingReferences = new Map(
    (input.ledgerMatchingReferences ?? []).map((reference) => [
      `${reference.journalId}\u0000${reference.journalLineId}`,
      reference.matchingReference,
    ] as const),
  );
  const ledgerPostings = input.ledgerHistory.postings.filter((posting) =>
    posting.accountingDate <= scope.asOfDate &&
    isIncludedInStage(posting.effectiveJournalType, input.ledgerHistory.stage) &&
    (mode === "ending-balance" ||
      (posting.accountingDate >= scope.periodStartDateInclusive &&
       posting.accountingDate < scope.periodEndDateExclusive)));

  const ledgerLines: ReconciliationLedgerLine[] = ledgerPostings.map((posting) => {
    const matchingReference = matchingReferences.get(`${posting.journalId}\u0000${posting.journalLineId}`);
    const magnitude = posting.amount.toMinorBigInt();
    return Object.freeze({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      postingBatchId: posting.sourceJournalBatchId,
      accountId: posting.accountId,
      accountingDate: posting.accountingDate,
      currencyCode: posting.currencyCode,
      signedMinorUnits: (posting.side === "debit" ? magnitude : -magnitude).toString(),
      sourceFingerprint: posting.sourceJournalRequestFingerprint,
      ...(matchingReference === undefined ? {} : { matchingReference }),
    });
  });

  const accounts = aggregateAccounts(sourceItems, input.ledgerHistory.trialBalance, ledgerLines, mode);
  const { matches, exceptions, matchingAssessment } = matchByExplicitReference(sourceItems, ledgerLines);
  const inputComplete = input.sourceSnapshot.complete &&
    input.ledgerHistory.complete === true &&
    input.ledgerHistory.reconciliationStatus === "reconciled";
  const hasVariance = accounts.some((account) => account.status === "out-of-balance");
  const status = !inputComplete
    ? "incomplete"
    : hasVariance
      ? "out-of-balance"
      : exceptions.length > 0
        ? "requires-review"
        : "reconciled";

  return Object.freeze({
    id: input.id,
    version: input.version,
    scope: cloneAndFreeze(scope),
    mode,
    sourceSnapshot: cloneAndFreeze(input.sourceSnapshot),
    sourceItems: Object.freeze(sourceItems.map((item) => cloneAndFreeze(item))),
    ledgerLines: Object.freeze(ledgerLines),
    matches: Object.freeze(matches),
    accounts: Object.freeze(accounts),
    exceptions: Object.freeze(exceptions),
    status,
    inputComplete,
    summary: Object.freeze({
      sourceItemCount: sourceItems.length,
      ledgerLineCount: ledgerLines.length,
      matchedCount: matches.length,
      accountCount: accounts.length,
      exceptionCount: exceptions.length,
      matchingAssessment,
    }),
    ledgerHistory: Object.freeze({
      sourceHistoryRevision: input.ledgerHistory.sourceHistoryRevision,
      projectionRevision: input.ledgerHistory.projectionRevision,
      sourceHistoryFingerprint: input.ledgerHistory.sourceHistoryFingerprint,
      complete: input.ledgerHistory.complete,
      reconciliationStatus: input.ledgerHistory.reconciliationStatus,
      stage: input.ledgerHistory.stage,
      chartOfAccounts: cloneAndFreeze(input.ledgerHistory.chartOfAccounts),
    }),
    audit: cloneAndFreeze(input.audit),
  });
}

function isIncluded(
  date: string,
  scope: ReconciliationRunInput["scope"],
  mode: ReconciliationRunInput["mode"],
): boolean {
  if (date > scope.asOfDate) return false;
  if (mode === "ending-balance") return true;
  return date >= scope.periodStartDateInclusive && date < scope.periodEndDateExclusive;
}

function aggregateAccounts(
  sourceItems: readonly ReconciliationSourceItem[],
  trialBalance: ReconciliationRunInput["ledgerHistory"]["trialBalance"],
  ledgerLines: readonly ReconciliationLedgerLine[],
  mode: ReconciliationRunInput["mode"],
): ReconciliationAccountResult[] {
  const groups = new Map<string, {
    readonly accountId: ReconciliationSourceItem["accountId"];
    readonly currencyCode: ReconciliationSourceItem["currencyCode"];
    source: bigint;
    ledger: bigint;
    sourceCount: number;
    ledgerCount: number;
  }>();
  for (const item of sourceItems) {
    const key = `${item.accountId}\u0000${item.currencyCode}`;
    const group = groups.get(key) ?? {
      accountId: item.accountId,
      currencyCode: item.currencyCode,
      source: 0n,
      ledger: 0n,
      sourceCount: 0,
      ledgerCount: 0,
    };
    group.source += BigInt(item.signedMinorUnits);
    group.sourceCount += 1;
    groups.set(key, group);
  }

  const ledgerLineCounts = new Map<string, number>();
  for (const line of ledgerLines) {
    const key = `${line.accountId}\u0000${line.currencyCode}`;
    ledgerLineCounts.set(key, (ledgerLineCounts.get(key) ?? 0) + 1);
  }
  for (const row of trialBalance.rows) {
    const key = `${row.accountId}\u0000${trialBalance.currencyCode}`;
    const group = groups.get(key) ?? {
      accountId: row.accountId,
      currencyCode: trialBalance.currencyCode,
      source: 0n,
      ledger: 0n,
      sourceCount: 0,
      ledgerCount: 0,
    };
    const ledgerAmount = mode === "ending-balance"
      ? BigInt(row.netBalanceMinorUnits)
      : row.periodDebitMovements.toMinorBigInt() - row.periodCreditMovements.toMinorBigInt();
    group.ledger += ledgerAmount;
    group.ledgerCount += ledgerLineCounts.get(key) ?? 0;
    groups.set(key, group);
  }

  return [...groups.values()]
    .sort((left, right) =>
      left.accountId.localeCompare(right.accountId) ||
      left.currencyCode.localeCompare(right.currencyCode),
    )
    .map((group) => {
      const variance = group.ledger - group.source;
      return Object.freeze({
        accountId: group.accountId,
        currencyCode: group.currencyCode,
        sourceMinorUnits: group.source.toString(),
        ledgerMinorUnits: group.ledger.toString(),
        varianceMinorUnits: variance.toString(),
        status: variance === 0n ? "reconciled" : "out-of-balance",
        sourceItemCount: group.sourceCount,
        ledgerLineCount: group.ledgerCount,
      });
    });
}

function isIncludedInStage(
  effectiveJournalType: ReconciliationRunInput["ledgerHistory"]["postings"][number]["effectiveJournalType"],
  stage: ReconciliationRunInput["ledgerHistory"]["stage"],
): boolean {
  if (stage === "unadjusted") return effectiveJournalType !== "adjusting" && effectiveJournalType !== "closing";
  if (stage === "adjusted") return effectiveJournalType !== "closing";
  return true;
}

function matchByExplicitReference(
  sourceItems: readonly ReconciliationSourceItem[],
  ledgerLines: readonly ReconciliationLedgerLine[],
): {
  matches: ReconciliationMatch[];
  exceptions: ReconciliationException[];
  matchingAssessment: "not-requested" | "performed";
} {
  const sourceByReference = groupByReference(
    sourceItems.filter((item) => item.matchingReference !== undefined),
    (item) => item.matchingReference!,
  );
  const ledgerByReference = groupByReference(
    ledgerLines.filter((line) => line.matchingReference !== undefined),
    (line) => line.matchingReference!,
  );
  const references = [...new Set([...sourceByReference.keys(), ...ledgerByReference.keys()])].sort();
  if (references.length === 0) return { matches: [], exceptions: [], matchingAssessment: "not-requested" };
  const matches: ReconciliationMatch[] = [];
  const exceptions: ReconciliationException[] = [];
  for (const reference of references) {
    const sources = sourceByReference.get(reference) ?? [];
    const ledgers = ledgerByReference.get(reference) ?? [];
    if (sources.length !== 1 || ledgers.length !== 1) {
      if (sources.length > 1 || ledgers.length > 1) {
        exceptions.push(Object.freeze({
          code: "ambiguous-matching-reference",
          ...(sources[0] === undefined ? {} : { sourceItemId: sources[0].id }),
          ...(ledgers[0] === undefined ? {} : { journalId: ledgers[0].journalId, journalLineId: ledgers[0].journalLineId }),
          matchingReference: reference,
          message: "The explicit matching reference does not identify exactly one source item and one ledger line.",
        }));
      } else if (sources.length === 1) {
        exceptions.push(Object.freeze({
          code: "source-without-ledger-match",
          sourceItemId: sources[0]!.id,
          matchingReference: reference,
          message: "No General Ledger line carries this explicit matching reference.",
        }));
      } else if (ledgers.length === 1) {
        exceptions.push(Object.freeze({
          code: "ledger-without-source-match",
          journalId: ledgers[0]!.journalId,
          journalLineId: ledgers[0]!.journalLineId,
          matchingReference: reference,
          message: "No source item carries this explicit matching reference.",
        }));
      }
      continue;
    }
    const source = sources[0]!;
    const ledger = ledgers[0]!;
    const exact = source.accountId === ledger.accountId &&
      source.currencyCode === ledger.currencyCode &&
      source.signedMinorUnits === ledger.signedMinorUnits &&
      source.accountingDate === ledger.accountingDate;
    if (!exact) {
      exceptions.push(Object.freeze({
        code: "matching-reference-value-mismatch",
        sourceItemId: source.id,
        journalId: ledger.journalId,
        journalLineId: ledger.journalLineId,
        matchingReference: reference,
        message: "The shared reference identifies records whose account, currency, signed amount, or accounting date differs.",
      }));
      continue;
    }
    matches.push(Object.freeze({
      sourceItemId: source.id,
      journalId: ledger.journalId,
      journalLineId: ledger.journalLineId,
      matchingReference: reference,
    }));
  }
  return { matches, exceptions, matchingAssessment: "performed" };
}

function groupByReference<T>(
  items: readonly T[],
  getReference: (item: T) => string,
): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const reference = getReference(item);
    const group = result.get(reference) ?? [];
    group.push(item);
    result.set(reference, group);
  }
  return result;
}

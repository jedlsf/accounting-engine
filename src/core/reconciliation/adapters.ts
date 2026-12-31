import { FinancialStatementValidationError } from "../financial-reporting/errors.js";
import { ReconciliationValidationError } from "./errors.js";
import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import type { GeneralLedgerPosting } from "../general-ledger/types.js";
import type { OpenItemSnapshot, SubledgerControlBalance } from "../subledger-accounting/types.js";
import type { BankStatementImport } from "../cash-and-bank-accounting/types.js";
import type { InventoryValuationSnapshot } from "../inventory-accounting/types.js";
import type { FixedAssetRecord, DepreciationSchedule } from "../fixed-asset-accounting/types.js";
import type { TrialBalance } from "../trial-balance/types.js";
import type { FinancialStatementMappingSet, FinancialStatementProjection, FinancialStatementType } from "../financial-reporting/types.js";
import type {
  FinancialStatementColumnReconciliation,
  FinancialStatementLineVariance,
  ReconciliationLedgerMatchingReference,
  ReconciliationSourceItem,
} from "./types.js";

/** Date basis chosen when normalizing a bank statement line to an accounting date. */
export type BankStatementReconciliationDateBasis = "transaction-date" | "value-date";

/**
 * Converts bank statement lines to debit-positive/credit-negative cash movements.
 *
 * Inflows increase the bank asset and are positive; outflows reduce it and are negative.
 * Value date is the default; callers may explicitly select transaction date.
 */
export function toReconciliationItemsFromBankStatementImport(
  statement: BankStatementImport,
  options: { readonly dateBasis?: BankStatementReconciliationDateBasis } = {},
): readonly ReconciliationSourceItem[] {
  const dateBasis = options.dateBasis ?? "value-date";
  return Object.freeze(statement.lines.map((line) => Object.freeze({
    id: line.id,
    accountId: statement.controlAccountId,
    accountingDate: dateBasis === "value-date" ? line.valueDate : line.transactionDate,
    currencyCode: statement.currencyCode,
    signedMinorUnits: (line.direction === "inflow"
      ? line.amount.toMinorBigInt()
      : -line.amount.toMinorBigInt()).toString(),
    source: Object.freeze({
      system: line.provenance.source.system,
      type: "bank-statement-line",
      identifier: line.sourceLineReference,
      version: String(line.provenance.recordVersion),
    }),
    sourceFingerprint: line.provenance.sourceFingerprint,
    ...(line.bankReference === undefined ? {} : { matchingReference: line.bankReference }),
  })));
}

/** Converts one source-side control balance to a normalized reconciliation item. */
export function toReconciliationItemsFromSubledgerControlBalance(
  balance: SubledgerControlBalance,
): readonly ReconciliationSourceItem[] {
  const firstSource = balance.sourceReferences[0];
  return Object.freeze([Object.freeze({
    id: `${balance.domain}:${balance.bookId}:${balance.controlAccountId}:${balance.currencyCode}`,
    accountId: balance.controlAccountId,
    accountingDate: balance.asOfDate,
    currencyCode: balance.currencyCode,
    signedMinorUnits: balance.balanceMinorUnits,
    source: Object.freeze({
      system: firstSource?.source.system ?? "accounting-engine-subledger",
      type: "subledger-control-balance",
      identifier: firstSource?.recordId ?? balance.sourceFingerprint,
      version: String(firstSource?.recordVersion ?? 1),
    }),
    sourceFingerprint: balance.sourceFingerprint,
  })]);
}

/** Converts AR/AP open items to signed outstanding control-account positions. */
export function toReconciliationItemsFromOpenItems(
  items: readonly OpenItemSnapshot<"accounts-receivable" | "accounts-payable">[],
  asOfDate: AccountingDate,
): readonly ReconciliationSourceItem[] {
  return Object.freeze(items.filter((item) => item.status !== "settled").map((item) => {
    const amount = item.outstandingAmount.toMinorBigInt();
    const signed = item.domain === "accounts-receivable" ? amount : -amount;
    return Object.freeze({
      id: item.id,
      accountId: item.controlAccountId,
      accountingDate: asOfDate,
      currencyCode: item.currencyCode,
      signedMinorUnits: signed.toString(),
      source: Object.freeze({
        ...item.provenance.source,
        identifier: item.documentReference,
        version: String(item.version),
      }),
      sourceFingerprint: item.provenance.sourceFingerprint,
      matchingReference: item.documentReference,
    });
  }));
}

/** Converts inventory carrying-value snapshots to debit-positive control positions. */
export function toReconciliationItemsFromInventorySnapshots(
  snapshots: readonly InventoryValuationSnapshot[],
): readonly ReconciliationSourceItem[] {
  return Object.freeze(snapshots.map((snapshot) => Object.freeze({
    id: snapshot.id,
    accountId: snapshot.inventoryControlAccountId,
    accountingDate: snapshot.valuationDate,
    currencyCode: snapshot.carryingValue.currency.code,
    signedMinorUnits: snapshot.carryingValue.toMinorString(),
    source: Object.freeze({
      ...snapshot.provenance.source,
      identifier: snapshot.itemReference,
      version: String(snapshot.version),
    }),
    sourceFingerprint: snapshot.provenance.sourceFingerprint,
    matchingReference: snapshot.itemReference,
  })));
}

/**
 * Converts one fixed-asset snapshot and at most one applicable depreciation schedule
 * to gross-cost and accumulated-depreciation positions. Multiple schedule versions
 * are not accepted implicitly, preventing double counting.
 */
export function toReconciliationItemsFromFixedAsset(
  asset: FixedAssetRecord,
  schedule: DepreciationSchedule | undefined,
  asOfDate: AccountingDate,
): readonly ReconciliationSourceItem[] {
  const issues: AccountingValidationIssue[] = [];
  if (schedule !== undefined && schedule.assetId !== asset.id) {
    issues.push({ code: "inconsistent", path: "schedule.assetId", message: "Depreciation schedule must belong to the fixed asset being reconciled." });
  }
  if (asset.openingAccumulatedDepreciation.currency.code !== asset.grossCost.currency.code) {
    issues.push({ code: "inconsistent", path: "asset.openingAccumulatedDepreciation", message: "Opening accumulated depreciation must use the asset's functional currency." });
  }
  let recognized = 0n;
  if (schedule !== undefined) {
    for (const [index, line] of schedule.lines.entries()) {
      if (line.accountingDate > asOfDate) continue;
      if (line.recognizedAmount.currency.code !== asset.grossCost.currency.code) {
        issues.push({
          code: "inconsistent",
          path: `schedule.lines[${index}].recognizedAmount`,
          message: "Depreciation schedule currency must match fixed-asset cost currency.",
        });
        continue;
      }
      if (line.recognizedAmount.toMinorBigInt() < 0n) {
        issues.push({
          code: "out-of-range",
          path: `schedule.lines[${index}].recognizedAmount`,
          message: "Recognized depreciation must be a non-negative magnitude.",
        });
        continue;
      }
      recognized += line.recognizedAmount.toMinorBigInt();
    }
  }
  if (issues.length > 0) throw new ReconciliationValidationError(issues);
  const accumulated = asset.openingAccumulatedDepreciation.toMinorBigInt() + recognized;
  const scheduleFingerprint = schedule?.provenance.sourceFingerprint ?? asset.provenance.sourceFingerprint;
  return Object.freeze([
    Object.freeze({
      id: `${asset.id}:gross-cost`,
      accountId: asset.grossAssetAccountId,
      accountingDate: asOfDate,
      currencyCode: asset.grossCost.currency.code,
      signedMinorUnits: asset.grossCost.toMinorString(),
      source: Object.freeze({
        system: asset.provenance.source.system,
        type: "fixed-asset-gross-cost",
        identifier: asset.assetReference,
        version: String(asset.version),
      }),
      sourceFingerprint: asset.provenance.sourceFingerprint,
      matchingReference: `${asset.assetReference}:gross-cost`,
    }),
    Object.freeze({
      id: `${asset.id}:accumulated-depreciation`,
      accountId: asset.accumulatedDepreciationAccountId,
      accountingDate: asOfDate,
      currencyCode: asset.openingAccumulatedDepreciation.currency.code,
      signedMinorUnits: (-accumulated).toString(),
      source: Object.freeze({
        system: asset.provenance.source.system,
        type: "fixed-asset-accumulated-depreciation",
        identifier: asset.assetReference,
        version: String(schedule?.version ?? asset.version),
      }),
      sourceFingerprint: scheduleFingerprint,
      matchingReference: `${asset.assetReference}:accumulated-depreciation`,
    }),
  ]);
}

/** Converts a Trial Balance into one source-side ending position per account. */
export function toReconciliationItemsFromTrialBalance(
  trialBalance: TrialBalance,
  source: AccountingSourceReference,
  sourceFingerprint: string,
): readonly ReconciliationSourceItem[] {
  if (trialBalance.queryScope.accountFilterApplied ||
      trialBalance.queryScope.dimensionFilterCount > 0 ||
      trialBalance.queryScope.groupByDimensionIds.length > 0 ||
      trialBalance.queryScope.includeZeroBalances !== true) {
    throw new ReconciliationValidationError([{
      code: "inconsistent",
      path: "trialBalance.queryScope",
      message: "Trial Balance normalization requires an unfiltered, ungrouped book-level snapshot.",
    }]);
  }
  return Object.freeze(trialBalance.rows.map((row) => Object.freeze({
    id: `${trialBalance.accountingPeriodId}:${row.accountId}`,
    accountId: row.accountId,
    accountingDate: trialBalance.asOfDate,
    currencyCode: trialBalance.currencyCode,
    signedMinorUnits: row.netBalanceMinorUnits,
    source: Object.freeze({
      ...source,
      identifier: `${source.identifier}:${row.accountId}`,
      version: source.version ?? String(trialBalance.includedPostingCount),
    }),
    sourceFingerprint,
  })));
}

/** Builds an explicit match-key binding from caller-owned source/journal correspondence. */
export function createLedgerMatchingReference(
  posting: Pick<GeneralLedgerPosting, "journalId" | "journalLineId">,
  matchingReference: string,
): ReconciliationLedgerMatchingReference {
  return Object.freeze({
    journalId: posting.journalId,
    journalLineId: posting.journalLineId,
    matchingReference,
  });
}

/** Recomputes account-backed statement detail lines from the exact Trial Balance and mapping set. */
export function reconcileFinancialStatementColumn(input: {
  readonly projection: FinancialStatementProjection;
  readonly columnIndex: number;
  readonly mappingSet: FinancialStatementMappingSet;
  readonly trialBalance: TrialBalance;
}): FinancialStatementColumnReconciliation {
  const column = input.projection.columns[input.columnIndex];
  if (column === undefined) {
    throw new FinancialStatementValidationError([{
      code: "out-of-range",
      path: "columnIndex",
      message: "Financial statement projection column does not exist.",
    }]);
  }
  const source = column.trialBalanceSource;
  const queryScope = input.trialBalance.queryScope;
  if (input.projection.mappingSetId !== input.mappingSet.id ||
      input.projection.mappingSetVersion !== input.mappingSet.version ||
      input.mappingSet.bookId !== input.trialBalance.bookId ||
      input.mappingSet.accountingBasisId !== input.projection.accountingBasisId ||
      input.projection.entityId !== source.entityId ||
      input.projection.bookId !== source.bookId ||
      input.projection.accountingBasisId !== source.accountingBasisId ||
      input.projection.currencyCode !== source.currencyCode ||
      input.projection.stage !== source.stage ||
      input.trialBalance.asOfDate !== source.asOfDate ||
      input.trialBalance.bookId !== source.bookId ||
      input.trialBalance.accountingPeriodId !== source.accountingPeriodId ||
      input.trialBalance.periodStartDateInclusive !== source.periodStartDateInclusive ||
      input.trialBalance.periodEndDateExclusive !== source.periodEndDateExclusive ||
      input.trialBalance.stage !== source.stage ||
      input.trialBalance.currencyCode !== source.currencyCode ||
      input.trialBalance.includedPostingCount !== source.includedPostingCount ||
      input.mappingSet.lines.length === 0 ||
      queryScope.accountFilterApplied ||
      queryScope.dimensionFilterCount > 0 ||
      queryScope.groupByDimensionIds.length > 0 ||
      queryScope.includeZeroBalances !== true) {
    throw new FinancialStatementValidationError([{
      code: "inconsistent",
      path: "projection",
      message: "Financial statement, mapping-set, and Trial Balance snapshots have inconsistent scope.",
    }]);
  }
  const rows = new Map(input.trialBalance.rows.map((row) => [row.accountId, row] as const));
  const variances: FinancialStatementLineVariance[] = [];
  let compared = 0;
  let unassessed = 0;
  for (const statement of column.statements) {
    for (const line of statement.lines) {
      if (line.amount === undefined) continue;
      if (line.sourceAccounts.length === 0) {
        unassessed += 1;
        continue;
      }
      let expected = 0n;
      const missingAccountIds: (typeof line.sourceAccounts)[number]["accountId"][] = [];
      for (const accountSource of line.sourceAccounts) {
        if (accountSource.chartOfAccountsId !== column.trialBalanceSource.chartOfAccountsId) {
          throw new FinancialStatementValidationError([{
            code: "inconsistent",
            path: `statements.${statement.statementType}.${line.code}.sourceAccounts`,
            message: "Statement line account source belongs to a different chart-of-accounts version.",
          }]);
        }
        const row = rows.get(accountSource.accountId);
        if (row === undefined) {
          missingAccountIds.push(accountSource.accountId);
          continue;
        }
        let net: bigint;
        switch (accountSource.amountBasis) {
          case "opening-balance":
            net = row.openingDebitBalance.toMinorBigInt() - row.openingCreditBalance.toMinorBigInt();
            break;
          case "period-movement":
            net = row.periodDebitMovements.toMinorBigInt() - row.periodCreditMovements.toMinorBigInt();
            break;
          case "ending-balance":
            net = BigInt(row.netBalanceMinorUnits);
            break;
          default:
            throw new FinancialStatementValidationError([{
              code: "unsupported-value",
              path: `statements.${statement.statementType}.${line.code}.sourceAccounts`,
              message: "Statement account source contains an unsupported Trial Balance amount basis.",
            }]);
        }
        expected += accountSource.positiveSide === "debit" ? net : -net;
      }
      if (line.amount.currencyCode !== input.trialBalance.currencyCode) {
        throw new FinancialStatementValidationError([{
          code: "inconsistent",
          path: `statements.${statement.statementType}.${line.code}.amount`,
          message: "Statement line amount currency differs from the selected Trial Balance currency.",
        }]);
      }
      const actual = BigInt(line.amount.signedMinorUnits);
      if (missingAccountIds.length > 0) {
        unassessed += 1;
        variances.push(Object.freeze({
          statementType: statement.statementType,
          lineId: line.id,
          lineCode: line.code,
          expectedMinorUnits: null,
          actualMinorUnits: actual.toString(),
          varianceMinorUnits: null,
          missingAccountIds: Object.freeze(missingAccountIds),
        }));
        continue;
      }
      const variance = actual - expected;
      compared += 1;
      if (variance !== 0n) {
        variances.push(Object.freeze({
          statementType: statement.statementType,
          lineId: line.id,
          lineCode: line.code,
          expectedMinorUnits: expected.toString(),
          actualMinorUnits: actual.toString(),
          varianceMinorUnits: variance.toString(),
        }));
      }
    }
  }
  return Object.freeze({
    status: variances.some((variance) => variance.varianceMinorUnits !== null && variance.varianceMinorUnits !== "0")
      ? "out-of-balance"
      : unassessed > 0
        ? "partially-reconciled"
        : "reconciled",
    comparedLineCount: compared,
    unassessedLineCount: unassessed,
    variances: Object.freeze(variances),
  });
}

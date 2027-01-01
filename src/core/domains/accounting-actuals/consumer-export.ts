import type { AccountingActualsSnapshot } from "./types.js";
import type { AccountingDate, AccountingCurrencyCode } from "../common/types.js";

/** Versioned, JSON-safe contract for consumers of verified posted Accounting Actuals. */
export interface AccountingActualsConsumerEnvelope {
  readonly contractId: "majikah.accounting-actuals";
  readonly contractVersion: 1;
  readonly producer: { readonly packageName: "@thezelijah/accounting-engine" };
  readonly scope: {
    readonly entityId: string;
    readonly bookId: string;
    readonly accountingBasisId: string;
    readonly accountingPeriodId: string;
    readonly periodStartDateInclusive: AccountingDate;
    readonly periodEndDateExclusive: AccountingDate;
    readonly asOfDate: AccountingDate;
    readonly stage: AccountingActualsSnapshot["stage"];
    readonly currencyCode: AccountingCurrencyCode;
    readonly chartOfAccountsId: string;
    readonly chartOfAccountsVersion: number;
  };
  readonly sourceHistory: {
    readonly revision: number;
    readonly projectionRevision: number;
    /** Canonical source-history fingerprint, not a cryptographic digest. */
    readonly fingerprint: string;
    readonly complete: true;
    readonly reconciliationStatus: "reconciled";
  };
  readonly trialBalance: {
    readonly balanced: true;
    readonly includedPostingCount: number;
    readonly totalDebitMinorUnits: string;
    readonly totalCreditMinorUnits: string;
    readonly rows: readonly {
      readonly accountId: string;
      readonly accountCode: string;
      readonly accountName: string;
      readonly accountType: string;
      readonly normalBalance: string;
      readonly dimensions: readonly {
        readonly dimensionId: string;
        readonly valueCode: string | null;
        readonly valueLabel?: string;
      }[];
      readonly openingDebitMinorUnits: string;
      readonly openingCreditMinorUnits: string;
      readonly periodDebitMinorUnits: string;
      readonly periodCreditMinorUnits: string;
      readonly endingDebitMinorUnits: string;
      readonly endingCreditMinorUnits: string;
      readonly netBalanceMinorUnits: string;
    }[];
  };
  readonly postings: readonly {
    readonly journalId: string;
    readonly journalLineId: string;
    readonly journalType: string;
    readonly effectiveJournalType: string;
    readonly reversalOfJournalId?: string;
    readonly accountingDate: AccountingDate;
    readonly accountId: string;
    readonly lineNumber: number;
    readonly side: "debit" | "credit";
    readonly amountMinorUnits: string;
    /** Debit-positive, credit-negative signed amount in minor units. */
    readonly signedMinorUnits: string;
    readonly currencyCode: AccountingCurrencyCode;
    readonly dimensions: readonly {
      readonly dimensionId: string;
      readonly valueCode: string;
    }[];
    readonly postingBatchId: string;
    readonly sourceJournalRequestFingerprint: string;
    readonly postedAt: string;
    readonly postedBy: { readonly id: string; readonly kind: string };
  }[];
}

/** Raised when a snapshot cannot safely be exposed to downstream consumers. */
export class AccountingActualsConsumerExportError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AccountingActualsConsumerExportError";
  }
}

/**
 * Converts a complete readAccountingActuals snapshot into a JSON-safe,
 * versioned consumer envelope. No budget concepts, category mappings,
 * budget values, forecasts or budget calculations are included.
 */
export function createAccountingActualsConsumerEnvelope(
  snapshot: AccountingActualsSnapshot,
): AccountingActualsConsumerEnvelope {
  const trialBalance = snapshot.trialBalance;
  if (snapshot.complete !== true || snapshot.reconciliationStatus !== "reconciled" ||
      trialBalance.balanced !== true ||
      trialBalance.queryScope.accountFilterApplied ||
      trialBalance.queryScope.dimensionFilterCount !== 0 ||
      trialBalance.queryScope.groupByDimensionIds.length !== 0 ||
      trialBalance.queryScope.includeZeroBalances !== true) {
    throw new AccountingActualsConsumerExportError(
      "Only a complete, reconciled and unfiltered Accounting Actuals snapshot can be exported.",
    );
  }
  if (trialBalance.bookId !== snapshot.bookId ||
      trialBalance.accountingPeriodId !== snapshot.accountingPeriodId ||
      trialBalance.periodStartDateInclusive !== snapshot.periodStartDateInclusive ||
      trialBalance.periodEndDateExclusive !== snapshot.periodEndDateExclusive ||
      trialBalance.asOfDate !== snapshot.asOfDate ||
      trialBalance.stage !== snapshot.stage ||
      !Number.isSafeInteger(snapshot.sourceHistoryRevision) || snapshot.sourceHistoryRevision < 0 ||
      !Number.isSafeInteger(snapshot.projectionRevision) || snapshot.projectionRevision < 0 ||
      !Number.isSafeInteger(snapshot.chartOfAccounts.version) || snapshot.chartOfAccounts.version < 1 ||
      typeof snapshot.chartOfAccounts.id !== "string" || snapshot.chartOfAccounts.id.length === 0 ||
      typeof snapshot.sourceHistoryFingerprint !== "string" || snapshot.sourceHistoryFingerprint.length === 0) {
    throw new AccountingActualsConsumerExportError(
      "Accounting Actuals scope, revisions or source fingerprint are inconsistent.",
    );
  }
  const postings = snapshot.postings.map((posting) => {
    if (posting.entityId !== snapshot.entityId || posting.bookId !== snapshot.bookId ||
        posting.accountingBasisId !== snapshot.accountingBasisId ||
        posting.accountingPeriodId !== snapshot.accountingPeriodId ||
        posting.currencyCode !== trialBalance.currencyCode ||
        posting.accountingDate > snapshot.asOfDate) {
      throw new AccountingActualsConsumerExportError(
        "Accounting Actuals contains a posting outside its selected entity, book, basis, period, currency or as-of scope.",
      );
    }
    const magnitude = posting.amount.toMinorBigInt();
    return Object.freeze({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      journalType: posting.journalType,
      effectiveJournalType: posting.effectiveJournalType,
      ...(posting.reversalOfJournalId === undefined ? {} : { reversalOfJournalId: posting.reversalOfJournalId }),
      accountingDate: posting.accountingDate,
      accountId: posting.accountId,
      lineNumber: posting.lineNumber,
      side: posting.side,
      amountMinorUnits: magnitude.toString(),
      signedMinorUnits: (posting.side === "debit" ? magnitude : -magnitude).toString(),
      currencyCode: posting.currencyCode,
      dimensions: Object.freeze(posting.dimensions.map((dimension) => Object.freeze({
        dimensionId: dimension.dimensionId,
        valueCode: dimension.valueCode,
      }))),
      postingBatchId: posting.sourceJournalBatchId,
      sourceJournalRequestFingerprint: posting.sourceJournalRequestFingerprint,
      postedAt: posting.postedAt,
      postedBy: Object.freeze({ id: posting.postedBy.id, kind: posting.postedBy.kind }),
    });
  });
  return Object.freeze({
    contractId: "majikah.accounting-actuals",
    contractVersion: 1,
    producer: Object.freeze({ packageName: "@thezelijah/accounting-engine" }),
    scope: Object.freeze({
      entityId: snapshot.entityId,
      bookId: snapshot.bookId,
      accountingBasisId: snapshot.accountingBasisId,
      accountingPeriodId: snapshot.accountingPeriodId,
      periodStartDateInclusive: snapshot.periodStartDateInclusive,
      periodEndDateExclusive: snapshot.periodEndDateExclusive,
      asOfDate: snapshot.asOfDate,
      stage: snapshot.stage,
      currencyCode: trialBalance.currencyCode,
      chartOfAccountsId: snapshot.chartOfAccounts.id,
      chartOfAccountsVersion: snapshot.chartOfAccounts.version,
    }),
    sourceHistory: Object.freeze({
      revision: snapshot.sourceHistoryRevision,
      projectionRevision: snapshot.projectionRevision,
      fingerprint: snapshot.sourceHistoryFingerprint,
      complete: true,
      reconciliationStatus: "reconciled",
    }),
    trialBalance: Object.freeze({
      balanced: true,
      includedPostingCount: trialBalance.includedPostingCount,
      totalDebitMinorUnits: trialBalance.totalDebitBalance.toMinorString(),
      totalCreditMinorUnits: trialBalance.totalCreditBalance.toMinorString(),
      rows: Object.freeze(trialBalance.rows.map((row) => Object.freeze({
        accountId: row.accountId,
        accountCode: row.accountCode,
        accountName: row.accountName,
        accountType: row.accountType,
        normalBalance: row.normalBalance,
        dimensions: Object.freeze(row.dimensions.map((dimension) => Object.freeze({
          dimensionId: dimension.dimensionId,
          valueCode: dimension.valueCode,
          ...(dimension.valueLabel === undefined ? {} : { valueLabel: dimension.valueLabel }),
        }))),
        openingDebitMinorUnits: row.openingDebitBalance.toMinorString(),
        openingCreditMinorUnits: row.openingCreditBalance.toMinorString(),
        periodDebitMinorUnits: row.periodDebitMovements.toMinorString(),
        periodCreditMinorUnits: row.periodCreditMovements.toMinorString(),
        endingDebitMinorUnits: row.debitBalance.toMinorString(),
        endingCreditMinorUnits: row.creditBalance.toMinorString(),
        netBalanceMinorUnits: row.netBalanceMinorUnits,
      }))),
    }),
    postings: Object.freeze(postings),
  });
}

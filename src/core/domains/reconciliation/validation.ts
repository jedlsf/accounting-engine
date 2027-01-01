import { MajikMoney } from "@thezelijah/majik-money";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { ReconciliationRunInput } from "./types.js";

/** Resource bounds applied to untrusted reconciliation input. */
export const RECONCILIATION_LIMITS = Object.freeze({
  /** Maximum source-side records in one run. */
  maxSourceItems: 50_000,
  /** Maximum General Ledger postings in one supplied Accounting Actuals snapshot. */
  maxLedgerPostings: 250_000,
  /** Maximum explicit source-to-ledger matching references. */
  maxMatchingReferences: 50_000,
  /** Maximum matching-reference length. */
  maxMatchingReferenceLength: 256,
});

/**
 * Validates reconciliation input without throwing.
 * The ledger history must be a verified, complete Accounting Actuals snapshot.
 */
export function validateReconciliationRunInput(input: ReconciliationRunInput): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === undefined || input === null || typeof input !== "object") {
    return Object.freeze([issue("required", "input", "Reconciliation input must be an object.")]);
  }
  if (!isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Reconciliation run ID is malformed.");
  if (!Number.isSafeInteger(input.version) || input.version < 1) add(issues, "out-of-range", "version", "Reconciliation run version must be a positive safe integer.");
  const scope = input.scope;
  if (scope === undefined || scope === null || typeof scope !== "object") {
    add(issues, "required", "scope", "Reconciliation scope is required.");
  } else {
    if (!isAccountingIdentifier(scope.entityId)) add(issues, "invalid-format", "scope.entityId", "Entity identifier is malformed.");
    if (!isAccountingIdentifier(scope.bookId)) add(issues, "invalid-format", "scope.bookId", "Ledger book identifier is malformed.");
    if (!isAccountingIdentifier(scope.accountingBasisId)) add(issues, "invalid-format", "scope.accountingBasisId", "Accounting basis identifier is malformed.");
    if (!isAccountingIdentifier(scope.accountingPeriodId)) add(issues, "invalid-format", "scope.accountingPeriodId", "Accounting period identifier is malformed.");
    if (!isValidAccountingDate(scope.periodStartDateInclusive)) add(issues, "invalid-format", "scope.periodStartDateInclusive", "Period start date is invalid.");
    if (!isValidAccountingDate(scope.periodEndDateExclusive)) add(issues, "invalid-format", "scope.periodEndDateExclusive", "Exclusive period end date is invalid.");
    if (!isValidAccountingDate(scope.asOfDate)) add(issues, "invalid-format", "scope.asOfDate", "As-of date is invalid.");
    if (isValidAccountingDate(scope.periodStartDateInclusive) &&
        isValidAccountingDate(scope.periodEndDateExclusive) &&
        scope.periodStartDateInclusive >= scope.periodEndDateExclusive) {
      add(issues, "inconsistent", "scope", "Period start must precede the exclusive period end.");
    }
    if (isValidAccountingDate(scope.asOfDate) &&
        isValidAccountingDate(scope.periodStartDateInclusive) &&
        isValidAccountingDate(scope.periodEndDateExclusive) &&
        (scope.asOfDate < scope.periodStartDateInclusive || scope.asOfDate >= scope.periodEndDateExclusive)) {
      add(issues, "out-of-range", "scope.asOfDate", "As-of date must fall inside the selected accounting period.");
    }
    if (!isNonEmptyString(scope.currencyCode, 3) || scope.currencyCode.length !== 3) {
      add(issues, "invalid-format", "scope.currencyCode", "Functional currency must be a three-character currency code.");
    }
  }
  if (input.mode !== "ending-balance" && input.mode !== "period-movement") {
    add(issues, "unsupported-value", "mode", "Reconciliation mode must be ending-balance or period-movement.");
  }

  const sourceSnapshot = input.sourceSnapshot;
  if (sourceSnapshot === undefined || sourceSnapshot === null || typeof sourceSnapshot !== "object") {
    add(issues, "required", "sourceSnapshot", "Source snapshot metadata is required.");
  } else {
    if (!isNonEmptyString(sourceSnapshot.id, 256)) add(issues, "required", "sourceSnapshot.id", "Source snapshot ID is required.");
    if (!SOURCE_DOMAINS.includes(sourceSnapshot.domain)) add(issues, "unsupported-value", "sourceSnapshot.domain", "Source domain is unsupported.");
    if (sourceSnapshot.adapter !== undefined && (
      sourceSnapshot.adapter === null ||
      typeof sourceSnapshot.adapter !== "object" ||
      !isNonEmptyString(sourceSnapshot.adapter.id, 128) ||
      !isNonEmptyString(sourceSnapshot.adapter.version, 128)
    )) {
      add(issues, "invalid-value", "sourceSnapshot.adapter", "External adapter ID and version must be present and bounded when supplied.");
    }
    validateSourceReference(sourceSnapshot.source, "sourceSnapshot.source", issues);
    if (!isNonEmptyString(sourceSnapshot.sourceRevision, 128)) add(issues, "required", "sourceSnapshot.sourceRevision", "Source revision is required.");
    if (!isNonEmptyString(sourceSnapshot.sourceFingerprint, 256)) add(issues, "required", "sourceSnapshot.sourceFingerprint", "Source fingerprint is required.");
    if (!isValidAccountingInstant(sourceSnapshot.capturedAt)) add(issues, "invalid-format", "sourceSnapshot.capturedAt", "Source capture timestamp is invalid.");
    if (typeof sourceSnapshot.complete !== "boolean") add(issues, "invalid-value", "sourceSnapshot.complete", "Source completeness flag must be boolean.");
  }

  if (!Array.isArray(input.sourceItems)) {
    add(issues, "required", "sourceItems", "Source items must be an array.");
  } else {
    if (input.sourceItems.length > RECONCILIATION_LIMITS.maxSourceItems) {
      add(issues, "resource-limit", "sourceItems", "Source item count exceeds the configured maximum.");
    }
    const ids = new Set<string>();
    for (const [index, item] of input.sourceItems.slice(0, RECONCILIATION_LIMITS.maxSourceItems).entries()) {
      const path = `sourceItems[${index}]`;
      if (item === undefined || item === null || typeof item !== "object") {
        add(issues, "required", path, "Source item must be an object.");
        continue;
      }
      if (!isNonEmptyString(item.id, 256)) add(issues, "required", path + ".id", "Source item ID is required.");
      if (ids.has(item.id)) add(issues, "duplicate", path + ".id", "Source item IDs must be unique within the snapshot.");
      ids.add(item.id);
      if (!isAccountingIdentifier(item.accountId)) add(issues, "invalid-format", path + ".accountId", "Source control-account ID is malformed.");
      if (!isValidAccountingDate(item.accountingDate)) {
        add(issues, "invalid-format", path + ".accountingDate", "Source accounting date is invalid.");
      } else if (scope !== undefined && scope !== null && item.accountingDate > scope.asOfDate) {
        add(issues, "out-of-range", path + ".accountingDate", "Source item accounting date is after the selected as-of date.");
      } else if (scope !== undefined && scope !== null && input.mode === "period-movement" &&
          (item.accountingDate < scope.periodStartDateInclusive || item.accountingDate >= scope.periodEndDateExclusive)) {
        add(issues, "out-of-range", path + ".accountingDate", "Period-movement source items must fall inside the selected period.");
      }
      if (!isNonEmptyString(item.currencyCode, 3) || item.currencyCode.length !== 3) {
        add(issues, "invalid-format", path + ".currencyCode", "Source currency must be a three-character code.");
      } else if (scope !== undefined && scope !== null && item.currencyCode !== scope.currencyCode) {
        add(issues, "inconsistent", path + ".currencyCode", "Source currency must match the selected book's functional currency; conversion is not performed.");
      }
      if (!isCanonicalSignedInteger(item.signedMinorUnits)) add(issues, "invalid-format", path + ".signedMinorUnits", "Source amount must be a canonical signed minor-unit integer.");
      validateSourceReference(item.source, path + ".source", issues);
      if (!isNonEmptyString(item.sourceFingerprint, 256)) add(issues, "required", path + ".sourceFingerprint", "Source item fingerprint is required.");
      if (item.matchingReference !== undefined &&
          !isNonEmptyString(item.matchingReference, RECONCILIATION_LIMITS.maxMatchingReferenceLength)) {
        add(issues, "invalid-format", path + ".matchingReference", "Explicit matching reference is empty or exceeds the configured limit.");
      }
    }
  }

  const history = input.ledgerHistory;
  const postingKeys = new Set<string>();
  if (history === undefined || history === null || typeof history !== "object") {
    add(issues, "required", "ledgerHistory", "A verified Accounting Actuals snapshot is required.");
  } else {
    if (!Number.isSafeInteger(history.sourceHistoryRevision) || history.sourceHistoryRevision < 0) {
      add(issues, "out-of-range", "ledgerHistory.sourceHistoryRevision", "Journal history revision must be a non-negative safe integer.");
    }
    if (!Number.isSafeInteger(history.projectionRevision) || history.projectionRevision < 0) {
      add(issues, "out-of-range", "ledgerHistory.projectionRevision", "General Ledger projection revision must be a non-negative safe integer.");
    }
    // Accounting Actuals retains canonical serialized source history here; it is not a short digest.
    if (typeof history.sourceHistoryFingerprint !== "string" || history.sourceHistoryFingerprint.trim().length === 0) {
      add(issues, "required", "ledgerHistory.sourceHistoryFingerprint", "Accounting Actuals source-history payload is required.");
    }
    if (!["unadjusted", "adjusted", "post-closing"].includes(history.stage)) {
      add(issues, "unsupported-value", "ledgerHistory.stage", "Accounting Actuals Trial Balance stage is unsupported.");
    }
    if (history.chartOfAccounts === undefined || history.chartOfAccounts === null ||
        !isAccountingIdentifier(history.chartOfAccounts.id) ||
        !Number.isSafeInteger(history.chartOfAccounts.version) || history.chartOfAccounts.version < 1) {
      add(issues, "invalid-value", "ledgerHistory.chartOfAccounts", "Exact chart-of-accounts identifier and version are required.");
    }
    if (history.complete !== true || history.reconciliationStatus !== "reconciled") {
      add(issues, "inconsistent", "ledgerHistory", "Reconciliation requires a complete Accounting Actuals snapshot whose journal history and General Ledger projection were verified as reconciled.");
    }
    if (scope !== undefined && scope !== null && (
      history.entityId !== scope.entityId ||
      history.bookId !== scope.bookId ||
      history.accountingBasisId !== scope.accountingBasisId ||
      history.accountingPeriodId !== scope.accountingPeriodId ||
      history.periodStartDateInclusive !== scope.periodStartDateInclusive ||
      history.periodEndDateExclusive !== scope.periodEndDateExclusive ||
      history.asOfDate !== scope.asOfDate ||
      history.trialBalance === undefined || history.trialBalance === null ||
      history.trialBalance.currencyCode !== scope.currencyCode
    )) {
      add(issues, "inconsistent", "ledgerHistory", "Accounting Actuals snapshot must match the exact entity, book, basis, period, as-of date, and functional-currency reconciliation scope.");
    }
    if (history.trialBalance === undefined || history.trialBalance === null ||
        typeof history.trialBalance !== "object") {
      add(issues, "required", "ledgerHistory.trialBalance", "Accounting Actuals must contain its Trial Balance snapshot.");
    } else {
      const balance = history.trialBalance;
      if (balance.bookId !== history.bookId ||
          balance.accountingPeriodId !== history.accountingPeriodId ||
          balance.periodStartDateInclusive !== history.periodStartDateInclusive ||
          balance.periodEndDateExclusive !== history.periodEndDateExclusive ||
          balance.asOfDate !== history.asOfDate ||
          balance.stage !== history.stage) {
        add(issues, "inconsistent", "ledgerHistory.trialBalance", "Trial Balance scope and stage must match the Accounting Actuals snapshot.");
      }
      if (!Array.isArray(balance.rows)) {
        add(issues, "required", "ledgerHistory.trialBalance.rows", "Trial Balance account rows must be an array.");
      } else if (balance.rows.length > RECONCILIATION_LIMITS.maxSourceItems) {
        add(issues, "resource-limit", "ledgerHistory.trialBalance.rows", "Trial Balance row count exceeds the configured maximum.");
      }
      const queryScope = balance.queryScope;
      if (queryScope === undefined || queryScope === null || typeof queryScope !== "object") {
        add(issues, "required", "ledgerHistory.trialBalance.queryScope", "Trial Balance query scope is required.");
      } else if (queryScope.accountFilterApplied ||
          queryScope.dimensionFilterCount > 0 ||
          !Array.isArray(queryScope.groupByDimensionIds) ||
          queryScope.groupByDimensionIds.length > 0 ||
          queryScope.includeZeroBalances !== true) {
        add(issues, "inconsistent", "ledgerHistory.trialBalance.queryScope", "Accounting Actuals must contain a complete, unfiltered, ungrouped Trial Balance including zero-balance accounts.");
      }
    }
    if (!Array.isArray(history.postings)) {
      add(issues, "required", "ledgerHistory.postings", "Accounting Actuals ledger postings must be an array.");
    } else {
      if (history.postings.length > RECONCILIATION_LIMITS.maxLedgerPostings) {
        add(issues, "resource-limit", "ledgerHistory.postings", "Ledger posting count exceeds the configured maximum.");
      }
      for (const [index, posting] of history.postings.slice(0, RECONCILIATION_LIMITS.maxLedgerPostings).entries()) {
        const path = `ledgerHistory.postings[${index}]`;
        if (posting === undefined || posting === null || typeof posting !== "object") {
          add(issues, "required", path, "Ledger posting must be an object.");
          continue;
        }
        if (!isAccountingIdentifier(posting.bookId) || (scope !== undefined && scope !== null && posting.bookId !== scope.bookId)) {
          add(issues, "inconsistent", path + ".bookId", "Every ledger posting must belong to the selected book.");
        }
        if (scope !== undefined && scope !== null && posting.entityId !== scope.entityId) add(issues, "inconsistent", path + ".entityId", "Ledger posting entity differs from the selected scope.");
        if (scope !== undefined && scope !== null && posting.accountingBasisId !== scope.accountingBasisId) add(issues, "inconsistent", path + ".accountingBasisId", "Ledger posting basis differs from the selected scope.");
        if (!isValidAccountingDate(posting.accountingDate)) add(issues, "invalid-format", path + ".accountingDate", "Ledger posting accounting date is invalid.");
        if (scope !== undefined && scope !== null && posting.accountingDate >= scope.periodStartDateInclusive &&
            posting.accountingDate < scope.periodEndDateExclusive &&
            posting.accountingPeriodId !== scope.accountingPeriodId) {
          add(issues, "inconsistent", path + ".accountingPeriodId", "A ledger posting dated inside the selected period must belong to that period.");
        }
        if (scope !== undefined && scope !== null && posting.currencyCode !== scope.currencyCode) add(issues, "inconsistent", path + ".currencyCode", "Ledger posting currency must match the selected functional currency.");
        if (!isAccountingIdentifier(posting.accountId)) add(issues, "invalid-format", path + ".accountId", "Ledger account identifier is malformed.");
        if (posting.side !== "debit" && posting.side !== "credit") add(issues, "unsupported-value", path + ".side", "Ledger posting side must be debit or credit.");
        if (!(posting.amount instanceof MajikMoney)) {
          add(issues, "invalid-value", path + ".amount", "Ledger posting amount must be a MajikMoney instance.");
        } else {
          if (posting.amount.toMinorBigInt() <= 0n) add(issues, "out-of-range", path + ".amount", "Ledger posting amount must be positive.");
          if (posting.amount.currency.code !== posting.currencyCode) add(issues, "inconsistent", path + ".amount", "Ledger amount currency differs from its posting currency code.");
        }
        const key = `${posting.journalId}\u0000${posting.journalLineId}`;
        if (!isNonEmptyString(posting.journalId, 256) || !isNonEmptyString(posting.journalLineId, 256)) {
          add(issues, "required", path, "Ledger posting journal and line identities are required.");
        }
        if (postingKeys.has(key)) add(issues, "duplicate", path, "Ledger history contains a duplicate journal-line identity.");
        postingKeys.add(key);
      }
    }
  }

  const matchingReferences = input.ledgerMatchingReferences ?? [];
  if (!Array.isArray(matchingReferences)) {
    add(issues, "required", "ledgerMatchingReferences", "Ledger matching references must be an array.");
  } else {
    if (matchingReferences.length > RECONCILIATION_LIMITS.maxMatchingReferences) add(issues, "resource-limit", "ledgerMatchingReferences", "Matching-reference count exceeds the configured maximum.");
    const seenLines = new Set<string>();
    matchingReferences.slice(0, RECONCILIATION_LIMITS.maxMatchingReferences).forEach((reference, index) => {
      const path = `ledgerMatchingReferences[${index}]`;
      if (reference === undefined || reference === null || typeof reference !== "object") {
        add(issues, "required", path, "Matching-reference entry must be an object.");
        return;
      }
      const key = `${reference.journalId}\u0000${reference.journalLineId}`;
      if (seenLines.has(key)) add(issues, "duplicate", path, "A journal line may have only one explicit matching reference.");
      seenLines.add(key);
      if (!postingKeys.has(key)) add(issues, "missing-reference", path, "Matching reference points to a journal line outside the supplied ledger history.");
      if (!isNonEmptyString(reference.matchingReference, RECONCILIATION_LIMITS.maxMatchingReferenceLength)) {
        add(issues, "required", path + ".matchingReference", "Matching reference is required and bounded.");
      }
    });
  }

  if (input.audit === undefined || input.audit === null || typeof input.audit !== "object") {
    add(issues, "required", "audit", "Reconciliation creation provenance is required.");
  } else {
    if (!isValidAccountingInstant(input.audit.createdAt)) add(issues, "invalid-format", "audit.createdAt", "Creation timestamp must be a valid RFC 3339 instant.");
    validateActor(input.audit.createdBy, "audit.createdBy", issues);
    validateSourceReference(input.audit.source, "audit.source", issues);
  }
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

function validateSourceReference(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Source reference is required.");
    return;
  }
  const source = value as { system?: unknown; type?: unknown; identifier?: unknown; version?: unknown };
  if (typeof source.system !== "string" || !isNonEmptyString(source.system, 128)) add(issues, "required", path + ".system", "Source system is required and bounded.");
  if (typeof source.type !== "string" || !isNonEmptyString(source.type, 128)) add(issues, "required", path + ".type", "Source type is required and bounded.");
  if (typeof source.identifier !== "string" || !isNonEmptyString(source.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (source.version !== undefined && (typeof source.version !== "string" || !isNonEmptyString(source.version, 128))) add(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded.");
}
function validateActor(value: unknown, path: string, issues: AccountingValidationIssue[]): void {
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path, "Actor reference is required.");
    return;
  }
  const actor = value as { id?: unknown; kind?: unknown };
  if (typeof actor.id !== "string" || !isNonEmptyString(actor.id, 128)) add(issues, "required", path + ".id", "Actor ID is required and bounded.");
  if (!["user", "system", "service", "integration"].includes(String(actor.kind))) add(issues, "unsupported-value", path + ".kind", "Actor kind is unsupported.");
}
function isCanonicalSignedInteger(value: string): boolean {
  return /^(?:0|-?[1-9]\d*)$/.test(value);
}
function issue(code: AccountingValidationIssue["code"], path: string, message: string): AccountingValidationIssue {
  return { code, path, message };
}
function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}
const SOURCE_DOMAINS = [
  "bank-statement", "accounts-receivable", "accounts-payable", "subledger-control", "fixed-assets",
  "inventory", "trial-balance", "financial-reporting", "external-subledger",
] as const;

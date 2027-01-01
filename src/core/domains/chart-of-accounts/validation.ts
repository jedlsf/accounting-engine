import {
  addValidationIssue,
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  validateAuditMetadata,
} from "../common/validation.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import type { AccountingValidationIssue } from "../common/types.js";
import {
  ACCOUNT_TYPES,
  CHART_OF_ACCOUNTS_LIMITS,
  type AccountDefinition,
  type AccountMappingReference,
  type ChartOfAccountsDefinition,
} from "./types.js";
import type { LedgerBookDefinition } from "../accounting-foundations/types.js";

/** Validates an account definition's scalar fields and explicit posting semantics. */
export function validateAccountDefinition(
  account: AccountDefinition,
  path = "account",
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(account.id)) addValidationIssue(issues, "invalid-format", `${path}.id`, "Account identifier is malformed.");
  if (!isNonEmptyString(account.code, CHART_OF_ACCOUNTS_LIMITS.maxAccountCodeLength)) {
    addValidationIssue(issues, "required", `${path}.code`, "Account code is required and must not exceed 64 characters.");
  }
  if (!isNonEmptyString(account.name, CHART_OF_ACCOUNTS_LIMITS.maxAccountNameLength)) {
    addValidationIssue(issues, "required", `${path}.name`, "Account name is required and must not exceed 256 characters.");
  }
  if (!(ACCOUNT_TYPES as readonly string[]).includes(account.accountType)) {
    addValidationIssue(issues, "unsupported-value", `${path}.accountType`, "Account type is not supported.");
  }
  if (account.normalBalance !== "debit" && account.normalBalance !== "credit") {
    addValidationIssue(issues, "unsupported-value", `${path}.normalBalance`, "Normal balance must be debit or credit.");
  }
  if (account.postingBehavior !== "header" && account.postingBehavior !== "postable") {
    addValidationIssue(issues, "unsupported-value", `${path}.postingBehavior`, "Posting behavior must be header or postable.");
  }
  if (account.parentAccountId !== undefined && !isAccountingIdentifier(account.parentAccountId)) {
    addValidationIssue(issues, "invalid-format", `${path}.parentAccountId`, "Parent account identifier is malformed.");
  }
  if (account.description !== undefined &&
      !isNonEmptyString(account.description, CHART_OF_ACCOUNTS_LIMITS.maxDescriptionLength)) {
    addValidationIssue(issues, "invalid-value", `${path}.description`, "Description must be non-empty and at most 2,000 characters.");
  }
  return Object.freeze(issues);
}

/** Validates one explicit mapping reference; target existence is checked by the chart validator. */
export function validateAccountMappingReference(
  mapping: AccountMappingReference,
  path = "mapping",
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(mapping.id)) addValidationIssue(issues, "invalid-format", `${path}.id`, "Mapping identifier is malformed.");
  if (!["source-system", "framework", "regulatory", "legacy"].includes(mapping.mappingType)) {
    addValidationIssue(issues, "unsupported-value", `${path}.mappingType`, "Mapping type is not supported.");
  }
  if (!isNonEmptyString(mapping.sourceSystem, 128)) addValidationIssue(issues, "required", `${path}.sourceSystem`, "Source namespace is required and must not exceed 128 characters.");
  if (!isNonEmptyString(mapping.sourceCode, 256)) addValidationIssue(issues, "required", `${path}.sourceCode`, "Source account code is required and must not exceed 256 characters.");
  if (!isAccountingIdentifier(mapping.targetAccountId)) addValidationIssue(issues, "invalid-format", `${path}.targetAccountId`, "Target account identifier is malformed.");
  if (mapping.targetUse !== "posting" && mapping.targetUse !== "reporting") {
    addValidationIssue(issues, "unsupported-value", `${path}.targetUse`, "Mapping target use must be posting or reporting.");
  }
  if (mapping.description !== undefined && !isNonEmptyString(mapping.description, CHART_OF_ACCOUNTS_LIMITS.maxDescriptionLength)) {
    addValidationIssue(issues, "invalid-value", `${path}.description`, "Description must be non-empty and at most 2,000 characters.");
  }
  return Object.freeze(issues);
}

/**
 * Validates a complete chart, its hierarchy, and all mapping targets.
 * When a ledger book is supplied, book identity and chart effective dates are cross-checked.
 */
export function validateChartOfAccountsDefinition(
  chart: ChartOfAccountsDefinition,
  ledgerBook?: LedgerBookDefinition,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(chart.id)) addValidationIssue(issues, "invalid-format", "id", "Chart identifier is malformed.");
  if (!isAccountingIdentifier(chart.bookId)) addValidationIssue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isNonEmptyString(chart.code, 64)) addValidationIssue(issues, "required", "code", "Chart code is required and must not exceed 64 characters.");
  if (!isNonEmptyString(chart.name, 256)) addValidationIssue(issues, "required", "name", "Chart name is required and must not exceed 256 characters.");
  if (!isPositiveSafeInteger(chart.version)) addValidationIssue(issues, "out-of-range", "version", "Chart version must be a positive safe integer.");
  validateEffectiveDates(chart.effectiveFrom, chart.effectiveToExclusive, issues);
  if (chart.accounts.length === 0) {
    addValidationIssue(issues, "required", "accounts", "A chart must contain at least one account.");
  }
  if (chart.accounts.length > CHART_OF_ACCOUNTS_LIMITS.maxAccounts) {
    addValidationIssue(issues, "resource-limit", "accounts", `A chart may contain at most ${CHART_OF_ACCOUNTS_LIMITS.maxAccounts} accounts.`);
  }
  if (chart.mappings.length > CHART_OF_ACCOUNTS_LIMITS.maxMappings) {
    addValidationIssue(issues, "resource-limit", "mappings", `A chart may contain at most ${CHART_OF_ACCOUNTS_LIMITS.maxMappings} mappings.`);
  }

  if (chart.accounts.length > CHART_OF_ACCOUNTS_LIMITS.maxAccounts || chart.mappings.length > CHART_OF_ACCOUNTS_LIMITS.maxMappings) {
    issues.push(...validateAuditMetadata(chart.audit));
    return Object.freeze(issues);
  }

  const accountById = new Map<string, AccountDefinition>();
  const accountIds = new Set<string>();
  const accountCodes = new Set<string>();
  chart.accounts.forEach((account, index) => {
    const path = `accounts[${index}]`;
    issues.push(...validateAccountDefinition(account, path));
    if (accountIds.has(account.id)) {
      addValidationIssue(issues, "duplicate", `${path}.id`, "Account identifiers must be unique within a chart version.");
    }
    accountIds.add(account.id);
    accountById.set(account.id, account);
    const normalizedCode = account.code.trim().toUpperCase();
    if (accountCodes.has(normalizedCode)) {
      addValidationIssue(issues, "duplicate", `${path}.code`, "Account codes must be unique case-insensitively within a chart version.");
    }
    accountCodes.add(normalizedCode);
  });

  chart.accounts.forEach((account, index) => {
    if (account.parentAccountId === undefined) return;
    const parent = accountById.get(account.parentAccountId);
    if (parent === undefined) {
      addValidationIssue(issues, "missing-reference", `accounts[${index}].parentAccountId`, "Parent account does not exist in this chart version.");
    } else if (parent.id === account.id) {
      addValidationIssue(issues, "circular-reference", `accounts[${index}].parentAccountId`, "An account cannot be its own parent.");
    } else if (parent.postingBehavior !== "header") {
      addValidationIssue(issues, "inconsistent", `accounts[${index}].parentAccountId`, "A parent account with children must have header posting behavior.");
    }
    validateHierarchyDepth(account, accountById, issues, index);
  });

  const mappingIds = new Set<string>();
  const mappingKeys = new Set<string>();
  chart.mappings.forEach((mapping, index) => {
    const path = `mappings[${index}]`;
    issues.push(...validateAccountMappingReference(mapping, path));
    if (mappingIds.has(mapping.id)) {
      addValidationIssue(issues, "duplicate", `${path}.id`, "Mapping identifiers must be unique within a chart version.");
    }
    mappingIds.add(mapping.id);
    const key = [
      mapping.mappingType,
      mapping.sourceSystem.trim().toUpperCase(),
      mapping.sourceCode.trim().toUpperCase(),
      mapping.targetUse,
    ].join("|");
    if (mappingKeys.has(key)) {
      addValidationIssue(issues, "duplicate", `${path}.sourceCode`, "The same source namespace/code/use may only be mapped once within a chart version.");
    }
    mappingKeys.add(key);
    const target = accountById.get(mapping.targetAccountId);
    if (target === undefined) {
      addValidationIssue(issues, "missing-reference", `${path}.targetAccountId`, "Mapping target account does not exist in this chart version.");
    } else if (mapping.targetUse === "posting" && target.postingBehavior !== "postable") {
      addValidationIssue(issues, "inconsistent", `${path}.targetAccountId`, "Posting mappings must target a postable account, not a header account.");
    }
  });

  issues.push(...validateAuditMetadata(chart.audit));
  if (ledgerBook !== undefined) {
    if (chart.bookId !== ledgerBook.id) {
      addValidationIssue(issues, "inconsistent", "bookId", "Chart belongs to a different ledger book.");
    }
    if (isValidAccountingDate(chart.effectiveFrom) &&
        isValidAccountingDate(ledgerBook.effectiveFrom) &&
        chart.effectiveFrom < ledgerBook.effectiveFrom) {
      addValidationIssue(issues, "out-of-range", "effectiveFrom", "Chart cannot become effective before its ledger book.");
    }
    if (ledgerBook.effectiveToExclusive !== undefined &&
        isValidAccountingDate(ledgerBook.effectiveToExclusive)) {
      if (chart.effectiveFrom >= ledgerBook.effectiveToExclusive) {
        addValidationIssue(issues, "out-of-range", "effectiveFrom", "Chart must begin before the ledger book's exclusive end date.");
      }
      if (chart.effectiveToExclusive === undefined ||
          (isValidAccountingDate(chart.effectiveToExclusive) &&
           chart.effectiveToExclusive > ledgerBook.effectiveToExclusive)) {
        addValidationIssue(issues, "out-of-range", "effectiveToExclusive", "Chart cannot remain effective after its ledger book.");
      }
    }
  }
  return Object.freeze(issues);
}

function validateHierarchyDepth(
  account: AccountDefinition,
  accountById: ReadonlyMap<string, AccountDefinition>,
  issues: AccountingValidationIssue[],
  index: number,
): void {
  const visited = new Set<string>([account.id]);
  let parentId = account.parentAccountId;
  let depth = 1;
  while (parentId !== undefined) {
    if (visited.has(parentId)) {
      addValidationIssue(issues, "circular-reference", `accounts[${index}].parentAccountId`, "Account hierarchy contains a circular parent reference.");
      return;
    }
    visited.add(parentId);
    const parent = accountById.get(parentId);
    if (parent === undefined) return;
    depth += 1;
    if (depth > CHART_OF_ACCOUNTS_LIMITS.maxHierarchyDepth) {
      addValidationIssue(issues, "resource-limit", `accounts[${index}].parentAccountId`, `Account hierarchy depth cannot exceed ${CHART_OF_ACCOUNTS_LIMITS.maxHierarchyDepth} levels.`);
      return;
    }
    parentId = parent.parentAccountId;
  }
}

function validateEffectiveDates(
  start: string,
  end: string | undefined,
  issues: AccountingValidationIssue[],
): void {
  if (!isValidAccountingDate(start)) {
    addValidationIssue(issues, "invalid-format", "effectiveFrom", "Effective-from date must be a valid ISO calendar date.");
  }
  if (end !== undefined && !isValidAccountingDate(end)) {
    addValidationIssue(issues, "invalid-format", "effectiveToExclusive", "Effective-to date must be a valid ISO calendar date.");
  }
  if (end !== undefined && isValidAccountingDate(start) && isValidAccountingDate(end) && start >= end) {
    addValidationIssue(issues, "out-of-range", "effectiveToExclusive", "Exclusive end date must be later than the inclusive start date.");
  }
}

import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  validateAuditMetadata,
} from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type {
  FinancialStatementAccountExclusion,
  FinancialStatementAccountMapping,
  FinancialStatementAmountBasis,
  FinancialStatementLineDefinition,
  FinancialStatementMappingSet,
  FinancialStatementReconciliationRule,
  FinancialStatementType,
} from "./types.js";
import { FINANCIAL_REPORTING_LIMITS } from "./types.js";

const STATEMENT_TYPES: readonly FinancialStatementType[] = [
  "statement-of-financial-position",
  "income-statement",
  "cash-flow-statement",
  "statement-of-changes-in-equity",
];

/** Validates all mapping-set IDs, hierarchy, chart mappings, exclusions, and equations. */
export function validateFinancialStatementMappingSet(
  mappingSet: FinancialStatementMappingSet,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!isAccountingIdentifier(mappingSet.id)) add(issues, "invalid-format", "id", "Mapping-set identifier is malformed.");
  if (!isAccountingIdentifier(mappingSet.bookId)) add(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(mappingSet.accountingBasisId)) add(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!isNonEmptyString(mappingSet.name, 256)) add(issues, "required", "name", "Mapping-set name is required and bounded.");
  if (!isPositiveSafeInteger(mappingSet.version)) add(issues, "out-of-range", "version", "Mapping-set version must be positive.");
  if (mappingSet.lines.length < 4 || mappingSet.lines.length > FINANCIAL_REPORTING_LIMITS.maxLines) {
    add(issues, "resource-limit", "lines", "A mapping set must contain four statement families and at most 500 lines.");
  }
  if (mappingSet.accountMappings.length > FINANCIAL_REPORTING_LIMITS.maxAccountMappings) add(issues, "resource-limit", "accountMappings", "At most 10,000 account mappings are allowed.");
  if (mappingSet.excludedAccounts.length > FINANCIAL_REPORTING_LIMITS.maxAccountExclusions) add(issues, "resource-limit", "excludedAccounts", "At most 2,000 exclusions are allowed.");
  if (mappingSet.reconciliationRules.length > FINANCIAL_REPORTING_LIMITS.maxReconciliationRules) add(issues, "resource-limit", "reconciliationRules", "At most 50 reconciliation rules are allowed.");
  if (mappingSet.frameworkReference !== undefined) {
    const framework = mappingSet.frameworkReference;
    if (!isNonEmptyString(framework.code, 64)) add(issues, "required", "frameworkReference.code", "Framework code is required.");
    if (!isNonEmptyString(framework.edition, 128)) add(issues, "required", "frameworkReference.edition", "Framework edition is required.");
    if (!isNonEmptyString(framework.authority, 128)) add(issues, "required", "frameworkReference.authority", "Framework authority is required.");
    if (framework.sourceReferences.length > 50) add(issues, "resource-limit", "frameworkReference.sourceReferences", "At most 50 framework sources are allowed.");
    framework.sourceReferences.forEach((source, index) => {
      if (!isNonEmptyString(source.system, 128) || !isNonEmptyString(source.type, 128) || !isNonEmptyString(source.identifier, 256)) {
        add(issues, "invalid-format", "frameworkReference.sourceReferences[" + index + "]", "Framework source reference is incomplete.");
      }
    });
  }

  const lineById = new Map<string, FinancialStatementLineDefinition>();
  const lineCodes = new Set<string>();
  mappingSet.lines.forEach((line, index) => {
    const path = "lines[" + index + "]";
    if (!isAccountingIdentifier(line.id)) add(issues, "invalid-format", path + ".id", "Statement line identifier is malformed.");
    if (!STATEMENT_TYPES.includes(line.statementType)) add(issues, "unsupported-value", path + ".statementType", "Statement type is unsupported.");
    if (!isNonEmptyString(line.code, 128)) add(issues, "required", path + ".code", "Line code is required and bounded.");
    if (!isNonEmptyString(line.label, 256)) add(issues, "required", path + ".label", "Line label is required and bounded.");
    if (!["heading", "detail", "subtotal", "total"].includes(line.kind)) add(issues, "unsupported-value", path + ".kind", "Line kind is unsupported.");
    if (!Number.isSafeInteger(line.displayOrder) || line.displayOrder < 0) add(issues, "out-of-range", path + ".displayOrder", "Display order must be a non-negative safe integer.");
    if (line.parentLineId !== undefined && !isAccountingIdentifier(line.parentLineId)) add(issues, "invalid-format", path + ".parentLineId", "Parent line ID is malformed.");
    if (line.cashFlowRole !== undefined &&
        (line.statementType !== "cash-flow-statement" ||
         !["opening-cash", "operating", "investing", "financing", "closing-cash"].includes(line.cashFlowRole))) {
      add(issues, "inconsistent", path + ".cashFlowRole", "Cash-flow role is valid only on supported cash-flow statement lines.");
    }
    if (lineById.has(line.id)) add(issues, "duplicate", path + ".id", "Statement line IDs must be unique.");
    lineById.set(line.id, line);
    const codeKey = line.statementType + ":" + line.code.trim().toUpperCase();
    if (lineCodes.has(codeKey)) add(issues, "duplicate", path + ".code", "Line codes must be unique within a statement.");
    lineCodes.add(codeKey);
  });

  const children = new Map<string, FinancialStatementLineDefinition[]>();
  mappingSet.lines.forEach((line, index) => {
    if (line.parentLineId === undefined) return;
    const parent = lineById.get(line.parentLineId);
    if (parent === undefined) {
      add(issues, "missing-reference", "lines[" + index + "].parentLineId", "Parent statement line does not exist.");
      return;
    }
    if (parent.statementType !== line.statementType || parent.id === line.id || parent.kind === "detail") {
      add(issues, "inconsistent", "lines[" + index + "].parentLineId", "Parent line must belong to the same statement and be a non-detail line.");
    }
    const set = children.get(parent.id) ?? [];
    set.push(line);
    children.set(parent.id, set);
  });
  mappingSet.lines.forEach((line, index) => {
    const childLines = children.get(line.id) ?? [];
    if ((line.kind === "subtotal" || line.kind === "total") && childLines.length === 0) {
      add(issues, "required", "lines[" + index + "]", "Subtotal and total lines must have at least one child.");
    }
    if (line.kind === "detail" && childLines.length > 0) add(issues, "inconsistent", "lines[" + index + "]", "Detail lines cannot contain child lines.");
    if (line.cashFlowRole !== undefined && line.kind !== "detail") {
      add(issues, "inconsistent", "lines[" + index + "].cashFlowRole", "Cash-flow activity roles must be detail lines.");
    }
    validateDepth(line, lineById, issues, index);
  });

  const mappingKeys = new Set<string>();
  const accountStatementMeasureKeys = new Set<string>();
  mappingSet.accountMappings.forEach((mapping, index) => {
    const path = "accountMappings[" + index + "]";
    validateAccountMapping(mapping, path, lineById, issues);
    const key = [mapping.chartOfAccountsId, mapping.accountId, mapping.lineId, mapping.amountBasis].join("|");
    if (mappingKeys.has(key)) add(issues, "duplicate", path, "An account cannot be mapped to the same line and measure more than once.");
    mappingKeys.add(key);
    const target = lineById.get(mapping.lineId);
    if (target !== undefined) {
      const statementMeasureKey = [mapping.chartOfAccountsId, mapping.accountId, target.statementType, mapping.amountBasis].join("|");
      if (accountStatementMeasureKeys.has(statementMeasureKey)) {
        add(issues, "duplicate", path, "One chart account and measure cannot feed multiple lines in the same statement; use one explicit destination line.");
      }
      accountStatementMeasureKeys.add(statementMeasureKey);
    }
  });

  const exclusionKeys = new Set<string>();
  mappingSet.excludedAccounts.forEach((exclusion, index) => {
    const path = "excludedAccounts[" + index + "]";
    validateExclusion(exclusion, path, issues);
    const key = exclusion.chartOfAccountsId + "|" + exclusion.accountId;
    if (exclusionKeys.has(key)) add(issues, "duplicate", path, "An account exclusion may appear only once per chart version.");
    exclusionKeys.add(key);
    if (mappingSet.accountMappings.some((mapping) => mapping.chartOfAccountsId === exclusion.chartOfAccountsId && mapping.accountId === exclusion.accountId)) {
      add(issues, "inconsistent", path, "An account cannot be both mapped and explicitly excluded for one chart version.");
    }
  });

  const ruleIds = new Set<string>();
  mappingSet.reconciliationRules.forEach((rule, index) => {
    validateRule(rule, "reconciliationRules[" + index + "]", lineById, issues);
    if (ruleIds.has(rule.id)) add(issues, "duplicate", "reconciliationRules[" + index + "].id", "Reconciliation rule IDs must be unique.");
    ruleIds.add(rule.id);
  });

  const statementTypes = new Set(mappingSet.lines.map((line) => line.statementType));
  STATEMENT_TYPES.forEach((type) => {
    if (!statementTypes.has(type)) add(issues, "required", "lines", "Mapping set is missing statement family: " + type + ".");
  });
  const cashRoles = mappingSet.lines.filter((line) => line.statementType === "cash-flow-statement").map((line) => line.cashFlowRole);
  if (!cashRoles.includes("opening-cash") || !cashRoles.includes("closing-cash")) {
    add(issues, "required", "lines", "Cash-flow statement requires opening-cash and closing-cash lines.");
  }
  issues.push(...validateAuditMetadata(mappingSet.audit, "audit"));
  return Object.freeze(issues);
}

function validateAccountMapping(
  mapping: FinancialStatementAccountMapping,
  path: string,
  lineById: ReadonlyMap<string, FinancialStatementLineDefinition>,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(mapping.chartOfAccountsId) || !isAccountingIdentifier(mapping.accountId) || !isAccountingIdentifier(mapping.lineId)) {
    add(issues, "invalid-format", path, "Chart, account, or line identifier is malformed.");
  }
  if (mapping.positiveSide !== "debit" && mapping.positiveSide !== "credit") add(issues, "unsupported-value", path + ".positiveSide", "Positive side must be debit or credit.");
  const line = lineById.get(mapping.lineId);
  if (line === undefined) {
    add(issues, "missing-reference", path + ".lineId", "Mapped statement line does not exist.");
    return;
  }
  if (line.kind !== "detail") add(issues, "inconsistent", path + ".lineId", "Account mappings must target detail lines.");
  let allowed: readonly FinancialStatementAmountBasis[] = [];
  switch (line.statementType) {
    case "statement-of-financial-position":
      allowed = ["ending-balance"];
      break;
    case "income-statement":
      allowed = ["period-movement"];
      break;
    case "statement-of-changes-in-equity":
      allowed = ["opening-balance", "period-movement", "ending-balance"];
      break;
    case "cash-flow-statement":
      allowed = line.cashFlowRole === "opening-cash"
        ? ["opening-balance"]
        : line.cashFlowRole === "closing-cash" ? ["ending-balance"] : [];
      break;
  }
  if (!allowed.includes(mapping.amountBasis)) add(issues, "inconsistent", path + ".amountBasis", "Amount basis is incompatible with the target statement line.");
}

function validateExclusion(exclusion: FinancialStatementAccountExclusion, path: string, issues: AccountingValidationIssue[]): void {
  if (!isAccountingIdentifier(exclusion.chartOfAccountsId) || !isAccountingIdentifier(exclusion.accountId)) add(issues, "invalid-format", path, "Chart and account IDs must be valid.");
  if (!isNonEmptyString(exclusion.reason, 1_000)) add(issues, "required", path + ".reason", "Account exclusion requires a reason.");
}

function validateRule(
  rule: FinancialStatementReconciliationRule,
  path: string,
  lineById: ReadonlyMap<string, FinancialStatementLineDefinition>,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(rule.id, 128) || !isNonEmptyString(rule.name, 256)) add(issues, "required", path, "Reconciliation rule ID and name are required and bounded.");
  if (!STATEMENT_TYPES.includes(rule.statementType)) add(issues, "unsupported-value", path + ".statementType", "Reconciliation statement type is unsupported.");
  if (rule.leftLineIds.length === 0 || rule.rightLineIds.length === 0 ||
      rule.leftLineIds.length > 100 || rule.rightLineIds.length > 100) {
    add(issues, "resource-limit", path, "Each reconciliation side must contain 1–100 line IDs.");
  }
  for (const [side, ids] of [["leftLineIds", rule.leftLineIds], ["rightLineIds", rule.rightLineIds]] as const) {
    if (new Set(ids).size !== ids.length) add(issues, "duplicate", path + "." + side, "Line IDs in a reconciliation side must be unique.");
    ids.forEach((id, index) => {
      const line = lineById.get(id);
      if (line === undefined || line.statementType !== rule.statementType) {
        add(issues, "missing-reference", path + "." + side + "[" + index + "]", "Reconciliation line must exist in the selected statement.");
      }
    });
  }
}

function validateDepth(
  line: FinancialStatementLineDefinition,
  lineById: ReadonlyMap<string, FinancialStatementLineDefinition>,
  issues: AccountingValidationIssue[],
  index: number,
): void {
  const seen = new Set<string>([line.id]);
  let current = line;
  let depth = 1;
  while (current.parentLineId !== undefined) {
    const parent = lineById.get(current.parentLineId);
    if (parent === undefined) break;
    if (seen.has(parent.id)) {
      add(issues, "circular-reference", "lines[" + index + "].parentLineId", "Statement line hierarchy contains a cycle.");
      break;
    }
    seen.add(parent.id);
    depth += 1;
    current = parent;
    if (depth > FINANCIAL_REPORTING_LIMITS.maxHierarchyDepth) {
      add(issues, "resource-limit", "lines[" + index + "].parentLineId", "Statement line hierarchy exceeds 32 levels.");
      break;
    }
  }
}

function add(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}

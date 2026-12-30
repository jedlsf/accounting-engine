import { cloneAndFreeze } from "../common/immutable.js";
import { FinancialStatementValidationError } from "./errors.js";
import { validateFinancialStatementMappingSet } from "./validation.js";
import type { FinancialStatementMappingSet, FinancialStatementMappingSetInput } from "./types.js";

/** Creates a detached, immutable financial statement mapping-set version. */
export function createFinancialStatementMappingSet(
  input: FinancialStatementMappingSetInput,
): FinancialStatementMappingSet {
  const mappingSet: FinancialStatementMappingSet = {
    ...input,
    lines: input.lines.map((line) => ({ ...line })),
    accountMappings: input.accountMappings.map((mapping) => ({ ...mapping })),
    excludedAccounts: input.excludedAccounts.map((exclusion) => ({ ...exclusion })),
    reconciliationRules: input.reconciliationRules.map((rule) => ({
      ...rule,
      leftLineIds: [...rule.leftLineIds],
      rightLineIds: [...rule.rightLineIds],
    })),
    ...(input.frameworkReference === undefined ? {} : {
      frameworkReference: {
        ...input.frameworkReference,
        sourceReferences: input.frameworkReference.sourceReferences.map((source) => ({ ...source })),
      },
    }),
  };
  const issues = validateFinancialStatementMappingSet(mappingSet);
  if (issues.length > 0) throw new FinancialStatementValidationError(issues);
  return cloneAndFreeze(mappingSet);
}

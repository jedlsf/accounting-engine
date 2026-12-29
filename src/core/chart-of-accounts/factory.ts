import { cloneAndFreeze } from "../common/immutable.js";
import { ChartOfAccountsValidationError } from "./errors.js";
import { validateChartOfAccountsDefinition } from "./validation.js";
import type { ChartOfAccountsDefinition } from "./types.js";
import type { LedgerBookDefinition } from "../accounting-foundations/types.js";

/** Validates, detaches, and recursively freezes a versioned chart-of-accounts definition. */
export function createChartOfAccountsDefinition(
  input: ChartOfAccountsDefinition,
  ledgerBook?: LedgerBookDefinition,
): ChartOfAccountsDefinition {
  const issues = validateChartOfAccountsDefinition(input, ledgerBook);
  if (issues.length > 0) throw new ChartOfAccountsValidationError(issues);
  return cloneAndFreeze(input);
}

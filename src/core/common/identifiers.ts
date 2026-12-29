import { AccountingValidationError } from "./errors.js";
import type {
  AccountingIdentifier,
  AccountingIdentifierKind,
  AccountingValidationIssue,
} from "./types.js";

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;

/**
 * Validates and brands an accounting identifier.
 *
 * Identifiers are opaque, case-preserving strings. They are not generated,
 * persisted, or globally allocated by the core package.
 *
 * @param kind Semantic identifier category.
 * @param value Caller-supplied stable identifier.
 * @returns The trimmed, branded identifier.
 * @throws AccountingValidationError When the value is empty, malformed, or too long.
 */
export function createAccountingIdentifier<Kind extends AccountingIdentifierKind>(
  kind: Kind,
  value: string,
): AccountingIdentifier<Kind> {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!IDENTIFIER_PATTERN.test(normalized)) {
    const issue: AccountingValidationIssue = {
      code: normalized.length === 0 ? "required" : "invalid-format",
      path: "id",
      message: "Identifier must be 1–128 characters and use letters, digits, dot, underscore, colon, slash, or hyphen.",
    };
    throw new AccountingValidationError(
      `Invalid ${kind} identifier.`,
      [issue],
      "INVALID_IDENTIFIER",
    );
  }
  return normalized as AccountingIdentifier<Kind>;
}

/** Returns whether a string satisfies the common accounting identifier format. */
export function isAccountingIdentifier(value: string): boolean {
  return typeof value === "string" && IDENTIFIER_PATTERN.test(value.trim());
}

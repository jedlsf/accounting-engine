import { AccountingValidationError } from "./errors.js";
import { isValidAccountingInstant } from "./validation.js";
import type { AccountingInstant, AccountingValidationIssue } from "./types.js";

/** Kind of actor responsible for creating or changing an accounting definition. */
export type AccountingActorKind = "user" | "system" | "service" | "integration";

/** Stable identity of the user or system that performed an accounting action. */
export interface AccountingActorReference {
  /** Stable identifier in the actor's owning identity system. */
  readonly id: string;
  /** Category of actor; no authentication semantics are implied. */
  readonly kind: AccountingActorKind;
  /** Optional display label for audit presentation. */
  readonly displayName?: string;
}

/** Source reference that allows an accounting definition to be traced to its origin. */
export interface AccountingSourceReference {
  /** Stable source-system identifier, such as an application or import connector. */
  readonly system: string;
  /** Source record or event category. */
  readonly type: string;
  /** Stable source record identifier. */
  readonly identifier: string;
  /** Optional source record version or snapshot token. */
  readonly version?: string;
}

/** Creation provenance for an immutable or versioned accounting definition. */
export interface AccountingAuditMetadata {
  /** RFC 3339 creation timestamp with an explicit timezone. */
  readonly createdAt: AccountingInstant;
  /** Actor responsible for creating the definition. */
  readonly createdBy: AccountingActorReference;
  /** Originating record or manual-entry source. */
  readonly source: AccountingSourceReference;
  /** Optional tracing identifier used to correlate related application actions. */
  readonly correlationId?: string;
}

/**
 * Parses a timestamp and brands it as an accounting instant.
 * RFC 3339 timestamps must include seconds and an explicit Z or numeric UTC offset.
 * @param value Timestamp string supplied by the caller.
 * @returns Validated timestamp string.
 * @throws AccountingValidationError When the timestamp is malformed or outside the supported range.
 */
export function parseAccountingInstant(value: string): AccountingInstant {
  if (!isValidAccountingInstant(value)) {
    const issue: AccountingValidationIssue = {
      code: "invalid-format",
      path: "createdAt",
      message: "Timestamp must be a valid RFC 3339 value with seconds and an explicit timezone.",
    };
    throw new AccountingValidationError("Invalid accounting instant.", [issue]);
  }
  return value as AccountingInstant;
}

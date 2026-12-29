import type { AccountingAuditMetadata } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { LedgerBookId } from "../accounting-foundations/types.js";

/** Branded identifier for a versioned chart-of-accounts definition. */
export type ChartOfAccountsId = AccountingIdentifier<"chart">;
/** Branded identifier for an individual account definition within a chart. */
export type AccountId = AccountingIdentifier<"account">;
/** Branded identifier for a source or framework account mapping. */
export type AccountMappingId = AccountingIdentifier<"mapping">;

/** Five foundational account classifications used by double-entry bookkeeping. */
export const ACCOUNT_TYPES = Object.freeze([
  "asset",
  "liability",
  "equity",
  "revenue",
  "expense",
] as const);

/** Foundational accounting classification; specialized reporting labels remain extensible mappings. */
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Expected increase side for an account; contra-account treatment is caller-defined. */
export type AccountNormalBalance = "debit" | "credit";

/** Header accounts organize the hierarchy; postable accounts may receive journal lines in a later phase. */
export type AccountPostingBehavior = "header" | "postable";

/** One account definition inside a versioned chart of accounts. */
export interface AccountDefinition {
  /** Stable account identifier within the chart. */
  readonly id: AccountId;
  /** Human-readable or structured account code; unique case-insensitively within this chart. */
  readonly code: string;
  /** Account name displayed in accounting workflows. */
  readonly name: string;
  /** Foundational account classification. */
  readonly accountType: AccountType;
  /** Explicit normal balance; no default is inferred from account type. */
  readonly normalBalance: AccountNormalBalance;
  /** Whether the account is a non-postable hierarchy header or a future posting target. */
  readonly postingBehavior: AccountPostingBehavior;
  /** Optional parent account identifier for a tree-shaped account hierarchy. */
  readonly parentAccountId?: AccountId;
  /** Optional explanation or internal accounting note. */
  readonly description?: string;
}

/** Meaning of a mapping from an external account namespace to an internal account. */
export type AccountMappingType =
  | "source-system"
  | "framework"
  | "regulatory"
  | "legacy";

/** Intended use of an account mapping. */
export type AccountMappingUse = "posting" | "reporting";

/**
 * Explicit mapping from an external code namespace to a chart account.
 *
 * Framework and regulator mappings are references only; this type does not
 * implement the related accounting standard or reporting overlay.
 */
export interface AccountMappingReference {
  /** Stable mapping identifier within the chart. */
  readonly id: AccountMappingId;
  /** Source namespace category. */
  readonly mappingType: AccountMappingType;
  /** Stable namespace owner, such as an application, framework edition, or regulator. */
  readonly sourceSystem: string;
  /** Account code in the source namespace. */
  readonly sourceCode: string;
  /** Internal chart account referenced by this mapping. */
  readonly targetAccountId: AccountId;
  /** Whether the mapping is eligible for future posting or only reporting presentation. */
  readonly targetUse: AccountMappingUse;
  /** Optional explanation of the mapping's purpose or scope. */
  readonly description?: string;
}

/** Resource bounds applied when validating untrusted chart definitions. */
export const CHART_OF_ACCOUNTS_LIMITS = Object.freeze({
  /** Maximum account definitions in one chart version. */
  maxAccounts: 5_000,
  /** Maximum mapping references in one chart version. */
  maxMappings: 10_000,
  /** Maximum hierarchy depth, counting the root account as depth one. */
  maxHierarchyDepth: 32,
  /** Maximum account code length. */
  maxAccountCodeLength: 64,
  /** Maximum account name length. */
  maxAccountNameLength: 256,
  /** Maximum description length. */
  maxDescriptionLength: 2_000,
});

/** Versioned account hierarchy and mapping set scoped to one ledger book. */
export interface ChartOfAccountsDefinition {
  /** Stable chart identifier. */
  readonly id: ChartOfAccountsId;
  /** Ledger book that owns this chart version. */
  readonly bookId: LedgerBookId;
  /** Caller-defined chart code, unique within the book. */
  readonly code: string;
  /** Human-readable chart name. */
  readonly name: string;
  /** Immutable positive version number. */
  readonly version: number;
  /** Inclusive date on which this chart version becomes effective. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive date on which this chart version ceases to be effective. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Account definitions; account codes and IDs must be unique within this collection. */
  readonly accounts: readonly AccountDefinition[];
  /** Optional mapping references for source, framework, regulatory, and legacy codes. */
  readonly mappings: readonly AccountMappingReference[];
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

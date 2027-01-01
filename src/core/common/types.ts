import type { CurrencyDefinition } from "@thezelijah/majik-money";
import type { DateOnly } from "@thezelijah/quanti-fi";

/** Date-only accounting value in ISO 8601 YYYY-MM-DD form, without a timezone. */
export type AccountingDate = DateOnly;

/** Currency-code type sourced directly from MajikMoney's public currency contract. */
export type AccountingCurrencyCode = CurrencyDefinition["code"];

/** Supported semantic categories for identifiers created by this package. */
export type AccountingIdentifierKind =
  | "entity"
  | "basis"
  | "calendar"
  | "period"
  | "dimension"
  | "book"
  | "context"
  | "chart"
  | "account"
  | "mapping"
  | "journal"
  | "journal-line"
  | "posting-batch"
  | "ledger-posting"
  | "ledger-projection-batch"
  | "period-control"
  | "period-authorization"
  | "period-checklist"
  | "recurring-journal-schedule"
  | "accounting-policy"
  | "framework-profile"
  | "financial-statement-mapping"
  | "financial-statement-line"
  | "financial-statement-note"
  | "financial-statement-movement"
  | "disclosure-assembly"
  | "disclosure-section"
  | "disclosure-measurement"
  | "audit-evidence-register"
  | "audit-request"
  | "audit-schedule"
  | "audit-working-paper"
  | "audit-finding"
  | "audit-adjustment"
  | "audit-response"
  | "auditor-opinion-evidence"
  | "mis-report"
  | "mis-series"
  | "mis-metric"
  | "jurisdiction"
  | "jurisdiction-relationship"
  | "jurisdiction-registry-snapshot"
  | "accounting-pack"
  | "authority-source-registry"
  | "authority-source-record"
  | "authority-source-review"
  | "pack-applicability-rule-set"
  | "pack-applicability-assessment"
  | "pack-conformance-suite"
  | "pack-conformance-assessment"
  | "accounting-overlay"
  | "reconciliation-run"
  | "disclosure-requirement-set"
  | "disclosure-requirement"
  | "disclosure-coverage-assessment"
  | "report-artifact";

/** Branded identifier that prevents accidental interchange of unrelated accounting IDs. */
export type AccountingIdentifier<
  Kind extends AccountingIdentifierKind = AccountingIdentifierKind,
> = string & { readonly __accountingIdentifierKind: Kind };

/** Branded RFC 3339 timestamp with an explicit UTC designator or offset. */
export type AccountingInstant = string & {
  readonly __accountingInstant: unique symbol;
};

/** Machine-readable categories for input validation findings. */
export type AccountingValidationIssueCode =
  | "required"
  | "invalid-format"
  | "invalid-value"
  | "unsupported-value"
  | "out-of-range"
  | "duplicate"
  | "missing-reference"
  | "circular-reference"
  | "inconsistent"
  | "resource-limit";

/** One immutable, path-addressable validation finding. */
export interface AccountingValidationIssue {
  /** Stable issue category for programmatic handling. */
  readonly code: AccountingValidationIssueCode;
  /** Dot/index path to the input property, for example accounts[0].parentAccountId. */
  readonly path: string;
  /** Human-readable explanation that does not expose sensitive input data. */
  readonly message: string;
}

/** Result of checking a value without throwing. */
export interface AccountingValidationResult {
  /** True when no validation issues were found. */
  readonly valid: boolean;
  /** All discovered issues, in deterministic validation order. */
  readonly issues: readonly AccountingValidationIssue[];
}

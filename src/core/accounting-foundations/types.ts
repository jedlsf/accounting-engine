import type {
  AccountingAuditMetadata,
} from "../common/audit.js";
import type {
  AccountingCurrencyCode,
  AccountingDate,
  AccountingIdentifier,
  AccountingIdentifierKind,
} from "../common/types.js";

/** Branded identifier for a legal entity reference. */
export type AccountingEntityId = AccountingIdentifier<"entity">;
/** Branded identifier for an accounting-basis definition. */
export type AccountingBasisId = AccountingIdentifier<"basis">;
/** Branded identifier for a fiscal calendar definition. */
export type FiscalCalendarId = AccountingIdentifier<"calendar">;
/** Branded identifier for an accounting period. */
export type AccountingPeriodId = AccountingIdentifier<"period">;
/** Branded identifier for a reporting or management dimension. */
export type AccountingDimensionId = AccountingIdentifier<"dimension">;
/** Branded identifier for a ledger book. */
export type LedgerBookId = AccountingIdentifier<"book">;
/** Branded identifier for an accounting context snapshot. */
export type AccountingContextId = AccountingIdentifier<"context">;

/** Explicit reference to the legal entity whose books are being maintained. */
export interface LegalEntityReference {
  /** Stable legal-entity identifier assigned by the owning application. */
  readonly id: AccountingEntityId;
  /** Registered legal name; this is not a display-name normalization. */
  readonly legalName: string;
  /** ISO 3166-1 alpha-2 jurisdiction code for legal registration. */
  readonly jurisdictionCode: string;
  /** Optional legal-form code from the caller's authoritative registry. */
  readonly legalFormCode?: string;
  /** Optional registration number or external registry reference. */
  readonly registrationReference?: string;
  /** Provenance for the imported or created reference. */
  readonly audit: AccountingAuditMetadata;
}

/** Authority family supplied by the consuming organization or framework pack. */
export type AccountingBasisFamily =
  | "IFRS"
  | "PFRS"
  | "US_GAAP"
  | "IPSAS"
  | "LOCAL_GAAP"
  | "MANAGEMENT"
  | "OTHER";

/** Versioned accounting-basis definition; it does not itself implement standard requirements. */
export interface AccountingBasisDefinition {
  /** Stable basis identifier. */
  readonly id: AccountingBasisId;
  /** Caller-defined short code, unique within the consuming application. */
  readonly code: string;
  /** Human-readable accounting-basis name. */
  readonly name: string;
  /** Broad accounting framework family; local adoption remains separately identified. */
  readonly family: AccountingBasisFamily;
  /** Standard-setter, regulator, or internal policy authority. */
  readonly authority: string;
  /** Immutable positive version number. */
  readonly version: number;
  /** Optional jurisdiction code; omit for a deliberately global basis. */
  readonly jurisdictionCode?: string;
  /** First accounting date on which this basis definition is effective. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end date; omitted when no end date is currently defined. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Official source URLs or stable internal source references. */
  readonly sourceReferences: readonly string[];
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** How a fiscal year is divided; actual period dates remain explicit records. */
export type FiscalPeriodization =
  | { readonly kind: "monthly" }
  | { readonly kind: "quarterly" }
  | { readonly kind: "annual" }
  | { readonly kind: "weekly"; readonly weekStartsOn: 1 | 2 | 3 | 4 | 5 | 6 | 7 }
  | { readonly kind: "custom"; readonly periodsPerFiscalYear: number };

/** Versioned fiscal-calendar rule set for one accounting entity or book. */
export interface FiscalCalendarDefinition {
  /** Stable fiscal-calendar identifier. */
  readonly id: FiscalCalendarId;
  /** Caller-defined short code. */
  readonly code: string;
  /** Human-readable calendar name. */
  readonly name: string;
  /** Immutable positive version number. */
  readonly version: number;
  /** Month in which the fiscal year starts, from 1 through 12. */
  readonly yearStartMonth: number;
  /** Day of the month on which the fiscal year starts. */
  readonly yearStartDay: number;
  /** Periodization rule; no period-generation policy is inferred from locale. */
  readonly periodization: FiscalPeriodization;
  /** First accounting date for which this calendar version is effective. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end date for this calendar version. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** Classification of an explicit accounting period. */
export type AccountingPeriodKind = "standard" | "adjustment";

/** Explicit period boundaries associated with a fiscal calendar and ledger book. */
export interface AccountingPeriodReference {
  /** Stable period identifier. */
  readonly id: AccountingPeriodId;
  /** Ledger book to which this period belongs. */
  readonly bookId: LedgerBookId;
  /** Fiscal calendar used to define the period. */
  readonly fiscalCalendarId: FiscalCalendarId;
  /** Caller-defined fiscal year label, such as 2027 or FY2027. */
  readonly fiscalYearLabel: string;
  /** One-based sequence within the fiscal year; adjustment periods use an explicit sequence too. */
  readonly sequence: number;
  /** Stable period code within the book and fiscal calendar. */
  readonly code: string;
  /** Human-readable period name. */
  readonly name: string;
  /** Inclusive first calendar date in this period. */
  readonly startDateInclusive: AccountingDate;
  /** Exclusive first calendar date after this period. */
  readonly endDateExclusive: AccountingDate;
  /** Standard or adjustment period; close status is owned by a later milestone. */
  readonly kind: AccountingPeriodKind;
  /** Immutable positive version number. */
  readonly version: number;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** One allowed value for a controlled accounting dimension. */
export interface AccountingDimensionValue {
  /** Stable code used in accounting records. */
  readonly code: string;
  /** Human-readable label. */
  readonly label: string;
}

/** A versioned dimension definition used to classify accounting context. */
export interface AccountingDimensionDefinition {
  /** Stable dimension identifier. */
  readonly id: AccountingDimensionId;
  /** Caller-defined short code. */
  readonly code: string;
  /** Human-readable dimension name. */
  readonly name: string;
  /** Optional explanation of the dimension's purpose. */
  readonly description?: string;
  /** When true, every resolved context must include one assignment for this dimension. */
  readonly isRequired?: boolean;
  /** When supplied, assignments must use one of these controlled values. */
  readonly allowedValues?: readonly AccountingDimensionValue[];
  /** Immutable positive version number. */
  readonly version: number;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** A single selected value for a dimension in an accounting context. */
export interface AccountingDimensionAssignment {
  /** Definition to which this value belongs. */
  readonly dimensionId: AccountingDimensionId;
  /** Stable caller-defined dimension value code. */
  readonly valueCode: string;
  /** Optional display label captured for audit/report presentation. */
  readonly valueLabel?: string;
}

/** Ledger-book configuration that binds an entity, basis, calendar, and functional currency. */
export interface LedgerBookDefinition {
  /** Stable ledger-book identifier. */
  readonly id: LedgerBookId;
  /** Legal entity that owns this book. */
  readonly entityId: AccountingEntityId;
  /** Caller-defined code, unique within the legal entity. */
  readonly code: string;
  /** Human-readable book name. */
  readonly name: string;
  /** Explicit accounting basis used by this book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Functional currency code validated against MajikMoney's public registry. */
  readonly functionalCurrencyCode: AccountingCurrencyCode;
  /** Fiscal calendar used by this book. */
  readonly fiscalCalendarId: FiscalCalendarId;
  /** Immutable positive configuration version. */
  readonly version: number;
  /** Inclusive effective-from date. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive effective-to date. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** Fully resolved context required before an accounting workflow can operate. */
export interface AccountingContext {
  /** Stable context snapshot identifier. */
  readonly id: AccountingContextId;
  /** Resolved legal entity. */
  readonly entity: LegalEntityReference;
  /** Resolved accounting-basis definition. */
  readonly accountingBasis: AccountingBasisDefinition;
  /** Resolved ledger-book definition. */
  readonly ledgerBook: LedgerBookDefinition;
  /** Resolved fiscal-calendar definition. */
  readonly fiscalCalendar: FiscalCalendarDefinition;
  /** Resolved period with explicit half-open date boundaries. */
  readonly accountingPeriod: AccountingPeriodReference;
  /** Accounting date for the workflow; it must fall inside the selected period. */
  readonly accountingDate: AccountingDate;
  /** Zero or more dimension assignments attached to this workflow. */
  readonly dimensions: readonly AccountingDimensionAssignment[];
  /** Snapshot provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** Supported identifier kinds for foundational records. */
export type AccountingFoundationIdentifierKind = Extract<
  AccountingIdentifierKind,
  "entity" | "basis" | "calendar" | "period" | "dimension" | "book" | "context"
>;

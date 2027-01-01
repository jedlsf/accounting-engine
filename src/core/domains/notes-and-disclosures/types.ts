import type { MajikMoney } from "@thezelijah/majik-money";
import type {
  AccountingActorReference,
  AccountingAuditMetadata,
  AccountingSourceReference,
} from "../common/audit.js";
import type {
  AccountingDate,
  AccountingIdentifier,
  AccountingInstant,
} from "../common/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type {
  FinancialStatementLineId,
  FinancialStatementMappingSetId,
  FinancialStatementProjection,
  FinancialStatementNote,
  FinancialStatementNoteId,
  FinancialStatementProjectionColumn,
  FinancialStatementType,
} from "../financial-reporting/types.js";

/** Stable identifier for one immutable disclosure assembly. */
export type DisclosureAssemblyId = AccountingIdentifier<"disclosure-assembly">;
/** Stable identifier for one section in a disclosure note. */
export type DisclosureSectionId = AccountingIdentifier<"disclosure-section">;
/** Stable identifier for one measured value in a calculated disclosure schedule. */
export type DisclosureMeasurementId = AccountingIdentifier<"disclosure-measurement">;

/** Resource bounds applied to disclosure assembly input. */
export const NOTES_AND_DISCLOSURES_LIMITS = Object.freeze({
  /** Maximum comparative columns accepted from one projection. */
  maxProjectionColumns: 5,
  /** Maximum statement lines inspected across the selected column. */
  maxStatementLines: 5_000,
  /** Maximum policy snapshots retained from the selected column. */
  maxPolicyReferences: 1_000,
  /** Maximum note metadata records in one report column. */
  maxNotes: 200,
  /** Maximum disclosure sections across one assembly. */
  maxSections: 1_000,
  /** Maximum calculated measurements across one assembly. */
  maxMeasurements: 5_000,
  /** Maximum source/evidence references on one record. */
  maxSourceReferencesPerRecord: 50,
  /** Maximum statement line references on one section. */
  maxLineReferencesPerSection: 50,
  /** Maximum policy references on one section. */
  maxPolicyReferencesPerSection: 50,
  /** Maximum narrative, external content or text measurement length. */
  maxTextLength: 32_768,
  /** Maximum code or method identifier length. */
  maxCodeLength: 128,
  /** Maximum display title or measurement label length. */
  maxTitleLength: 256,
  /** Maximum unit label length for a quantity measurement. */
  maxUnitLength: 64,
});

/** A measured monetary magnitude with an explicit presentation sign. */
export interface DisclosureMoneyValue {
  /** Discriminant for a currency-bearing measurement. */
  readonly kind: "money";
  /** Non-negative magnitude represented by MajikMoney. */
  readonly magnitude: MajikMoney;
  /** Sign is explicit and separate from the non-negative magnitude. */
  readonly sign: "positive" | "negative" | "zero";
}

/** A decimal quantity and its caller-supplied unit. */
export interface DisclosureQuantityValue {
  /** Discriminant for a decimal quantity. */
  readonly kind: "quantity";
  /** Canonical base-10 decimal string; no binary floating-point arithmetic is implied. */
  readonly value: string;
  /** Unit label, such as units, square metres, or months. */
  readonly unit: string;
}

/** A descriptive text measurement supplied by the caller. */
export interface DisclosureTextValue {
  /** Discriminant for a textual value. */
  readonly kind: "text";
  /** Text value; interpretation and source authority remain external. */
  readonly value: string;
}

/** A date measurement supplied by the caller. */
export interface DisclosureDateValue {
  /** Discriminant for a date value. */
  readonly kind: "date";
  /** Date-only accounting value. */
  readonly value: AccountingDate;
}

/** A boolean measurement supplied by the caller. */
export interface DisclosureBooleanValue {
  /** Discriminant for a boolean value. */
  readonly kind: "boolean";
  /** Caller-supplied true/false value. */
  readonly value: boolean;
}

/** Supported typed values for one structured disclosure measurement. */
export type DisclosureMeasurementValue =
  | DisclosureMoneyValue
  | DisclosureQuantityValue
  | DisclosureTextValue
  | DisclosureDateValue
  | DisclosureBooleanValue;

/** One explicit measurement supplied to a disclosure schedule. */
export interface DisclosureMeasurement {
  /** Stable measurement identifier, unique within the assembly. */
  readonly id: DisclosureMeasurementId;
  /** Human-readable label. */
  readonly label: string;
  /** Typed measurement value. */
  readonly value: DisclosureMeasurementValue;
  /** Source records from which the measurement was prepared. */
  readonly sourceReferences: readonly AccountingSourceReference[];
}

/** Common identity and cross-reference fields shared by every disclosure section. */
export interface DisclosureSectionBase {
  /** Stable section identifier, unique within the assembly. */
  readonly id: DisclosureSectionId;
  /** Stable machine-readable code within the note. */
  readonly code: string;
  /** Human-readable section heading. */
  readonly title: string;
  /** Existing statement lines explained by this section. */
  readonly relatedLineIds: readonly FinancialStatementLineId[];
  /** Exact approved policy references relevant to this section. */
  readonly policyReferenceIds: readonly AccountingPolicyReference["id"][];
}

/** Caller-supplied calculation description; no formula is executed by this module. */
export interface DisclosureCalculationMethod {
  /** Stable method identifier supplied by the caller. */
  readonly code: string;
  /** Method/rule version used to prepare the measurements. */
  readonly version: string;
}

/** Calculated schedule values prepared by an external accounting calculation or source workflow. */
export interface CalculatedDisclosureSection extends DisclosureSectionBase {
  /** Discriminant for a supplied calculated schedule. */
  readonly kind: "calculated-schedule";
  /** Description and version of the external calculation method. */
  readonly calculationMethod: DisclosureCalculationMethod;
  /** Caller-calculated values and their exact sources. */
  readonly measurements: readonly DisclosureMeasurement[];
}

/** External fact or narrative supplied with its authoritative source reference. */
export interface ExternallySuppliedDisclosureSection extends DisclosureSectionBase {
  /** Discriminant for externally supplied content. */
  readonly kind: "externally-supplied";
  /** Supplied text; the engine does not infer, edit or verify its factual truth. */
  readonly content: string;
  /** Source record/version for the supplied content. */
  readonly source: AccountingSourceReference;
}

/** Optional review event for a professional-judgment disclosure. */
export interface DisclosureReview {
  /** Actor who reviewed the prepared judgment. */
  readonly reviewedBy: AccountingActorReference;
  /** Timestamp of the review event. */
  readonly reviewedAt: AccountingInstant;
}

/** Narrative prepared by a person and linked to evidence and optional review. */
export interface ProfessionalJudgmentDisclosureSection extends DisclosureSectionBase {
  /** Discriminant for preparer-authored professional judgment. */
  readonly kind: "professional-judgment";
  /** Explicit narrative supplied by the responsible preparer. */
  readonly narrative: string;
  /** Actor responsible for preparing the judgment. */
  readonly preparedBy: AccountingActorReference;
  /** Preparation timestamp with an explicit timezone. */
  readonly preparedAt: AccountingInstant;
  /** Evidence supporting the judgment. */
  readonly evidenceReferences: readonly AccountingSourceReference[];
  /** Optional reviewer identity and timestamp; both are required together. */
  readonly review?: DisclosureReview;
}

/** Explicitly unsupported disclosure requirement or candidate item. */
export interface UnsupportedDisclosureSection extends DisclosureSectionBase {
  /** Discriminant for an item the current workflow cannot support. */
  readonly kind: "unsupported";
  /** Whether the caller considers this item required for its intended report. */
  readonly required: boolean;
  /** Reason why the item is not currently supported. */
  readonly reason: string;
}

/** One of the four explicit disclosure section kinds. */
export type DisclosureSection =
  | CalculatedDisclosureSection
  | ExternallySuppliedDisclosureSection
  | ProfessionalJudgmentDisclosureSection
  | UnsupportedDisclosureSection;

/** Caller input for the sections attached to one existing financial statement note. */
export interface DisclosureNoteInput {
  /** Existing Financial Reporting note identifier. */
  readonly noteId: FinancialStatementNoteId;
  /** One or more structured disclosure sections. */
  readonly sections: readonly DisclosureSection[];
}

/** Assembled sections linked to their Financial Reporting note metadata. */
export interface DisclosureNote {
  /** Original immutable note metadata from the selected report column. */
  readonly metadata: FinancialStatementNote;
  /** Structured sections in the caller's supplied order. */
  readonly sections: readonly DisclosureSection[];
}

/** Statement-line identity retained for explicit note cross-reference. */
export interface DisclosureStatementLineReference {
  /** Existing statement line identifier. */
  readonly id: FinancialStatementLineId;
  /** Statement family containing the line. */
  readonly statementType: FinancialStatementType;
  /** Stable statement-line code. */
  readonly code: string;
  /** Display label captured from the generated statement. */
  readonly label: string;
}

/** Exact financial statement context retained by the disclosure assembly. */
export interface DisclosureReportSnapshot {
  /** Financial statement mapping-set identity. */
  readonly mappingSetId: FinancialStatementMappingSetId;
  /** Mapping-set version used to create the report. */
  readonly mappingSetVersion: number;
  /** Zero-based index of the selected column in the source projection. */
  readonly selectedColumnIndex: number;
  /** Comparative column label. */
  readonly columnLabel: string;
  /** Trial Balance scope and source metadata. */
  readonly trialBalanceSource: FinancialStatementProjectionColumn["trialBalanceSource"];
  /** Exact selected framework profile and accounting-basis snapshot. */
  readonly frameworkSelection: FinancialStatementProjectionColumn["frameworkSelection"];
  /** Statement lines available to note/section cross-references. */
  readonly statementLines: readonly DisclosureStatementLineReference[];
  /** Exact policy snapshots available to disclosure sections. */
  readonly policyReferences: readonly AccountingPolicyReference[];
}

/** Assembly workflow state; this is not a framework-completeness or assurance status. */
export type DisclosureAssemblyStatus = "assembled" | "requires-review" | "incomplete";

/** Explicit disclaimer that framework/industry disclosure coverage has not been assessed. */
export type DisclosureCoverageAssessmentStatus = "not-assessed";

/** Deterministic counts of the sections and workflow items in an assembly. */
export interface DisclosureAssemblySummary {
  /** Total number of disclosure sections. */
  readonly sectionCount: number;
  /** Number of caller-supplied calculated schedules. */
  readonly calculatedScheduleCount: number;
  /** Number of externally supplied content sections. */
  readonly externallySuppliedCount: number;
  /** Number of professional-judgment sections. */
  readonly professionalJudgmentCount: number;
  /** Number of unsupported sections. */
  readonly unsupportedCount: number;
  /** Professional-judgment sections without a review event. */
  readonly pendingReviewCount: number;
  /** Unsupported sections marked required by the caller. */
  readonly requiredUnsupportedCount: number;
}

/** Complete caller input for an immutable disclosure assembly. */
export interface DisclosureAssemblyInput {
  /** Stable disclosure-assembly identity. */
  readonly id: DisclosureAssemblyId;
  /** Positive immutable assembly version. */
  readonly version: number;
  /** Complete Financial Reporting projection that produced the selected column. */
  readonly projection: FinancialStatementProjection;
  /** Zero-based index of the selected comparative column in the projection. */
  readonly columnIndex: number;
  /** Detail sections keyed by the existing note IDs in the column. */
  readonly notes: readonly DisclosureNoteInput[];
  /** Creation actor, time and source for this assembly snapshot. */
  readonly audit: AccountingAuditMetadata;
}

/** Immutable, source-linked assembly of structured note/disclosure sections. */
export interface DisclosureAssembly {
  /** Stable disclosure-assembly identity. */
  readonly id: DisclosureAssemblyId;
  /** Positive immutable assembly version. */
  readonly version: number;
  /** Workflow state derived only from unsupported and review items. */
  readonly status: DisclosureAssemblyStatus;
  /** Framework/industry disclosure coverage is deliberately not assessed. */
  readonly coverageAssessment: DisclosureCoverageAssessmentStatus;
  /** Exact reporting context and source snapshots used by the assembly. */
  readonly report: DisclosureReportSnapshot;
  /** Notes ordered as the source Financial Reporting column. */
  readonly notes: readonly DisclosureNote[];
  /** Deterministic section and review counts. */
  readonly summary: DisclosureAssemblySummary;
  /** Immutable assembly creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

import type { AccountingActorReference, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingInstant, AccountingCurrencyCode, AccountingValidationIssue } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";
import type { ReconciliationSourceItem, ReconciliationSourceDomain, ReconciliationSourceSnapshot } from "../reconciliation/types.js";
import type { ReportArtifactFormat, ReportArtifactKind, ReportArtifactContent, ReportArtifactInput } from "../report-artifacts/types.js";

/** Portable cell values. Exact monetary values should be supplied as decimal strings, not binary floats. */
export type ReportCellValue = string | number | boolean | null;

/** One visible report column with a stable machine key. */
export interface ReportDocumentColumn {
  /** Stable key used by downstream report consumers. */
  readonly key: string;
  /** Human-readable heading. */
  readonly label: string;
}

/** Bounded, portable tabular report document shared by every renderer. */
export interface ReportDocument {
  /** Human-readable report title. */
  readonly title: string;
  /** Optional subtitle or reporting-period description. */
  readonly subtitle?: string;
  /** Ordered columns shared by all rows. */
  readonly columns: readonly ReportDocumentColumn[];
  /** Ordered rows; every row must contain one cell per column. */
  readonly rows: readonly (readonly ReportCellValue[])[];
  /** Optional footer text rendered after the table. */
  readonly footer?: string;
}

/** Output format supported by the first-party renderers. */
export type BuiltInReportFormat = Extract<ReportArtifactFormat, "pdf" | "xlsx" | "csv">;

/** Renderer identity and byte-producing operation. */
export interface ReportRenderer {
  /** Output format produced by this renderer. */
  readonly format: BuiltInReportFormat;
  /** Stable renderer name recorded in the artifact manifest. */
  readonly name: string;
  /** Renderer implementation version recorded in the artifact manifest. */
  readonly version: string;
  /** Exact MIME type of the returned bytes. */
  readonly mediaType: string;
  /** Renders one validated document to its actual output bytes. */
  render(document: ReportDocument): Promise<Uint8Array>;
}

/** Safe, non-secret provider identity. */
export interface ReportArtifactStorageDescriptor {
  /** Stable adapter identity. */
  readonly id: string;
  /** Provider family, such as s3, gcs, azure-blob, filesystem, or test-memory. */
  readonly provider: string;
  /** Adapter implementation version. */
  readonly version: string;
  /** Provider namespace or tenant label; never a credential. */
  readonly namespace: string;
}

/** Provider-declared capabilities; declarations require independent conformance evidence. */
export interface ReportArtifactStorageCapabilities {
  /** Whether bytes outlive the current process/runtime. */
  readonly durable: boolean;
  /** Whether stored versions are immutable and addressable. */
  readonly immutableVersioning: boolean;
  /** Whether the provider evaluates access policies for every operation. */
  readonly accessControl: boolean;
  /** Whether retention policies are registered and enforced by the provider. */
  readonly retentionPolicies: boolean;
  /** Whether stored bytes can be read back for integrity verification. */
  readonly readback: boolean;
}

/** Explicit policy decision made by the external authorization provider. */
export interface ReportArtifactAccessDecision {
  /** False means the operation must not continue. */
  readonly allowed: boolean;
  /** Safe reason or policy decision reference; must not include secrets. */
  readonly reason?: string;
  /** Optional authorization decision record. */
  readonly decisionReference?: AccountingSourceReference;
}

/** Access check requested before an artifact write or read. */
export interface ReportArtifactAuthorizationRequest {
  /** Operation being requested. */
  readonly action: "write" | "read";
  /** Authenticated application actor; identity authentication remains external. */
  readonly actor: AccountingActorReference;
  /** Exact accounting scope of the report. */
  readonly scope: ReportArtifactInput["scope"];
  /** Artifact identity and version. */
  readonly artifact: { readonly id: string; readonly version: number };
  /** Opaque policy reference interpreted by the provider/application. */
  readonly accessPolicyReference: AccountingSourceReference;
}

/** Provider receipt confirming that a retention policy was registered for the stored object. */
export interface ReportArtifactRetentionRegistration {
  /** Provider's registration state; registration is not proof of legal adequacy. */
  readonly status: "registered";
  /** Exact policy reference supplied by the caller. */
  readonly policyReference: AccountingSourceReference;
  /** Immutable provider record identifying the retention registration. */
  readonly registrationReference: AccountingSourceReference;
}

/** Request for storing the exact bytes produced by a report renderer. */
export interface ReportArtifactStoreRequest {
  readonly artifactId: string;
  readonly version: number;
  readonly format: BuiltInReportFormat;
  readonly content: ReportArtifactContent;
  readonly bytes: Uint8Array;
  readonly actor: AccountingActorReference;
  readonly scope: ReportArtifactInput["scope"];
  readonly accessPolicyReference: AccountingSourceReference;
  readonly retentionPolicyReference: AccountingSourceReference;
}

/** Result of a provider write, including the exact external object version and retention receipt. */
export interface ReportArtifactStoreReceipt {
  readonly storageReference: AccountingSourceReference;
  readonly retention: ReportArtifactRetentionRegistration;
}

/**
 * Provider boundary for report bytes, authorization, immutable object versions and retention.
 * Implementations own credentials, tenant isolation, encryption, policy interpretation,
 * lifecycle enforcement, durability and recovery.
 */
export interface ReportArtifactStorageProvider {
  readonly descriptor: ReportArtifactStorageDescriptor;
  readonly capabilities: ReportArtifactStorageCapabilities;
  authorize(request: ReportArtifactAuthorizationRequest): Promise<ReportArtifactAccessDecision>;
  store(request: ReportArtifactStoreRequest): Promise<ReportArtifactStoreReceipt>;
  retrieve(input: {
    readonly storageReference: AccountingSourceReference;
    readonly actor: AccountingActorReference;
    readonly scope: ReportArtifactInput["scope"];
    readonly accessPolicyReference: AccountingSourceReference;
  }): Promise<Uint8Array>;
}

/** Explicit scope used to query one external source snapshot. */
export interface ExternalAccountingSourceQuery {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly accountingPeriodId: AccountingPeriodId;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly asOfDate: AccountingDate;
  readonly currencyCode: AccountingCurrencyCode;
}

/** External system identity and adapter version. */
export interface ExternalAccountingSourceDescriptor {
  readonly id: string;
  readonly sourceSystem: string;
  readonly adapterVersion: string;
}

/** One source snapshot returned by an external adapter before reconciliation. */
export interface ExternalAccountingSourceCapture {
  /** Exact source-owned snapshot revision. */
  readonly sourceRevision: string;
  /** Stable source payload fingerprint; it is not a cryptographic digest unless the source says so. */
  readonly sourceFingerprint: string;
  /** Explicit source capture timestamp. */
  readonly capturedAt: AccountingInstant;
  /** Completeness declaration supplied by the source adapter; never inferred by this SDK. */
  readonly complete: boolean;
  /** Source-side items normalized to debit-positive/credit-negative signed minor units. */
  readonly items: readonly ReconciliationSourceItem[];
  /** Optional source record locator; system must match the adapter descriptor. */
  readonly sourceReference: AccountingSourceReference;
}

/** Caller-implemented source connector; no network client is bundled by the Accounting Engine. */
export interface ExternalAccountingSourceAdapter {
  readonly descriptor: ExternalAccountingSourceDescriptor;
  capture(query: ExternalAccountingSourceQuery): Promise<ExternalAccountingSourceCapture>;
}

/** Normalized capture ready to be supplied to createReconciliationRun. */
export interface CapturedExternalReconciliationSource {
  readonly sourceSnapshot: ReconciliationSourceSnapshot;
  readonly sourceItems: readonly ReconciliationSourceItem[];
  readonly lineage: ExternalSourceLineage;
}

/** Read-only lineage descriptor for an external source adapter. */
export interface ExternalSourceLineage {
  readonly sourceDomain: ReconciliationSourceDomain;
  readonly adapterId: string;
  readonly adapterVersion: string;
  readonly sourceSystem: string;
  readonly sourceRevision: string;
  readonly sourceFingerprint: string;
  readonly capturedAt: AccountingInstant;
  readonly complete: boolean;
}

/** Validation output for a portable report document. */
export interface ReportDocumentValidationResult {
  readonly valid: boolean;
  readonly issues: readonly AccountingValidationIssue[];
}

/** Source snapshot kinds that can be bound to a report artifact. */
export type ReportSourceKind = ReportArtifactKind;

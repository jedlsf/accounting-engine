import type { AccountingActorReference, AccountingAuditMetadata, AccountingSourceReference } from "../common/audit.js";
import type { AccountingDate, AccountingIdentifier, AccountingInstant } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, AccountingPeriodId, LedgerBookId } from "../accounting-foundations/types.js";

/** Stable identity for one immutable generated report artifact manifest. */
export type ReportArtifactId = AccountingIdentifier<"report-artifact">;

/** Source record type that produced the external artifact. */
export type ReportArtifactKind =
  | "financial-statement-projection"
  | "disclosure-assembly"
  | "disclosure-coverage-assessment"
  | "audit-evidence-register"
  | "mis-report"
  | "reconciliation-run";

/** Supported artifact containers; bytes are stored outside the accounting core. */
export type ReportArtifactFormat = "pdf" | "xlsx" | "csv" | "json" | "xml" | "html";

/** Exact immutable source snapshot referenced by an exported artifact. */
export interface ReportArtifactSourceSnapshot {
  readonly kind: ReportArtifactKind;
  readonly id: string;
  readonly version: number;
  readonly fingerprint: string;
  readonly source: AccountingSourceReference;
}

/** Description of the renderer responsible for the exported representation. */
export interface ReportArtifactRenderer {
  readonly name: string;
  readonly version: string;
}

/** Content metadata for a file stored by an external artifact store. */
export interface ReportArtifactContent {
  readonly mediaType: string;
  readonly byteLength: number;
  /** SHA-256 digest of the stored artifact bytes, lower-case hexadecimal. */
  readonly sha256: string;
}

/** Input for creating a report-artifact manifest after an external renderer has produced bytes. */
export interface ReportArtifactInput {
  readonly id: ReportArtifactId;
  readonly version: number;
  readonly kind: ReportArtifactKind;
  readonly format: ReportArtifactFormat;
  readonly scope: {
    readonly entityId: AccountingEntityId;
    readonly bookId: LedgerBookId;
    readonly accountingBasisId: AccountingBasisId;
    readonly accountingPeriodId: AccountingPeriodId;
    readonly periodStartDateInclusive: AccountingDate;
    readonly periodEndDateExclusive: AccountingDate;
    readonly asOfDate: AccountingDate;
  };
  readonly sourceSnapshots: readonly ReportArtifactSourceSnapshot[];
  readonly renderer: ReportArtifactRenderer;
  readonly content: ReportArtifactContent;
  /** External file-store record or immutable object locator. */
  readonly storageReference: AccountingSourceReference;
  readonly generatedBy: AccountingActorReference;
  readonly generatedAt: AccountingInstant;
  readonly audit: AccountingAuditMetadata;
}

/**
 * Immutable manifest for an externally rendered report.
 *
 * This module does not render PDF/Excel/CSV content, upload bytes, or verify a
 * storage provider. It records the exact file digest, external locator, renderer,
 * and source snapshot versions for downstream verification.
 */
export type ReportArtifact = ReportArtifactInput;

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

/** Stable identifier for one immutable audit-evidence register. */
export type AuditEvidenceRegisterId = AccountingIdentifier<"audit-evidence-register">;
/** Stable identifier for one audit request within a register. */
export type AuditRequestId = AccountingIdentifier<"audit-request">;
/** Stable identifier for one externally prepared audit schedule. */
export type AuditScheduleId = AccountingIdentifier<"audit-schedule">;
/** Stable identifier for one external working-paper reference. */
export type AuditWorkingPaperId = AccountingIdentifier<"audit-working-paper">;
/** Stable identifier for one audit finding. */
export type AuditFindingId = AccountingIdentifier<"audit-finding">;
/** Stable identifier for one proposed audit adjustment. */
export type AuditAdjustmentId = AccountingIdentifier<"audit-adjustment">;
/** Stable identifier for one management response. */
export type AuditResponseId = AccountingIdentifier<"audit-response">;
/** Stable identifier for external auditor sign-off or opinion evidence. */
export type AuditorOpinionEvidenceId = AccountingIdentifier<"auditor-opinion-evidence">;

/** Bounds applied when creating one audit-evidence register. */
export const AUDIT_SUPPORT_LIMITS = Object.freeze({
  /** Maximum requests retained in a register. */
  maxRequests: 1_000,
  /** Maximum external audit-schedule references retained in a register. */
  maxSchedules: 1_000,
  /** Maximum external working-paper references retained in a register. */
  maxWorkingPapers: 5_000,
  /** Maximum findings retained in a register. */
  maxFindings: 1_000,
  /** Maximum proposed adjustments retained in a register. */
  maxAdjustments: 1_000,
  /** Maximum management responses retained in a register. */
  maxResponses: 2_000,
  /** Maximum external auditor opinion/sign-off references retained in a register. */
  maxOpinionEvidence: 100,
  /** Maximum text length for descriptions, titles, and responses. */
  maxTextLength: 32_768,
  /** Maximum title or external reference label length. */
  maxTitleLength: 256,
  /** Maximum source references attached to one finding or response. */
  maxSourceReferencesPerEntry: 50,
});

/** Workflow state recorded for an auditor request; it is caller-supplied. */
export type AuditRequestStatus = "open" | "responded" | "closed";
/** Workflow state recorded for an audit finding; it is caller-supplied. */
export type AuditFindingStatus = "open" | "responded" | "resolved" | "accepted";
/** Workflow state recorded for a proposed audit adjustment. */
export type AuditAdjustmentStatus = "proposed" | "accepted" | "rejected" | "posted";
/** Opinion category reported by the external evidence source. */
export type AuditorOpinionType = "unmodified" | "qualified" | "adverse" | "disclaimer" | "other";

/** An auditor's request and the entity's explicitly recorded workflow status. */
export interface AuditRequest {
  /** Stable request identity, unique within the register. */
  readonly id: AuditRequestId;
  /** Request identifier assigned by the external auditor or audit platform. */
  readonly externalReference: string;
  /** Caller-supplied summary of the requested evidence or action. */
  readonly description: string;
  /** External source identifying the original request record. */
  readonly source: AccountingSourceReference;
  /** Actor recorded as requesting the evidence. */
  readonly requestedBy: AccountingActorReference;
  /** Time the request was recorded. */
  readonly requestedAt: AccountingInstant;
  /** Optional caller-supplied response deadline. */
  readonly dueAt?: AccountingInstant;
  /** Caller-maintained request workflow state. */
  readonly status: AuditRequestStatus;
}

/** A pointer to an audit schedule prepared or held outside the engine. */
export interface AuditScheduleReference {
  /** Stable schedule identity, unique within the register. */
  readonly id: AuditScheduleId;
  /** Human-readable schedule title. */
  readonly title: string;
  /** Exact external schedule record, version, or snapshot reference. */
  readonly source: AccountingSourceReference;
  /** Actor recorded as preparing the schedule. */
  readonly preparedBy: AccountingActorReference;
  /** Schedule preparation timestamp. */
  readonly preparedAt: AccountingInstant;
}

/** A pointer to a working paper held by an external audit/document system. */
export interface AuditWorkingPaperReference {
  /** Stable reference identity, unique within the register. */
  readonly id: AuditWorkingPaperId;
  /** Human-readable working-paper title. */
  readonly title: string;
  /** Exact external record, version, or snapshot reference. */
  readonly source: AccountingSourceReference;
  /** Actor recorded as preparing the working paper. */
  readonly preparedBy: AccountingActorReference;
  /** Preparation timestamp. */
  readonly preparedAt: AccountingInstant;
  /** Optional reviewer identity; supplied together with reviewedAt. */
  readonly reviewedBy?: AccountingActorReference;
  /** Optional review timestamp; supplied together with reviewedBy. */
  readonly reviewedAt?: AccountingInstant;
}

/** A finding or exception recorded from an external audit workflow. */
export interface AuditFinding {
  /** Stable finding identity, unique within the register. */
  readonly id: AuditFindingId;
  /** Finding severity assigned by the caller or external auditor. */
  readonly severity: "low" | "moderate" | "high" | "critical";
  /** Caller-maintained finding workflow state. */
  readonly status: AuditFindingStatus;
  /** Finding description; the engine does not assess its validity. */
  readonly description: string;
  /** Source records supporting or identifying the finding. */
  readonly sourceReferences: readonly AccountingSourceReference[];
  /** Time the finding was recorded. */
  readonly recordedAt: AccountingInstant;
}

/** Evidence reference for an audit adjustment proposal; no journal is created. */
export interface ProposedAuditAdjustment {
  /** Stable proposed-adjustment identity, unique within the register. */
  readonly id: AuditAdjustmentId;
  /** Optional finding that motivated the proposal. */
  readonly findingId?: AuditFindingId;
  /** Caller-supplied description of the proposed treatment. */
  readonly description: string;
  /** External record containing the proposed adjustment details. */
  readonly source: AccountingSourceReference;
  /** Caller-maintained proposal workflow state. */
  readonly status: AuditAdjustmentStatus;
  /** Required external posting evidence only when status is posted. */
  readonly postingReference?: AccountingSourceReference;
}

/** Management's recorded response to an audit request, finding, or both. */
export interface AuditManagementResponse {
  /** Stable response identity, unique within the register. */
  readonly id: AuditResponseId;
  /** Related request, when the response addresses a specific request. */
  readonly requestId?: AuditRequestId;
  /** Related finding, when the response addresses a specific finding. */
  readonly findingId?: AuditFindingId;
  /** Actor recorded as providing the response. */
  readonly respondedBy: AccountingActorReference;
  /** Response timestamp. */
  readonly respondedAt: AccountingInstant;
  /** Caller-supplied response content. */
  readonly response: string;
  /** Source evidence attached to the response. */
  readonly sourceReferences: readonly AccountingSourceReference[];
}

/** External auditor sign-off or opinion evidence; attribution is not verified here. */
export interface AuditorOpinionEvidence {
  /** Stable evidence identity, unique within the register. */
  readonly id: AuditorOpinionEvidenceId;
  /** Name attributed to the external auditor in the evidence source. */
  readonly auditorName: string;
  /** Organization attributed to the external auditor in the evidence source. */
  readonly organization: string;
  /** Opinion category reported by the external evidence source. */
  readonly opinionType: AuditorOpinionType;
  /** Time attributed to the external sign-off or opinion. */
  readonly signedAt: AccountingInstant;
  /** External report or sign-off record and exact version. */
  readonly source: AccountingSourceReference;
}

/** Reporting period scope for one evidence register. */
export interface AuditEvidencePeriod {
  /** Inclusive first date of the reporting period. */
  readonly startDateInclusive: AccountingDate;
  /** Exclusive end date of the reporting period. */
  readonly endDateExclusive: AccountingDate;
}

/** Complete caller input for one detached audit-evidence register snapshot. */
export interface AuditEvidenceRegisterInput {
  /** Stable register identity. */
  readonly id: AuditEvidenceRegisterId;
  /** Positive immutable register version. */
  readonly version: number;
  /** Entity whose audit evidence is represented. */
  readonly entityId: AccountingIdentifier<"entity">;
  /** Explicit reporting period covered by the register. */
  readonly period: AuditEvidencePeriod;
  /** External report or engagement record associated with this register. */
  readonly reportReference: AccountingSourceReference;
  /** Audit requests retained in the snapshot. */
  readonly requests: readonly AuditRequest[];
  /** External audit-schedule references retained in the snapshot. */
  readonly schedules: readonly AuditScheduleReference[];
  /** External working-paper references retained in the snapshot. */
  readonly workingPapers: readonly AuditWorkingPaperReference[];
  /** Audit findings and exceptions retained in the snapshot. */
  readonly findings: readonly AuditFinding[];
  /** Proposed audit adjustments retained as external evidence references. */
  readonly proposedAdjustments: readonly ProposedAuditAdjustment[];
  /** Management responses retained in the snapshot. */
  readonly responses: readonly AuditManagementResponse[];
  /** External auditor sign-off or opinion evidence retained in the snapshot. */
  readonly opinionEvidence: readonly AuditorOpinionEvidence[];
  /** Creation provenance for this register snapshot. */
  readonly audit: AccountingAuditMetadata;
}

/** Counts of evidence records retained in the register. */
export interface AuditEvidenceRegisterSummary {
  /** Number of audit requests. */
  readonly requestCount: number;
  /** Number of audit-schedule references. */
  readonly scheduleCount: number;
  /** Number of working-paper references. */
  readonly workingPaperCount: number;
  /** Number of findings and exceptions. */
  readonly findingCount: number;
  /** Number of proposed audit adjustments. */
  readonly proposedAdjustmentCount: number;
  /** Number of management responses. */
  readonly responseCount: number;
  /** Number of external auditor opinion/sign-off references. */
  readonly opinionEvidenceCount: number;
}

/** Immutable audit-evidence snapshot; it does not establish assurance or compliance. */
export interface AuditEvidenceRegister {
  /** Stable register identity. */
  readonly id: AuditEvidenceRegisterId;
  /** Positive immutable register version. */
  readonly version: number;
  /** Entity whose audit evidence is represented. */
  readonly entityId: AccountingIdentifier<"entity">;
  /** Explicit reporting period covered by the register. */
  readonly period: AuditEvidencePeriod;
  /** External report or engagement record associated with this register. */
  readonly reportReference: AccountingSourceReference;
  /** Detached, immutable audit requests. */
  readonly requests: readonly AuditRequest[];
  /** Detached, immutable audit-schedule references. */
  readonly schedules: readonly AuditScheduleReference[];
  /** Detached, immutable working-paper references. */
  readonly workingPapers: readonly AuditWorkingPaperReference[];
  /** Detached, immutable findings and exceptions. */
  readonly findings: readonly AuditFinding[];
  /** Detached, immutable proposed adjustment references. */
  readonly proposedAdjustments: readonly ProposedAuditAdjustment[];
  /** Detached, immutable management responses. */
  readonly responses: readonly AuditManagementResponse[];
  /** Detached, immutable external auditor opinion/sign-off references. */
  readonly opinionEvidence: readonly AuditorOpinionEvidence[];
  /** Deterministic counts of retained evidence records. */
  readonly summary: AuditEvidenceRegisterSummary;
  /** Assurance is not assessed or certified by this register. */
  readonly assuranceAssessment: "not-assessed";
  /** Immutable register creation provenance. */
  readonly audit: AccountingAuditMetadata;
}

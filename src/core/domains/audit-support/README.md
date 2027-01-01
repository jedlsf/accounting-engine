# Audit Support

> Status: Immutable evidence-register foundation implemented. External evidence authenticity, audit execution, and independent assurance remain outside this module.

## Ownership

Audit Support organizes caller-supplied audit requests, working-paper references, findings and exceptions, proposed adjustment references, management responses, and external auditor opinion/sign-off references. It preserves scope, source lineage, workflow labels, and creation provenance in a detached immutable snapshot.

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported.

## Public API

- `AuditEvidenceRegisterInput` and `AuditEvidenceRegister`
- `AuditRequest`, `AuditScheduleReference`, `AuditWorkingPaperReference`, `AuditFinding`, and `ProposedAuditAdjustment`
- `AuditManagementResponse` and `AuditorOpinionEvidence`
- `createAuditEvidenceRegister(input)`
- `validateAuditEvidenceRegisterInput(input)`
- `AUDIT_SUPPORT_LIMITS` and `AuditSupportValidationError`

## Evidence and workflow rules

- A register requires an entity, explicit half-open reporting period, external report reference, and creation audit metadata.
- Every external item retains a source-system record identifier and optional source version. Responses and proposed adjustments link to requests and findings by register-local IDs.
- Workflow statuses, severity, opinion category, preparer, reviewer, auditor name, organization, and signed time are caller-supplied statements; the module does not independently verify them.
- An adjustment marked posted requires an external posting reference. This module never creates or changes a journal.
- A reviewer identity and timestamp for working papers must be supplied together.
- Evidence collection sizes and free-text lengths are bounded by `AUDIT_SUPPORT_LIMITS`.
- `assuranceAssessment` is always `not-assessed`. The presence of an attributed opinion record does not establish auditor identity, independence, report authenticity, audit scope, or assurance.

## Non-goals

This module does not perform audit procedures, calculate materiality, assess control effectiveness, determine accounting treatment, approve or post proposed adjustments, authenticate evidence, verify auditor credentials, generate working papers, or state that financial statements are audited. Professional review and any independent auditor opinion remain external evidence. Evidence registers can be persisted through `store.reporting.auditEvidenceRegisters`. The default snapshot repository is isolated, process-local in-memory; durable storage, authorization/access controls, retention and audit-log guarantees require an implemented and tested provider integration.

## Related domains

- Financial Reporting supplies statement projections and report references.
- Notes and Disclosures supplies structured disclosure assemblies.
- The Phase E reporting repository stores immutable audit-register versions in memory by default. Durable provider persistence remains open.

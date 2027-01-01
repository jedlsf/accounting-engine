# Notes and Disclosures

> **Status:** Structured assembly and a separate caller-maintained disclosure coverage assessment are implemented. Official authority catalogues, framework applicability, complete statutory disclosure generation and professional-review evidence remain separate work.

## Ownership

Notes and Disclosures owns structured assembly of caller-supplied disclosure sections against one selected Financial Reporting projection column. It consumes existing FinancialStatementNote metadata, statement-line identities, policy snapshots, Trial Balance provenance and exact framework/basis selection. It does not own financial-statement calculation, accounting policy interpretation, or the authoritative operational/legal source records.

Financial Reporting remains the source of the four statement projections and note metadata. Notes and Disclosures depends on Financial Reporting; Financial Reporting does not depend on this module.

## Public API

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported.

- DisclosureAssemblyInput, DisclosureAssembly, DisclosureAssemblyId, DisclosureAssemblyStatus
- DisclosureNoteInput, DisclosureNote
- DisclosureSection and the calculated-schedule, externally-supplied, professional-judgment and unsupported variants
- DisclosureMeasurement and DisclosureMeasurementValue
- DisclosureReportSnapshot, DisclosureAssemblySummary
- createDisclosureAssembly(input)
- validateDisclosureAssemblyInput(input)
- DisclosureValidationError
- NOTES_AND_DISCLOSURES_LIMITS

## Section kinds and state

- **Calculated schedule:** stores caller-prepared measurements, a declared method/version and source references. The module does not calculate the schedule.
- **Externally supplied:** stores caller-provided content and an explicit source record/version. The module does not verify factual truth.
- **Professional judgment:** stores preparer identity/time, narrative and evidence. Reviewer identity/time are an optional pair; an unreviewed judgment places the assembly in requires-review.
- **Unsupported:** stores a reason and the caller's required/optional flag. A required unsupported section places the assembly in incomplete.

An assembly without required unsupported sections or pending judgment reviews has status assembled. This status describes assembly workflow only. Every assembly retains `coverageAssessment: not-assessed`; the separate `assessDisclosureCoverage` function evaluates an exact caller-maintained requirement set. Its `complete` result means all required entries in that supplied set passed, not that all legal/framework disclosures have been identified or met.

## Disclosure coverage assessment

Provide a versioned requirement set with the exact selected framework profile and accounting-basis versions, jurisdiction, entity class, effective window, authority source/version, catalogue revision, reviewer identity/time, and exact note number/required section kinds. The assessor validates those fields against one disclosure assembly and report as-of date, then reports missing notes/sections, unsupported sections, optional omissions, and unreviewed professional judgments.

The SDK does not retrieve or authenticate the authority, determine legal applicability, decide that the catalogue is complete, or certify PFRS/IFRS/regulatory compliance. The owner of the requirement set remains responsible for source research, amendments, applicability, maintenance and qualified review.

## Source and snapshot rules

Each assembly receives a complete FinancialStatementProjection and a zero-based column index. The mapping-set ID/version and common entity/book/basis/currency/stage provenance are derived from that projection, preventing callers from pairing a column with an unrelated mapping-set identity. Every Financial Reporting note in that column must be included exactly once, with at least one section. Note and section line references must resolve to statement lines in that column; policy references must resolve to its selected policy snapshots. Calculated measurements, external facts and professional judgments retain source/evidence references.

Currency-bearing measurements use MajikMoney and must match the report column's functional currency. The factory clones and freezes MajikMoney values separately from plain-data snapshots. Inputs are bounded by NOTES_AND_DISCLOSURES_LIMITS.

## Non-goals and limitations

This module does not:
- Determine which disclosures are required by PFRS, IFRS, US GAAP, IPSAS, a regulator, or an industry pack.
- Calculate accounting schedules, choose recognition/measurement methods, or create journals.
- Invent missing facts or professional judgments.
- Generate complete statutory note prose, certify disclosure completeness, render PDF/XBRL/spreadsheets, or submit filings.
- Create audit requests, issue an auditor opinion, or represent a report as independently audited.
- Authenticate authority, source data, reviewer credentials, or legal completeness.
- Persist assemblies; storage is exposed through `store.reporting.disclosureAssemblies` and `store.reporting.disclosureAssessments`, but the default repositories are process-local in-memory and non-durable.

Framework profiles in the current Framework Support catalogue remain metadata-only. The coverage assessor can evaluate a separately curated caller-owned requirement set; source-backed applicability rules and authoritative catalogues must still be implemented and reviewed before standards-specific coverage claims.

## Related domains

- Financial Reporting provides the complete statement projection, selected comparative column, source metadata, note links and policy snapshots.
- Financial Accounting provides approved policy-reference snapshots; this module does not interpret their requirements.
- Framework Support provides the selected framework/basis metadata snapshot; it does not determine disclosure applicability.
- Audit Support can retain references to immutable disclosure assemblies as evidence, but it does not implement an audit workflow.

## Agent routing

Use Notes and Disclosures when assembling structured note content, schedule measurements, external facts, preparer judgments, unsupported items, or source-linked cross-references. Use Financial Reporting for statement mappings/projections. Use Framework Support only for framework profile selection metadata. Do not claim disclosure completeness without a separately implemented, authoritative and professionally reviewed applicability catalogue.

# Reporting, Audit Support and Reconciliation Architecture

> **Status:** Wave E runtime foundations are implemented in this PR. Framework/industry source catalogues, non-built-in external integrations, durable-provider guarantees, report rendering/storage, and independent assurance remain separate requirements.

## Reporting capability matrix

| Deliverable | Owning capability | Current state and boundary |
|---|---|---|
| Trial Balance | Trial Balance | Implemented: unadjusted, adjusted and post-closing projections with account-level opening, movement, ending and balance status. Package and consumer verification remain separate gates. |
| Balance Sheet | Financial Reporting | Implemented as the Statement of Financial Position using explicit chart-version mappings and ending Trial Balance balances. Framework-specific treatments/presentation remain pack work. |
| Cash Flow Statement | Financial Reporting | Implemented as a projection using explicit source-classified operating/investing/financing movements and mapped opening/closing cash. Automatic direct/indirect reconstruction is not implemented. |
| Profit and Loss Account | Financial Reporting | Implemented as the Income Statement using explicit account mappings and current-period Trial Balance movements. |
| Audited Balance Sheet | Financial Reporting + Audit Support evidence references | Financial reports and evidence registers can support audit preparation. An independent auditor's opinion, certification or sign-off is external evidence; the SDK must not self-certify a report as audited. |
| Statement of Changes in Equity | Financial Reporting | Implemented as a generic mapped statement using explicit opening, movement and ending account mappings. The SDK does not synthesize equity journals or infer owner/reserve/OCI events. |
| Notes to Accounts | Structured assembly + explicit coverage assessment | Notes and Disclosures assembles caller-supplied sections and can assess them against an exact, reviewed, caller-maintained requirement set. This is coverage against that set, not an authoritative or legally certified completeness determination. |
| Budget Report | Budget Engine + consuming application | Budget Engine owns budget records, calculations, commitments, forecasts and budget-versus-actual. Accounting Engine supplies posted actuals and accounting context only. |
| MIS Report | MIS Reporting + Accounting Actuals | Implemented composition of one complete, revision-pinned actuals snapshot with explicitly sourced external series. Operational source adapters/calculations and budget/forecast ownership remain external. Immutable compositions can be stored through the Wave E reporting snapshot repository. |
| Reconciliation Statement | Unified Reconciliation | Implemented foundation compares normalized source positions/movements with verified Accounting Actuals, retaining exact variances, optional explicit line matches, exceptions, and source revisions. Built-in normalizers cover Bank/Cash, AR/AP, subledger controls, fixed assets, inventory and Trial Balance; external payroll/tax/intercompany/provider integrations remain separate. |

## Financial reporting

Financial Reporting owns financial-statement projection and presentation inputs. It consumes a complete Trial Balance, resolved accounting context, chart version, explicit account mappings, explicit cash-flow movement sources, approved policy references and a framework-selection snapshot.

The four existing statement families are:

- Statement of Financial Position.
- Income Statement.
- Cash Flow Statement.
- Statement of Changes in Equity.

The output must preserve mapping version, period/context, book, entity, functional currency, Trial Balance stage, framework/basis versions, source lineages and reconciliation outcomes. Account presentation, cash-flow category, equity movement, disclosure applicability and recognition/measurement must not be guessed from account names or normal balances.

Comparative output must retain each period's exact historical selection and chart mappings. Financial statements must not be built from incomplete/filtered Trial Balances.

## Notes and Disclosures

The Notes and Disclosures module assembles caller-supplied calculated schedules, externally supplied facts, professional judgments, and unsupported items against one exact Financial Reporting column. It preserves the selected mapping-set, statement-line references, policy snapshots, framework/basis versions, source evidence and preparer/reviewer state.

The new disclosure coverage assessment consumes a versioned `DisclosureRequirementSet` maintained by the caller. That set explicitly records the selected framework-profile and accounting-basis IDs/versions, jurisdiction, entity class, effective-date window, authority-source record/version, catalogue revision, reviewer and exact note/section requirements. The assessment rejects mismatched report scope and reports missing notes/sections, unsupported sections, and pending professional-judgment review.

This feature deliberately assesses only the caller-maintained set. The SDK does not fetch or authenticate authoritative material, determine legal applicability, research whether the requirement set is exhaustive, interpret PFRS/IFRS, or certify statutory completeness. An assessment marked `complete` means all required entries in that exact supplied set passed—not that every applicable disclosure under law has been identified.

The original assembly's `coverageAssessment` remains `not-assessed`; a coverage assessment is a separate immutable versioned record. Assemblies and assessments can be stored through `store.reporting.disclosureAssemblies` and `store.reporting.disclosureAssessments`. The default repository is process-local in-memory.

## Audit Support

Audit Support provides immutable, scoped evidence-register snapshots for audit requests, working-paper/schedule references, findings, proposed adjustment references, management responses, and externally attributed auditor opinion/sign-off references. It validates source links, register-local cross-references, bounded records and reporting-period scope.

The register does not authenticate evidence or auditor credentials, evaluate independence, perform audit procedures, calculate materiality, post proposed adjustments, or determine audit scope. Its assurance assessment remains `not-assessed`. A stored external opinion reference does not prove that independent audit work occurred or that a report is audited.

Evidence registers can be persisted through `store.reporting.auditEvidenceRegisters`. The default snapshot repository is isolated, process-local in-memory; durable storage, authorization/access controls, retention and audit-log guarantees require an implemented and tested provider/application integration.

## Reconciliation Framework

Unified Reconciliation is implemented as a deterministic comparison workflow over:
1. a caller-supplied, versioned source snapshot with source revision, fingerprint, capture time and completeness declaration; and
2. a complete, reconciled `AccountingActualsSnapshot` returned by `readAccountingActuals`.

The Accounting Actuals snapshot must match the exact entity, book, accounting basis, period, date range, as-of date and functional currency. The run retains both journal-history and General Ledger projection revisions/fingerprint, along with the source snapshot version.

The first-party source normalizers currently cover:
- **Bank/Cash:** statement inflows are debit-positive and outflows credit-negative; callers choose transaction date or value date.
- **AR/AP:** open receivable items are debit-positive and payable items credit-negative.
- **Subledger control balances:** exact signed minor-unit aggregate and source references are retained.
- **Inventory:** carrying value is mapped to its explicit inventory control account.
- **Fixed assets:** gross cost and accumulated depreciation are mapped to their respective control accounts using one selected schedule version.
- **Trial Balance:** account-level ending positions can be normalized as a source snapshot.
- **Financial Reporting:** account-backed statement lines are recomputed against the exact Trial Balance and mapping-set version. Caller-supplied/external lines remain unassessed.

Account/currency totals use signed minor-unit integers and exact `BigInt` comparisons. Line matching is optional and only uses a caller-supplied identical matching reference. A match is accepted only when the account, currency, signed amount and accounting date also agree. Duplicate references, missing counterparts, ambiguous matches and value mismatches remain explicit exceptions. No fuzzy matching, automatic tolerance, currency conversion, source mutation, forced balance or balancing journal is produced.

The current in-package normalizers do not connect to external bank APIs, Payroll, Tax Engine, intercompany systems, regulator portals, or suspense/clearing source systems. Those need explicit opt-in adapters and source-specific conformance work. A reconciled account total or an exact match is not proof of source authenticity or complete extraction; the source completeness flag and fingerprint remain caller-provided evidence.

Runs can be stored through `store.reporting.reconciliationRuns`. The default implementation is process-local in-memory; it is not a durable reconciliation database.

## MIS and management reporting

Management Accounting, Cost Accounting and Project Accounting provide bounded, ledger-derived actual views. MIS Reporting composes a complete, revision-pinned Accounting Actuals snapshot with caller-supplied external series. Each series and metric preserves its owner, source revision, source references and kind; metric dates must lie within the actuals period. External inputs may include approved operational measures such as sales, production, headcount, service delivery, customer activity and other KPIs.

The composition supports financial actuals and external operational metrics, budgets, commitments, forecasts and scenarios as distinct series. It does not adapt external systems, calculate operational source values, calculate budgets/forecasts, convert currency, or make recommendations. Money metrics use MajikMoney in the actuals functional currency; quantities require explicit units. Immutable reports can be stored through `store.reporting.misReports`.

Budget data and budget-versus-actual calculations are consumed from Budget Engine; they are not implemented as Accounting Engine budget modules.

## Report artifact and export requirements

The Wave E `report-artifacts` module implements an immutable manifest for an externally rendered report. It binds:
- entity/book/basis/period/as-of scope;
- exact source snapshot kind, identity, version, fingerprint and source reference;
- renderer name and version;
- output format, MIME type, byte length and caller-supplied SHA-256 digest;
- external storage record/version; and
- generation actor/time and creation provenance.

A caller must render the statement/disclosure/audit/MIS/reconciliation output and store the bytes in an external file/object store before creating the manifest. The SDK validates digest shape and metadata but does not read the file, compute/verify the digest, render PDF/XLSX/CSV/XBRL, upload bytes, manage credentials, implement retention/legal hold, or submit regulatory filings. Artifact manifests are stored through `store.reporting.reportArtifacts`; the default repository is in-memory and process-local.

The underlying report file and its source references require the same sensitivity controls as the accounting data. Durable object retention, access control, backup/restore and deletion restrictions remain consuming-organization/provider responsibilities.

## Adapter packaging boundary

First-party adapters used by supported Accounting Engine domains are part of this repository and npm package. Place them with their owning domain or under a focused in-package integration/reporting module and expose explicit opt-in subpaths. Do not create separate official first-party adapter repositories or npm packages by default. Optional source/provider SDKs must not become mandatory dependencies of the root package. Custom consumer-owned adapters remain supported through the public ports.

## Release gates

Every report type needs sample fixtures, adversarial and boundary tests, source-lineage tests, reconciliation examples, packed-consumer tests where public, and qualified professional review before standards or regulatory coverage claims. Unsupported scope must be explicit.

# Reporting, Audit Support and Reconciliation Architecture

> **Status:** Approved architecture. Implemented foundations are separated from planned completeness and assurance work; see the status statements below.

## Reporting capability matrix

| Deliverable | Owning capability | Current state and boundary |
|---|---|---|
| Trial Balance | Trial Balance | Implemented: unadjusted, adjusted and post-closing projections with account-level opening, movement, ending and balance status. Package and consumer verification remain separate gates. |
| Balance Sheet | Financial Reporting | Implemented as the Statement of Financial Position using explicit chart-version mappings and ending Trial Balance balances. Framework-specific treatments/presentation remain pack work. |
| Cash Flow Statement | Financial Reporting | Implemented as a projection using explicit source-classified operating/investing/financing movements and mapped opening/closing cash. Automatic direct/indirect reconstruction is not implemented. |
| Profit and Loss Account | Financial Reporting | Implemented as the Income Statement using explicit account mappings and current-period Trial Balance movements. |
| Audited Balance Sheet | Financial Reporting + Audit Support evidence references | Financial reports and evidence registers can support audit preparation. An independent auditor's opinion, certification or sign-off is external evidence; the SDK must not self-certify a report as audited. |
| Statement of Changes in Equity | Financial Reporting | Implemented as a generic mapped statement using explicit opening, movement and ending account mappings. The SDK does not synthesize equity journals or infer owner/reserve/OCI events. |
| Notes to Accounts | Structured assembly foundation | FinancialStatementNote remains the metadata/source contract; Notes and Disclosures assembles four explicit caller-supplied section kinds and preserves line/policy/source references. Framework-specific required-note applicability and completeness are not assessed. |
| Budget Report | Budget Engine + consuming application | Budget Engine owns budget records, calculations, commitments, forecasts and budget-versus-actual. Accounting Engine supplies posted actuals and accounting context only. |
| MIS Report | MIS Reporting + Accounting Actuals | Implemented composition foundation: one complete, revision-pinned actuals snapshot plus explicitly sourced operational KPI, budget, commitment, forecast and scenario series. Operational source adapters and calculations remain separate implementation work; first-party adapters for supported accounting domains will ship as in-package opt-in modules. Budget/forecast values remain externally owned. |
| Reconciliation Statement | Existing reconciliation primitives + planned Reconciliation Framework | Existing subledger-to-GL exact reconciliation, bank statement candidate matching and financial-statement equations are bounded capabilities. A unified statement/workflow across accounting domains is planned. |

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

The Notes and Disclosures module provides an initial structured assembly layer for caller-supplied content against an existing report column. Each section is explicitly a calculated schedule, externally supplied fact, professional judgment or unsupported item. The module preserves exact report, policy, line and evidence links and exposes assembly/review state.

Framework-pack applicability, required-note catalogues and complete framework-aware disclosure generation remain planned. Candidate topics include accounting policies, property and equipment, inventory, receivables, payables, revenue, leases, financial instruments, related parties, taxation, equity, contingencies and subsequent events. No topic is automatically treated as applicable or complete.

Every disclosure must identify whether it is:
- Calculated from verified accounting facts.
- Populated from an explicitly supplied operational/legal source.
- A required narrative or judgment that needs a qualified preparer/reviewer.
- Not supported by the selected pack.

The existing `FinancialStatementNote` contract is metadata/source linkage only; it is not a complete notes generator.

## Audit Support

Audit Support implements an immutable, scoped evidence-register foundation for audit requests, working-paper and schedule references, findings, proposed adjustment references, management responses, and externally attributed auditor opinion/sign-off evidence. It validates source links, register-local cross-references, record bounds, and the explicit reporting period.

The register does not authenticate evidence or auditor credentials, evaluate independence, perform audit procedures, calculate materiality, post proposed adjustments, or determine the audit scope. Its assurance assessment is always `not-assessed`.

Provider persistence, authorization/access controls, report-artifact fingerprints, and workflow transitions remain planned.

A prepared or reconciled statement is not an audited statement. A stored external opinion reference alone does not prove that independent audit work occurred or that a report is audited.

## Reconciliation Framework

A planned unified Reconciliation Framework should build on existing primitives and support, as applicable:

- Bank-to-cash/GL reconciliation.
- AR/AP subledger-to-control-account reconciliation.
- Inventory-to-GL reconciliation.
- Fixed-asset-to-GL reconciliation.
- Payroll-to-GL reconciliation through an external payroll integration.
- Tax result-to-GL reconciliation through the Tax Engine integration.
- Intercompany reciprocal balance confirmation/reconciliation.
- Suspense and clearing-account reconciliation.
- Trial Balance and financial-statement equations.
- Opening-balance and migration reconciliation.

A reconciliation result should include exact scope, source system and version, as-of date, expected and observed values, variance, matched/unmatched items, tolerances where policy permits, exceptions, evidence, resolution history, actor/approval history and final status.

Matching suggestions may assist a user, but candidate selection, tolerance approval and posting adjustments must be explicit. Reconciliation must not silently rewrite source data or post a balancing journal.

## MIS and management reporting

Management Accounting, Cost Accounting and Project Accounting provide bounded, ledger-derived actual views. MIS Reporting composes a complete, revision-pinned Accounting Actuals snapshot with caller-supplied external series. Each series and metric preserves its owner, source revision, source references and kind; metric dates must lie within the actuals period. External inputs may include approved operational measures such as sales, production, headcount, service delivery, customer activity and other KPIs.

The composition supports financial actuals and external operational metrics, budgets, commitments, forecasts and scenarios as distinct series. It does not adapt external systems, calculate a management-center projection, calculate budget/forecast values, convert currency, or make recommendations. Money metrics use MajikMoney in the actuals functional currency; quantities require explicit units.

Budget data and budget-versus-actual calculations are consumed from Budget Engine; they are not implemented as Accounting Engine budget modules.

## Report artifact and export requirements

Future report artifacts should be reproducible and immutable, preserving:
- Entity, jurisdiction(s), ledger book, accounting basis and period.
- Chart, mapping, framework-pack, regulatory-overlay and policy versions.
- Trial Balance stage and completeness checks.
- Source references, posting/projection revisions and calculation inputs.
- Generated timestamp, preparer, reviewer and artifact fingerprint.
- Reconciliation outcomes and disclosed limitations.
- External submission, auditor or regulator evidence, when supplied.

PDF, spreadsheet, XBRL, regulator-specific or other serializers should live in reporting adapters or separately versioned format packages. Core report models must not require a specific renderer or filing portal.

Retention periods, legal holds, deletion restrictions, and permitted export destinations must be selected by the consuming organization under its applicable legal and contractual obligations; the core does not select a retention rule. A provider or report-artifact service should preserve immutable source snapshots and serializer versions, enforce access controls, document backup/restore procedures, and exercise recovery tests before production use. Exported files and their source references require the same sensitivity controls as the underlying accounting data.

The package does not currently implement a report-artifact repository, PDF/spreadsheet/XBRL serializer, retention scheduler, or backup/restore service. The requirements above are integration guidance, not evidence that an artifact or provider is durable or compliant.

## Adapter packaging boundary

First-party adapters used by supported Accounting Engine domains are part of this repository and npm package. Place them with their owning domain or under a focused in-package integration/reporting module and expose explicit opt-in subpaths. Do not create separate official first-party adapter repositories or npm packages by default. Optional source/provider SDKs must not become mandatory dependencies of the root package. Custom consumer-owned adapters remain supported through the public ports.

## Release gates

Every report type needs sample fixtures, adversarial and boundary tests, source-lineage tests, reconciliation examples, packed-consumer tests where public, and qualified professional review before standards or regulatory coverage claims. Unsupported scope must be explicit.

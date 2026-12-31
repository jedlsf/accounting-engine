# Accounting Domain Map

This document is the domain-routing index for Accounting Engine. It defines what the package owns, how accounting domains relate, which industries and workflows benefit, and where to start when a task crosses boundaries.

The map is both a domain-routing index and a status-aware architecture reference, not a claim that every planned domain is implemented. Waves A–C and the PR #30 Wave B/F framework-jurisdiction overlay foundation are merged. PR #31 merged the first bounded public Wave D specialist domain, Foreign Currency Accounting. PR #32 proposes the second public domain, Lease Accounting, with final verification and merge pending. Remaining specialist prototypes are internal. Wave E SDK foundations include Notes and Disclosures/caller-set coverage assessment, Audit Support, Accounting Actuals, MIS, unified Reconciliation, first-party normalizers, report-artifact manifests, and in-memory reporting snapshots. Official source catalogues, non-built-in integrations, durable providers, rendering/storage, and qualified professional review remain separate gates. Wave F has effective-dated jurisdiction/relationship, exact-version pack-manifest, and actuals-reader foundations. Per-domain status and limitations are governed by the roadmap and each domain README.

## Domain selection principles

1. Choose the domain by the business capability and record ownership, not merely because a formula appears in the workflow.
2. Reuse QuantiFi for deterministic calculations and MajikMoney for currency-bearing values.
3. Keep peer finance-engine capabilities independent. Accounting may record their validated accounting effects without taking over their source-of-truth domain.
4. Apply accounting framework and jurisdiction rules only when an explicit framework profile and effective date are selected.
5. Do not treat estimates, quotes, forecasts, or catalogue definitions as actual transactions.

## Core accounting domain map

| Domain | What it owns | Industry and workflow fit | Best starting point |
|---|---|---|---|
| Accounting Foundations | Legal entity references, books, accounting basis, currency context, fiscal calendars, accounting periods, dimensions, policy references, and common accounting metadata. | Every business and public organization. | Start here when configuring the accounting context before records or postings can be created. |
| Chart of Accounts | Account codes, names, types, hierarchy, normal balances, posting controls, and mapping relationships. | Small businesses through multi-entity groups, nonprofits, government, and regulated entities. | Start here when designing or validating the ledger structure. |
| Journal Accounting | General journals, adjusting journals, recurring journals, opening entries, reversing entries, journal validation, review, approval, and posting lifecycle. | Bookkeeping, financial close, controllers, shared service centers, and ERP integrations. | Start here when a source transaction or accountant action needs to become a controlled journal. |
| General Ledger | Posted journal lines, account activity, balances, posting batches, period/account dimensions, and append-only posting history. | Every accounting entity. | Start here for posted accounting facts and account balance queries. |
| Trial Balance | Unadjusted, adjusted, post-closing, comparative, and dimension-specific trial balances. | Bookkeeping, audit preparation, period close, and financial statement preparation. | Start here when validating ledger completeness and debit/credit equality. |
| Persistence Adapter | Current contracts cover journal, General Ledger and period-control repositories; the target architecture extends persistence to every supported accounting aggregate and report/evidence record. | Every consumer selecting in-memory, browser, embedded, hosted, or enterprise database persistence. | Start here when constructing an `AccountingStore`, injecting a storage provider, or implementing a persistence adapter. Provider conformance and durable transaction guarantees are separate requirements. |
| Accounting Periods and Close | Versioned operational period controls, normal/adjustment cutoffs, soft/hard close, reasoned reopen, journal-scoped adjustment permissions, late-entry provenance, close checklist/evidence/approvals, and recurring schedule occurrences. | Monthly, quarterly, annual, and statutory close across businesses and multi-book organizations. | Start here for period lifecycle, cutoff enforcement, period-scoped adjustments, close readiness, and reopen workflows. Journal Accounting owns journal facts; Persistence enforces the period gate atomically. |
| Financial Accounting | Caller-supplied effective-dated recognition/measurement policy references, approval events, source lineage, and exact-scope resolution. Does not determine or calculate the accounting treatment. | Corporations, partnerships, SMEs, and other entities maintaining policy references for financial accounting judgements. | Start here when storing or resolving an approved policy reference for an exact entity/book/basis/subject/date scope. |
| Financial Reporting | Explicit chart-version account mappings, statement of financial position, income statement, cash-flow statement, changes in equity, comparative columns, per-period framework/basis version snapshots, note metadata, source lineage, and exact reconciliations. | Financial reporting preparation, audit support, lender/owner reporting, and multi-period analysis. | Start here when projecting statements from complete Trial Balances, explicit source-classified cash movements, and a resolved framework selection for each period. Framework treatment and disclosure rules remain separate. |
| Notes and Disclosures | Structured, source-linked sections for caller-supplied calculated schedules, external facts, professional judgments and unsupported items; preserves report, policy and statement-line references. | Financial statement preparation and statutory/management reporting. | Start here to assemble note sections against an existing Financial Reporting column; framework-pack applicability and complete disclosure coverage remain unassessed. |
| Audit Support | Immutable, scoped evidence registers for audit requests, schedules, working papers, findings, proposed adjustment references, management responses, and externally attributed auditor opinion/sign-off evidence. | Audit preparation and financial statement assurance workflows. | Start here to organize source-linked evidence; authenticity, independence, and assurance remain unverified and external. |
| Reconciliation Framework (planned) | Unified bank, subledger, asset, inventory, payroll/tax-integration, intercompany, suspense, opening-balance and statement reconciliation workflows. | Period close, financial control, audit preparation and multi-entity operations. | Start here for matched/unmatched records, variances, exception resolution and evidence; current modules expose bounded primitives. |
| MIS Reporting | Source-linked composition of complete Accounting Actuals with external operational KPI and planning series. | CFO, controller, departmental and executive reporting. | Start here to distinguish revision-pinned actuals from caller-supplied operational, budget, commitment, forecast and scenario values; external calculations/adapters remain downstream. |
| Accounting Actuals | Complete, provenance-preserving posted actuals with book/entity/basis/period/stage/account/dimension/currency and completeness metadata; the reader verifies journal-to-ledger completeness under stable revisions. | Budget Engine and other downstream consumers. | Use the public `accounting-actuals` reader for a complete posted snapshot; downstream engines consume it without callbacks into Accounting Engine. Durable-provider guarantees remain the provider's responsibility. |
| Jurisdiction and Accounting Packs | Effective-dated jurisdiction hierarchy and multi-valued subject relationships; exact-version framework/adoption, regulator, recordkeeping, industry, and export manifests. | Multi-jurisdiction entities, framework-aware reporting, regulator integrations, and versioned specialist packs. | Use `jurisdiction-and-packs` to resolve exact jurisdiction paths and select a metadata manifest; applicability and accounting treatment remain caller/professional decisions. |
| Framework Support | Immutable, versioned metadata profiles and explicit selection for Full PFRS, PFRS for SMEs, PFRS for SEs, and global IFRS; jurisdiction, reporting dates, early-application posture, source attestations, and basis snapshots. | Philippine entities selecting financial reporting bases and applications retaining an international reference framework. | Start here when selecting and preserving an exact framework profile/version for a reporting period. Use a separately implemented professional-reviewed pack for accounting rules; do not infer compliance from profile metadata. |
| Management Accounting | Cost centers, profit centers, responsibility centers, segment dimensions, internal performance views, and management reports. | Manufacturing, retail, services, SaaS, distribution, and group operations. | Start here for internal decision-making and accountability rather than external statements. |
| Cost Accounting | Accounting-side cost classifications, cost-center postings, work-in-process and finished-goods ledger treatment, standard/actual cost variances, and cost-of-sales reporting. | Manufacturing, project delivery, logistics, services, and inventory businesses. | Start here for accounting records and reporting of cost. Use the independent Costing Engine for enterprise cost pools, allocation models, and drivers. |
| Accounts Receivable | Customer control accounts, receivable subledger balances, aging, receipts allocation, credit notes, write-offs, and reconciliation with the GL. | Commerce, wholesale, services, SaaS, property, and B2B. | Start here for accounting-side customer balance control. Invoice and customer lifecycle ownership remains external. |
| Accounts Payable | Supplier control accounts, payable subledger balances, aging, payment allocation, debit memos, accruals, and GL reconciliation. | All entities with supplier or contractor obligations. | Start here for accounting-side supplier balance control. Procurement and payment execution remain external. |
| Fixed Asset Accounting | Accounting asset register references, capitalization, depreciation schedules, disposals, impairment postings, revaluation adjustments, and roll-forward schedules. | Asset-intensive operations, property, manufacturing, utilities, and public-sector agencies. | Start here for asset accounting history and periodic postings; reuse QuantiFi for matching depreciation calculations. |
| Inventory Accounting | Inventory control accounts, valuation layers/snapshots, count adjustments, inventory issue postings, shrinkage, and cost-of-goods-sold accounting. | Retail, distribution, manufacturing, food, and trading. | Start here for ledger-side inventory measurement and postings; inventory quantity ownership stays in inventory systems. |
| Revenue Recognition | Contract/source references, deferred revenue balances, recognition schedules, performance-obligation accounting metadata, and revenue journals. | SaaS, subscriptions, construction, services, licensing, and long-term contracts. | Start here for recognition accounting after contract facts and policy choices are supplied. |
| Expense Accounting | Expense classifications, prepaid balances, accrual schedules, amortization, expense allocations, and adjustments. | All business and public organizations. | Start here when managing the accounting lifecycle of expenses and deferrals. |
| Cash and Bank Accounting | Cash books, bank control accounts, cash classifications, bank statement imports, matching, reconciliation status, and unreconciled-item workflows. | All entities with bank and cash activity. | Start here for accounting-side reconciliation. Bank connection credentials and cash transfer execution remain adapters. |
| Foreign Currency Accounting | Foreign-currency transaction references, functional-currency remeasurement, exchange differences, translation adjustments, and reporting currency views. | Import/export, multinational groups, banks, and entities with foreign operations. | Start here when currency differences affect accounting records; rates and conventions must be explicit. |
| Lease Accounting | Lease contract references, right-of-use asset and liability schedules, modifications, interest/depreciation postings, and disclosures metadata. | Property, transport, retail, office, and equipment-heavy organizations. | Start here for lease accounting after contract terms and selected framework requirements are provided. |
| Tax Accounting | Current/deferred tax accounting balances, tax reconciliation, tax-related journals, and financial statement tax presentation. | Corporate tax accounting, audit, and statutory financial reporting. | Start here for accounting effects of an explicit tax result. Use the independent Tax Engine for tax rules and calculations. |
| Intercompany Accounting | Due-to/due-from balances, intercompany transaction references, confirmations, settlement matching, and elimination preparation. | Multi-entity groups and shared service centers. | Start here for intercompany ledger balances and reconciliation. |
| Consolidation Accounting | Group hierarchy references, consolidation scopes, translation adjustments, elimination entries, non-controlling interest accounting metadata, and consolidated statements. | Holding companies, subsidiaries, multinational and multi-entity groups. | Start here for group reporting and consolidation workflows. |
| Project Accounting | Project dimensions, project ledger balances, project cost/revenue postings, work-in-progress, capitalization, and project profitability views. | Construction, consulting, engineering, grants, and product development. | Start here when project activity requires its own accounting dimensions and financial view. |
| Fund Accounting | Fund restrictions, fund-level balances, source/use tracking, release conditions, and fund statements. | Charities, foundations, educational bodies, grants, and public organizations. | Start here when funds must remain separately accountable. |
| Nonprofit Accounting | Donation and grant accounting, restricted/unrestricted classifications, program/function dimensions, fund releases, and nonprofit statements. | Foundations, NGOs, charities, associations, and social enterprises. | Start here for nonprofit-specific accounting records and reporting. |
| Cooperative Accounting | Member capital and equity dimensions, patronage/surplus distribution accounting, cooperative fund tracking, and cooperative framework presentation. | Philippine and international cooperatives. | Start here for cooperative-specific accounting under an explicitly selected cooperative framework. |
| Government Accounting | Appropriation, allotment, obligation, disbursement, public-fund, government account-code, and government report mappings where supported by a selected public-sector profile. | National agencies, local government, and public institutions. | Start here for public-sector accounting. Use a public-sector framework and COA-specific overlays where applicable. |
| Specialized Industry Accounting | Framework extensions and accounting workflows for financial instruments, insurance, agriculture/biological assets, extractives, utilities, and other specialized activities. | Regulated and sector-specific organizations. | Start here only when a dedicated, versioned industry/framework pack exists. |

## Wave C implementation scope

Wave C Milestones 7–9 were merged in PR #10 and add these bounded accounting-side capabilities:

| Milestone | Implemented domains | Runtime contracts | Explicitly outside the current scope |
|---|---|---|---|
| 7 | Shared Subledger Accounting, Accounts Receivable, Accounts Payable, Cash and Bank Accounting | Provenance snapshots; exact signed control-account reconciliation; customer/supplier open items, idempotent receipt/payment allocations, aging and control balances; immutable bank statement import and exact candidate matching | Invoice/procurement lifecycles, write-off automation, collection/payment execution, bank connectivity, fuzzy match suggestions |
| 8 | Fixed Asset Accounting, Inventory Accounting, Revenue Recognition, Expense Accounting | Fixed asset register snapshots; caller-calculated depreciation schedules; inventory valuation snapshots and issues with journal links; explicit revenue/prepaid/accrual schedules with journal-linked recognition | Physical asset/stock operations, valuation methodology selection, standards interpretation, automatic journal generation, tax treatment |
| 9 | Management Accounting, Cost Accounting, Project Accounting | Ledger-derived center/category actuals; explicit cost account classification and standard/actual variance; project revenue/cost/WIP/contribution view; journal-line and source fingerprint lineage | Budgets, forecasts, enterprise cost pools, allocation engines, work execution, percent-of-completion judgements |

### Reconciliation and provenance contract

A control balance uses signed minor units (debit positive, credit negative). The shared reconciliation function compares each explicit book/entity/basis/control-account/currency/as-of tuple with General Ledger postings and returns exact variance plus the contributing journal IDs, journal-line IDs, posting-batch IDs, accounting dates, and source fingerprints. The caller must supply complete ledger history, including opening balances; reconciliation does not query persistence itself.

Receivable and payable modules derive control balances from open items. Other subledgers and consuming applications can construct the same shared `SubledgerControlBalance` contract from their versioned source snapshots and compare it through the same reconciler. A zero variance is exact agreement; an out-of-balance result is preserved, never auto-adjusted.

Management, cost, and project outputs use explicit account classifications, positive-side conventions, dates, and dimensions. They do not infer semantics from account names, account types, or normal balances. Every included actual line preserves its source journal, line, posting batch, date, side, amount, and source fingerprint.

## Wave D implementation status and domain boundaries

Wave D was introduced in PR #11 as shared internal prototypes in `src/core/specialized-accounting/foundations.ts`. PR #31 merged `src/core/foreign-currency-accounting` into the curated root and package export map as the first public specialist domain. PR #32 proposes `src/core/lease-accounting` as the second public domain; its final typecheck/test/build/packed-consumer verification and qualified review remain pending. Neither module claims a complete standards treatment.

| Milestone | Domain | Current bounded module/prototype scope | Not yet implemented / ownership boundary |
|---|---|---|---|
| 10 | Foreign currency | Public source-backed rational quotes, explicit convention/effective window, approved policy scope, exact conversion/remainder evidence, positions, and caller-classified remeasurement (merged PR #31) | No rate feed or quote selection, initial recognition, settlement, foreign-operation translation, full PAS 21/IAS 21 treatment, or qualified review. |
| 10 | Lease | PR #32 proposes a public module with dated XNPV initial liability measurement, explicit selected payment/rate evidence, ROU adjustments, fully allocated caller-valued schedule, and exact posted journal-link validation | PR #32 is unmerged/unverified; no payment-eligibility judgment, rate selection, generated subsequent interest/depreciation schedule, initial posting, modification/reassessment, termination, full PFRS 16 / IFRS 16 treatment, or qualified review. |
| 10 | Financial instruments | None | Classification/measurement, ECL, fair value, derecognition, hedge accounting and disclosures; valuation/risk models remain external or separately reviewed. |
| 10 | Tax accounting | Recorder for externally computed tax assessment and journal-link context | Complete tax-assessment contract/module; no tax law, computation, assessment, return or filing. Tax Engine remains owner. |
| 11 | Intercompany | Reciprocal receivable/payable balance record and matching result | Full book/basis/account/period scoping, confirmations, partial settlement, idempotency and group workflow. |
| 11 | Consolidation | Effective-dated scope-membership snapshot and projection of caller-pretranslated, scope-method-applied components with separately posted elimination evidence | Legal control decisions, ownership/NCI calculations, foreign-operation translation, elimination generation/reversal and consolidated statements remain open. Subsidiary books remain immutable. |
| 12 | Framework metadata | Metadata-only CDA/COA/IPSASB/US GAAP/IFRS source profiles | No recognition/measurement rules or full government/cooperative framework implementation. CDA MC 2022-25 is currently marked amended by CDA. |
| 12 | Regulatory overlays | Metadata-only SEC/BSP/IC/BIR overlay entries | No schedule generation, regulator portal, statutory filing, e-invoice issuance, PTI acquisition or regulator acceptance. |
| 12 | Government accounting | Source-linked posted-effect validation and caller-supplied budget-control snapshot arithmetic | No authoritative budget-source integration, budget execution engine, agency/account mapping or COA/IPSAS reporting pack. Budget authority/planning ownership remains with its source system. |
| 13 | Fund accounting | Fund definition and exact balance aggregation from source-linked posted movements | Restriction-release rules, transfer balancing, fund control-account reconciliation and nonprofit statements. |
| 13 | Specialist industry | Caller-valued fact aggregation by sector/fact/currency | No sector accounting treatment for insurance, banking, agriculture, extractives, utilities or other industries. |
| 13 | Nonprofit/cooperative/global | Framework source catalogue metadata only | No nonprofit/cooperative accounting rules, additional local adoption engines or industry-specific standards implementation. |

Do not interpret this table as API documentation or a statement that the branch builds. The authoritative module ownership and roadmap acceptance criteria remain in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) and [CHECKLIST.md](../../CHECKLIST.md).

## Wave E and Wave F implementation status

### Wave E — reporting, audit, reconciliation and MIS

- **Notes and Disclosures:** structured assembly is implemented. A separate coverage assessor evaluates an exact, reviewed, caller-maintained requirement set with authority source/version, jurisdiction, entity-class, basis/profile version and effective date. It does not authenticate that source or certify the catalogue as legally exhaustive.
- **Audit Support:** immutable evidence-register snapshots are implemented. Evidence authenticity, auditor identity/independence, audit procedures, and assurance remain external and unverified.
- **Accounting Actuals:** a revision-pinned reader verifies the General Ledger projection against posted journal history and rejects incomplete/mismatched histories.
- **MIS Reporting:** composes a complete actuals snapshot with caller-supplied external series. It does not calculate operational KPIs, budgets, commitments, forecasts, or scenarios.
- **Unified Reconciliation:** compares normalized source positions/movements with verified Accounting Actuals. It preserves exact account/currency variances, explicit matching outcomes, unmatched/ambiguous/mismatched exceptions and source revisions.
- **First-party normalizers:** Bank/Cash statements, AR/AP open items, subledger control balances, Inventory valuation, Fixed Asset snapshots, Trial Balance positions, and account-backed Financial Reporting line comparisons.
- **Report Artifacts:** immutable manifests bind a renderer/version and external file reference/digest to exact source snapshots. This package does not render, upload or verify file bytes.
- **Persistence:** `store.reporting` exposes versioned repositories. The default implementation is process-local memory; durable-provider conformance is not implied.

### Wave F — jurisdiction, packs and downstream actuals

- **Jurisdiction and Accounting Packs:** runtime contracts resolve exact effective-dated jurisdiction paths and multiple active subject relationships; pack manifests are exact-version metadata selections.
- **Applicability and accounting behavior:** not inferred or implemented by metadata selection alone. Every claim requires authoritative sources, entity scope, effective dates, conformance tests, and qualified review.
- **Downstream consumers:** Accounting Actuals is a read contract. The Budget Engine consumer adapter belongs in Budget Engine or application composition, not this package.

### First-party adapter placement

First-party adapters for supported accounting domains belong in this repository/npm package, under their owning domain or a focused in-package integration/provider module. Expose optional adapters through deliberate subpaths and isolate optional peer SDKs. Do not create separate official first-party adapter repositories or packages by default. Consumer-owned custom providers/adapters remain supported.

## Related domains outside Accounting Engine

See [Accounting-to-Budget Engine Boundary](ACCOUNTING_TO_BUDGET_ENGINE.md), [Reporting and Assurance](REPORTING_AND_ASSURANCE.md), and [Jurisdiction and Framework-Pack Architecture](JURISDICTION_AND_FRAMEWORK_PACKS.md) for the expanded target contracts.

| Problem | Owning engine or system | Accounting Engine interaction |
|---|---|---|
| Mathematical formulas, rates, dates, depreciation arithmetic, ratios | QuantiFi | Use published formula APIs; do not duplicate matching methods. |
| Monetary representation and currency-safe arithmetic | MajikMoney | Use MajikMoney for all runtime monetary values. |
| Tax rules, taxable classifications, tax assessments, filings | Tax Engine | Accept selected tax facts/results and post validated accounting effects. |
| Cost objects, cost pools, allocation models, activity drivers, enterprise costing | Costing Engine | Accept approved cost allocations or valuation results through a port. |
| Employee master, timekeeping, compensation, payroll runs | HRIS / Payroll Engine | Accept approved payroll journals or posting instructions. |
| Budget versions, proposals, approvals, commitments, transfers, forecasts and budget-versus-actual calculations | Budget Engine | Budget Engine depends on Accounting Engine and consumes its public posted-actual/accounting-context APIs. Accounting Engine has no reverse dependency, callback or Budget Engine adapter host. |
| Forecast assumptions, scenario models, forward projections | Financial Modeling Engine | Provide actual ledger data; forecasts must not be posted as actuals. |
| Bank account source, payment processing, settlement | Banks and payment systems | Import and reconcile authorized statements and settlement records. |
| Product/service/subscription definitions and lifecycle | MajikProduct, MajikService, MajikSubscription | Consume source references and actual transaction posting instructions through optional in-package adapters when implemented; no separate official adapter package is required. |

## Agent routing checklist

Before implementing a workflow:
1. Identify the source-of-truth owner of each fact.
2. Decide whether the workflow records an accounting event, calculates an amount, or formats a report.
3. Select the accounting domain and any explicit framework profile.
4. Check whether QuantiFi already implements the formula.
5. Identify integration ports rather than adding peer-engine dependencies.
6. Define dates, currencies, accounting period, entity, and ledger book.
7. Add unit and contract tests for the domain invariants and invalid inputs.

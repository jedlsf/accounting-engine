# Accounting Engine Masterplan

> **Package:** `@thezelijah/accounting-engine`  
> **Status:** Product and architecture masterplan  
> **Detailed technical sequence:** [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md)  
> **Architecture:** [Architecture](docs/architecture/ARCHITECTURE.md)  
> **Ecosystem reference:** [Majikah Finance Engine Ecosystem](https://github.com/jedlsf/quanti-fi/blob/main/docs/architecture/MAJIKAH_FINANCE_ENGINE_ECOSYSTEM.md)

## 1. Vision

Build a comprehensive, reusable, independently installable accounting SDK that supports the accounting lifecycle of businesses and organizations—from foundational bookkeeping and general-ledger operations through financial accounting, management accounting, specialized accounting, and framework-aware reporting.

The engine should be useful to Philippine businesses and institutions while retaining compatibility with global accounting frameworks and future jurisdiction-specific extensions. Philippine requirements are a first-class design target, not a hardcoded default or a separate fork.

The package is an accounting domain engine, not an all-in-one ERP, tax, payroll, banking, or finance suite.

## Current implementation state

The implementation is delivered through consolidated vertical-slice PRs. Phases 0–5 are merged: repository foundation; Accounting Foundations and Chart of Accounts; Journal Accounting and Double-Entry Posting; General Ledger, Trial Balance, and provider-neutral Persistence; Accounting Periods, Adjustments, and Close; and Financial Accounting and Financial Reporting ([Phase 5 PR #7](https://github.com/jedlsf/accounting-engine/pull/7)). Wave B / Milestone 6 is also merged in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9), adding metadata-only profiles for Philippine PFRS Accounting Standards, PFRS for SMEs, PFRS for SEs, and a global IFRS reference. Each comparative column retains its explicit profile and accounting-basis versions, period dates, and application posture. It does not interpret standards, decide entity eligibility, calculate transition adjustments, generate dual-book journals, or claim statutory compliance.

The Wave C implementation was merged in [PR #10](https://github.com/jedlsf/accounting-engine/pull/10): shared subledger provenance and exact GL control-account reconciliation; receivable/payable open items, allocation, aging and control balances; cash statement import/matching; fixed-asset and depreciation schedules; inventory valuation/issue records; revenue and expense schedules; and ledger-derived management, cost, and project views. These are bounded accounting-side contracts: operational source systems own their source data, while valuation, recognition, account classification, and period amounts remain explicit caller inputs.

Wave D Milestones 10–13 were consolidated in [PR #11](https://github.com/jedlsf/accounting-engine/pull/11). The PR added bounded, internal prototypes for foreign-currency conversion/remeasurement, caller-valued lease schedules, reciprocal intercompany matching, fund balances, selected tax/government accounting evidence, consolidation scope and pretranslated balance projection, industry measurement aggregation, and metadata-only framework/regulatory catalogues. The specialized-accounting barrel remains internal and is deliberately absent from the root exports and package subpaths. These prototypes are not complete accounting treatments or verified public APIs. Financial instruments, full consolidation workflows, nonprofit/cooperative behavior, authoritative government budget execution, regulator schedules, complete sector treatments and additional local framework rules remain open. PR #11 records that final typecheck/test/build and packed-consumer verification were not run on that PR head; do not treat merge status as verification evidence. See the [implementation roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md) and [checklist](CHECKLIST.md).

Wave E now includes bounded Notes and Disclosures assembly and an immutable Audit Support evidence-register foundation. Initial Wave F runtime foundations include exact-version effective-dated jurisdiction definitions and relationships, metadata-only extension-pack manifests/selection, and a revision-pinned Accounting Actuals reader that verifies the General Ledger projection against posted journal history. These contracts do not establish legal applicability, standards compliance, evidence authenticity, durable-provider conformance, or Budget Engine integration. Remaining Wave E reporting/reconciliation work and Wave F/G consumer, persistence, security, provider, and professional-review gates remain open.

## 2. Governing principle

**QuantiFi calculates. MajikMoney represents money. Accounting Engine owns accounting. The suite composes engines.**

- `@thezelijah/quanti-fi` supplies reusable mathematical and financial calculations.
- `@thezelijah/majik-money` supplies currency-aware monetary representation and arithmetic.
- `@thezelijah/accounting-engine` owns accounting records, accounting invariants, journal and posting lifecycles, ledgers, accounting workflows, accounting policies, and reporting projections.
- Consuming applications and the Majikah Finance Suite compose the engine with persistence, identity, APIs, external systems, and peer engines.

Do not create a second money abstraction or reimplement a QuantiFi calculation when an existing public API already has matching semantics.

## 3. Product objectives

1. Provide dependable double-entry bookkeeping and general-ledger foundations.
2. Support chart of accounts, journals, posting, ledger balances, trial balances, accounting periods, closing, reversals, and adjustments.
3. Cover financial accounting, financial statements, accounting subledgers, management accounting, cost accounting from the accounting-record perspective, and specialized accounting.
4. Support multiple entities, ledger books, accounting bases, periods, dimensions, and currency contexts.
5. Support explicit, versioned accounting frameworks, local adoption profiles, and regulator-specific reporting overlays.
6. Make Philippine accounting and regulatory contexts practical to integrate without sacrificing global extensibility.
7. Remain independent of databases, transport, UI, cloud infrastructure, and any particular application.
8. Preserve auditability, provenance, idempotency, immutability, reproducibility, and strict type safety.
9. Expose a stable, documented TypeScript API through deliberate package entrypoints.
10. Deliver capability incrementally through independently testable vertical slices.

## 4. Scope of accounting capabilities

The long-term domain map includes:

- **Accounting foundations:** entities, books, accounting bases, fiscal calendars, periods, dimensions, and accounting policies.
- **Core bookkeeping:** chart of accounts, journals, double-entry validation, posting, general ledger, opening balances, and trial balance.
- **Period accounting:** accruals, deferrals, adjustments, reversals, recurring journals, closing, and carry-forward.
- **Financial accounting:** recognition and measurement workflows, estimates, provisions, depreciation, amortization, impairment, and other accounting schedules.
- **Financial reporting:** statement of financial position, income statement, cash-flow statement, changes in equity, comparative and consolidated statements, structured notes/disclosures, report artifacts, and exact reconciliation outcomes.
- **Management accounting and MIS:** cost centers, profit centers, responsibility accounting, segment dimensions, ledger-derived financial actuals, internal MIS reporting and variance analysis. MIS may compose external operational KPIs; budget/forecast values remain Budget Engine outputs.
- **Accounting subledgers and reconciliation:** receivables, payables, fixed assets, inventory accounting, cash/bank accounting, control-account reconciliation, bank matching, cross-domain reconciliation and exception evidence.
- **Specialized accounting:** foreign currency, leases, tax accounting, financial instruments, intercompany, consolidation, project, fund, cooperative, nonprofit, government, insurance, and other bounded industry extensions.

See [ACCOUNTING_DOMAIN_MAP.md](docs/architecture/ACCOUNTING_DOMAIN_MAP.md) for domain ownership, use cases, boundaries, and routing guidance. This masterplan describes intended scope; it does not imply that these domains are already implemented.

### Reporting, audit and assurance scope

The target reporting ecosystem includes Trial Balance; Statement of Financial Position (Balance Sheet); Income Statement (Profit and Loss); Cash Flow Statement; Statement of Changes in Equity; notes and disclosures; audit-support schedules and evidence; management information reports; and reconciliation statements. Notes and Disclosures structures caller-supplied source-linked sections while leaving framework applicability and completeness unassessed. Audit Support records external evidence references and attributed auditor sign-off/opinion data with assurance always unassessed. Cash-flow movements remain explicitly supplied, MIS actuals are bounded, and reconciliation primitives are not yet a unified workflow. A report prepared by the SDK is not an independent audit opinion.

Budget reports are deliberately outside Accounting Engine ownership. The Budget Engine depends on Accounting Engine and consumes posted actuals and accounting context through public APIs. Accounting Engine does not depend on, import, call or host a Budget Engine adapter/callback.

## 5. Framework and jurisdiction strategy

Framework behavior must be explicit, independently versioned, effective-dated, and supported by authoritative source metadata. Never infer the framework from locale, currency, company size, or legal form alone.

### Philippine framework targets

- Full Philippine Financial Reporting Standards (PFRS Accounting Standards), including locally adopted PAS/PFRS versions and applicable adoption metadata.
- PFRS for SMEs, including the Third Edition applicable to annual reporting periods beginning on or after January 1, 2027, with earlier application permitted under its transition provisions.
- PFRS for Small Entities (PFRS for SEs), kept distinct from PFRS for SMEs.
- The amended Philippine Financial Reporting Framework for Cooperatives under CDA Memorandum Circular 2022-25, subject to scope and subsequent issuances.
- IPSAS with Philippine Application Guidance and applicable Commission on Audit (COA) accounting manuals and government mappings.

### Philippine regulatory and recordkeeping overlays

These are not interchangeable accounting frameworks:

- SEC filing and financial reporting requirements.
- BSP Financial Reporting Package, Manual of Accounts, and prudential/statistical schedules.
- Insurance Commission reporting requirements and relevant insurance-sector extensions, including PFRS 17.
- COA government reporting formats, account mappings, and public-sector implementation requirements.
- CDA cooperative regulatory/reporting requirements where applicable.
- BIR books-of-accounts, computerized accounting records, recordkeeping, and export requirements.

Tax rules, tax assessment, and tax filing remain with the independent Tax Engine or appropriate tax integration. BIR recordkeeping requirements must not be presented as a general-purpose accounting framework or as proof of BIR registration/accreditation.

### Global framework targets

The architecture must allow:
- IFRS Accounting Standards / IAS with jurisdiction-specific adoption metadata.
- US GAAP as a separate future framework family.
- Additional local GAAP, sector-specific standards, regulator overlays, and public-sector profiles.

An international standard family and its Philippine adoption are separate records when local adoption, amendments, effective dates, reliefs, or interpretations differ.

See [FRAMEWORK_SUPPORT.md](docs/architecture/FRAMEWORK_SUPPORT.md) and [PHILIPPINES_ACCOUNTING_LANDSCAPE.md](docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md) for the framework contract and source register.

## 6. Ownership boundaries

Accounting Engine owns posted accounting entries and accounting balances within configured books. It accepts validated instructions from systems that own the source transaction.

It does not become the owner of:
- Tax rules, tax classifications, tax assessments, or tax filings (Tax Engine).
- Enterprise cost objects, cost pools, allocation drivers, or complete cost models (Costing Engine).
- Employee master records, timekeeping, compensation, or payroll calculations (HRIS / Payroll Engine).
- Budgets, budget versions, approvals, transfers, commitments, forecasts, scenarios and budget-versus-actual calculations (Budget Engine, which depends on Accounting Engine). Accounting Engine supplies compatible posted actuals and accounting context only; it has no reverse dependency or callback into Budget Engine.
- Forecast models, assumptions, or scenario history (Financial Modeling Engine).
- Cash-provider accounts, payment execution, or settlement infrastructure.
- Product, service, subscription, invoice, order, procurement, or inventory-quantity source records.

Peer systems integrate through narrow, documented contracts and optional adapters. Accounting records the accounting effect; it does not silently take over the source domain.

### One-way peer-engine dependency: Budget Engine

The dependency is `Budget Engine -> Accounting Engine`. Budget Engine may import Accounting Engine's stable public actuals, Trial Balance, General Ledger, account, dimension, currency and period contracts. Accounting Engine must never import Budget Engine or accept a Budget Engine class/function/callback. If application composition needs a bridge, it belongs in the consuming application or a separate Budget-side integration package. Actuals are committed posted facts only; budget, commitment and forecast values remain separately owned.

### Jurisdiction and extension strategy

Jurisdiction support must be hierarchical and effective-dated (global/supranational, country, subnational, territorial and local scopes). An entity, establishment, transaction, asset or report may have multiple applicable jurisdictions. Framework adoption, regulatory overlays, recordkeeping requirements, specialist industry packs and report serializers remain distinct, independently versioned extension types. Applicability is explicit and source-backed, never inferred solely from locale, currency or registered address.

## 7. Non-negotiable accounting and engineering principles

- Double-entry journals balance under explicit book, currency, and posting rules.
- Posted accounting history is append-only; correction uses reversals or adjustment entries.
- Use MajikMoney for every currency-bearing runtime value.
- Never use binary floating-point for posted monetary arithmetic.
- Never perform implicit currency conversion or silently select an exchange rate.
- Distinguish document, transaction, effective, accounting, and processing dates.
- Make book, entity, period, accounting basis, currency, and dimensions explicit.
- Preserve source identity, actor, timestamps, idempotency, correlation, causation, and audit provenance where applicable.
- Make calculations and reporting reproducible from captured inputs and versioned policies.
- Keep framework profiles immutable by version and retain historical reporting context.
- Keep the core deterministic and independent of infrastructure.
- Validate untrusted data and bound collection sizes and processing.
- Maintain strict TypeScript, no explicit or inferred `any`, focused modules, JSDoc, and Vitest tests.

## 8. Package and repository conventions

- Package name: `@thezelijah/accounting-engine`.
- Direct runtime dependencies: `@thezelijah/majik-money` and `@thezelijah/quanti-fi`.
- All accounting core implementation belongs under `src/core`.
- Root public facades are `src/index.ts` and `src/accounting-engine.ts`.
- Public exports are curated; internal deep imports are unsupported.
- Every implemented domain has a dedicated README with ownership, workflows, API, non-goals, related domains, and agent-routing guidance.
- Vitest is the test runner.
- Database, provider, transport, UI, and cloud adapters are optional and must not leak into the domain core.
- Development plans and internal checklists remain repository documentation rather than accidental runtime APIs.

## 9. Delivery strategy

Start with a reliable vertical slice: accounting context and chart of accounts, journals and balanced posting, general ledger, and trial balance. Build period close and financial reporting on top of those foundations. Expand to accounting subledgers and managerial/specialized domains only after the relevant contracts and invariants are stable.

Framework packs and regulator overlays are delivered as bounded, reviewed vertical slices. Each release must state its supported edition, reporting period, entity scope, source authority, limitations, and review evidence.

The high-level delivery sequence is summarized in [ROADMAP.md](ROADMAP.md): Wave E completes reporting, audit support and reconciliation; Wave F expands jurisdiction/framework packs and downstream accounting-actuals integrations; Wave G completes production hardening and ecosystem composition. The detailed phase deliverables and exit criteria are maintained in [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## 10. Definition of a mature release

A mature capability is not complete merely because its calculation exists. It must have:
- Domain ownership, invariants, and typed public contracts.
- Boundary validation and deterministic behavior.
- Tests covering normal cases, boundaries, adversarial inputs, and integration contracts.
- JSDoc and a domain README.
- Deliberate public exports and package compatibility checks.
- Provenance, idempotency, and audit semantics where state changes occur.
- Reproducible reports and framework/version metadata where applicable; clear actual-versus-budget/forecast semantics; complete source evidence and externally attributable audit sign-off where claimed.
- Clear limitations and no unsupported compliance claims.
- Verified build, typecheck, test, package, and consumer-install evidence.

## 11. Governance

The architecture and ownership decisions are recorded in [DECISIONS.md](docs/architecture/DECISIONS.md). Changes to money handling, posting invariants, peer-engine boundaries, public contracts, or framework semantics require explicit design review and updates to the relevant documentation and tests.

Framework and regulator sources must be checked for amendments and supersession before each implementation release. Standards content must not be reproduced beyond what licensing permits; retain authoritative links, metadata, and original implementation logic instead.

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

Wave D is in progress on the feature branch. The shared contract file prototypes FX conversion/remeasurement, caller-valued lease recognition, reciprocal intercompany matching, fund balances, selected tax/government journal evidence, sector measurement aggregation, report manifests, and metadata-only framework/overlay catalogues. These are not yet complete domain modules or a verified public API: financial instruments, full consolidation, nonprofit/cooperative behavior, actual regulator schedules, and additional local-framework rule engines remain open. Missing module barrels/type contracts and test/API naming mismatches block typecheck/build/test/consumer verification. The [implementation roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md) and [checklist](CHECKLIST.md) distinguish prototypes from remaining work.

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
- **Financial reporting:** statement of financial position, income statement, cash-flow statement, changes in equity, comparative statements, and disclosure metadata.
- **Management accounting:** cost centers, profit centers, responsibility accounting, segment dimensions, internal reporting, and variance analysis.
- **Accounting subledgers:** receivables, payables, fixed assets, inventory accounting, cash/bank accounting, and supporting reconciliations.
- **Specialized accounting:** foreign currency, leases, tax accounting, financial instruments, intercompany, consolidation, project, fund, cooperative, nonprofit, government, insurance, and other bounded industry extensions.

See [ACCOUNTING_DOMAIN_MAP.md](docs/architecture/ACCOUNTING_DOMAIN_MAP.md) for domain ownership, use cases, boundaries, and routing guidance. This masterplan describes intended scope; it does not imply that these domains are already implemented.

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
- Approved budgets, commitments, or budget authority (Budget Management Engine).
- Forecast models, assumptions, or scenario history (Financial Modeling Engine).
- Cash-provider accounts, payment execution, or settlement infrastructure.
- Product, service, subscription, invoice, order, procurement, or inventory-quantity source records.

Peer systems integrate through narrow, documented contracts and optional adapters. Accounting records the accounting effect; it does not silently take over the source domain.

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

The high-level milestones are summarized in [ROADMAP.md](ROADMAP.md). The detailed phase deliverables and exit criteria are maintained in [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md).

## 10. Definition of a mature release

A mature capability is not complete merely because its calculation exists. It must have:
- Domain ownership, invariants, and typed public contracts.
- Boundary validation and deterministic behavior.
- Tests covering normal cases, boundaries, adversarial inputs, and integration contracts.
- JSDoc and a domain README.
- Deliberate public exports and package compatibility checks.
- Provenance, idempotency, and audit semantics where state changes occur.
- Reproducible reports and framework/version metadata where applicable.
- Clear limitations and no unsupported compliance claims.
- Verified build, typecheck, test, package, and consumer-install evidence.

## 11. Governance

The architecture and ownership decisions are recorded in [DECISIONS.md](docs/architecture/DECISIONS.md). Changes to money handling, posting invariants, peer-engine boundaries, public contracts, or framework semantics require explicit design review and updates to the relevant documentation and tests.

Framework and regulator sources must be checked for amendments and supersession before each implementation release. Standards content must not be reproduced beyond what licensing permits; retain authoritative links, metadata, and original implementation logic instead.

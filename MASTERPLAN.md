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

The current implementation is delivered through phased vertical-slice PRs:

- **Waves A–C are merged.** PRs #1–#10 establish the package, Accounting Foundations, Chart of Accounts, journals/posting, General Ledger, Trial Balance, period controls/close, financial accounting/reporting, and accounting-side subledgers and management views.
- **Wave D remains a bounded foundation, not a completed compliance suite.** PR #11 introduced shared prototypes and PR #30 established extensible framework/jurisdiction overlays. PRs #31–#38 merged bounded public FX, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement modules, including caller-supplied fund restriction-release conditions and approvals, paired posted inter-fund transfers, and exact comparison with a caller-verified General Ledger control balance. Consolidation retains complete date-pinned entity snapshots, caller-applied method evidence, shared FX conversion verification and posted elimination lineage. Full FX/lease lifecycles, comprehensive group consolidation, authoritative budget integrations, COA/PAG rules, tax calculations, nonprofit/cooperative workflows, sector-specific treatment, source-owner controls and professional review remain open. Financial-instrument accounting is explicitly deferred from the supported package scope.
- **Wave E SDK foundation is implemented.** PR #13 added structured Notes and Disclosures assembly; this consolidated Wave E delivery adds a caller-maintained exact-version disclosure coverage assessor, unified Reconciliation over verified Accounting Actuals, first-party normalizers for existing Bank/Cash, AR/AP, subledger, fixed-asset, inventory and Trial Balance snapshots, statement-column comparison, immutable report-artifact manifests, and versioned reporting-snapshot repositories for disclosures, audit evidence, MIS, reconciliation and artifacts. The default reporting repositories are process-local memory. Authority catalogue curation, external payroll/tax/intercompany/regulator/bank integrations, durable providers, file rendering/upload and independent assurance remain external or future work.
- **Wave F source-backed SDK foundations are implemented in the consolidated Wave F branch.** They add an exact-version authority-source registry, explicit source date/currentness/review posture, declarative fail-closed applicability rules using verified effective-dated facts, case-specific decision review, external-runner conformance comparison, a Philippine metadata-only catalogue with distinct SEC/BSP/IC/CDA/COA/BIR overlays, in-memory snapshot repositories, and a documented downstream Accounting Actuals consumer contract. All 17 Philippine pack blueprints remain metadata-only and all bundled source records remain `revalidation-required`; no professionally approved Philippine applicability rule set is included.
- **Waves G–H implementation is merged.** The BaseAdapter framework, package verification, SQLite, IndexedDB and PostgreSQL providers, shared provider conformance and controlled recovery coverage are present. Real-browser/worker, opt-in PostgreSQL server, independent-process SQLite, unexpected-crash and deployment-specific recovery evidence remain manual verification gates; no provider is production-readiness certified.
- **Wave I is implemented and merged in PR #40.** The package exposes consolidated `./domains`, `./utils`, and `./client` entrypoints while preserving the root and opt-in persistence/provider entrypoints.
- **Wave J is merged in PR #41.** It closes stale Wave I documentation, adds a manual verification/support matrix, strengthens local fail-closed guards for required SQLite/PostgreSQL integration runs, adds real-browser IndexedDB verification, and provides manual package/provider verification instructions. It adds no hosted build/test CI; CodeQL and Dependabot remain unchanged.
- **Wave K merged in PR #42.** It extends FX initial recognition/remeasurement/settlement/foreign-operation translation; lease effective-interest/ROU depreciation/modification/reassessment/impairment/termination/disclosure; intercompany reconciliation runs; and nested consolidation/ownership changes/NCI/elimination proposals/reversals/consolidated statements. Final-head software verification and qualified accounting review remain separate gates.
- **Wave L is in progress in `feat/wave-l-philippine-framework-activation`.** It adds append-only authority-source review governance, a 1 January 2027 source-register snapshot, and metadata profiles for IFRS 2027, IPSAS with Philippine Application Guidance, and the CDA cooperative framework. All bundled source currentness remains `revalidation-required`; no Philippine applicability or accounting-treatment rules are activated. Regulatory schedules and nonprofit/cooperative runtime workflows still require source-owner and qualified professional review. Tax preparation and eBIRForms integration are excluded.

`main` includes merged PRs #31–#42 (the bounded specialist accounting domains, Wave I SDK architecture consolidation, Wave J verification/release foundations and Wave K advanced accounting lifecycles). A PR merge does not itself establish fresh final-head typecheck/test/build/packed-consumer verification, real-runtime conformance, qualified source-owner/accounting review, or deployment certification. Any actual Budget Engine consumer bridge remains downstream-owned by Budget Engine or consuming-application composition.

### Wave K policy and evidence boundaries

Wave K extends the public specialist accounting contracts but does not move accounting judgment into the SDK. Applications and authorized accounting owners provide policy decisions/versions, rate and discount evidence, control/ownership conclusions, lease assumptions, account and statement mappings, rounding choices, source completeness, and approval. The SDK validates those inputs, calculates exact amounts, produces balanced journal proposals, reconciles supplied records, and checks posted journal lineage. Journal authorization, posting, period controls and durable storage remain application-owned.

The FX translation reserve is the arithmetic residual of a caller-attested translation worksheet, not proof of a complete IAS 21/PAS 21 translation. Consolidated statements depend on caller-supplied complete translated and method-applied balances, period activity, cash movements and approved mappings. Lease disclosure snapshots are source data/coverage records, not statutory disclosures. Qualified accounting review is required before making a standards-compliance claim.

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

The Wave E SDK now includes Trial Balance; four mapped financial statements; structured Notes and Disclosures plus a separate coverage assessment against an exact caller-maintained requirement set; Audit Support evidence registers; Accounting Actuals; MIS composition; unified source-versioned Reconciliation; first-party normalizers for existing accounting domains; and immutable report-artifact manifests. The disclosure assessor does not authenticate or certify the caller's authority catalogue. Reconciliation consumes a complete, reconciled Accounting Actuals snapshot and never auto-posts adjustments. Reporting snapshot repositories are process-local in-memory by default; durable providers, additional external source integrations, renderer/file storage, official framework requirement catalogues and independent assurance remain separate work. A report prepared by the SDK is not an independent audit opinion.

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

Peer systems integrate through narrow, documented contracts and optional first-party adapters shipped inside this repository/package. Accounting records the accounting effect; it does not silently take over the source domain. First-party adapters are opt-in subpaths with optional peer dependencies, not separate official repositories or npm packages by default.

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
- Mandatory runtime dependencies: `@thezelijah/majik-money` and `@thezelijah/quanti-fi`.
- All accounting core implementation, including first-party adapters, belongs in this repository and npm package.
- Place domain-owned adapters under their owning domain; cross-domain source integrations in a focused in-package integration module; durable providers under persistence; and report/export adapters under reporting-adapters.
- Expose optional adapters through explicit opt-in package subpaths. Do not create separate official first-party adapter repositories or npm packages by default.
- Keep optional external SDKs out of mandatory core dependencies. Isolate them behind optional peer dependencies; the package root must be usable without them and must not eagerly load them.
- Keep consumer-owned custom adapters supported through the documented public ports.
- All domain implementation lives under `src/core`; the merged Wave I layout groups implemented domains under `src/core/domains/` while keeping `common`, `persistence`, `utils`, and `engine` as separate architectural layers.
- Root facades remain `src/index.ts` and `src/accounting-engine.ts`.
- The public package entrypoints are `.`, `./domains`, `./utils`, `./client`, and the existing opt-in persistence/provider paths. Individual domain package subpaths were removed in the breaking Wave I migration; use the curated domain barrel or root facade.
- Public exports are curated; internal deep imports are unsupported.
- Every implemented domain has a dedicated README with ownership, workflows, API, non-goals, related domains, and agent-routing guidance.
- Development plans and internal checklists remain repository documentation rather than runtime APIs.

### Implemented Wave I — SDK architecture and developer-experience consolidation

PR #40 implements the accepted Approach A design: standalone domains under `src/core/domains/`, separate shared common infrastructure and persistence, pure utilities, and a framework-neutral application-facing client. The breaking import-path migration and implementation decisions are documented in the [design](docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md), three [implementation plans](docs/README.md#sdk-architecture-simplification-wave-i), and [migration guide](docs/migrations/SDK_ARCHITECTURE_WAVE_I.md).

## 9. Delivery strategy

Start with a reliable vertical slice: accounting context and chart of accounts, journals and balanced posting, general ledger, and trial balance. Build period close and financial reporting on top of those foundations. Expand to accounting subledgers and managerial/specialized domains only after the relevant contracts and invariants are stable.

Framework packs and regulator overlays are delivered as bounded, reviewed vertical slices. Each release must state its supported edition, reporting period, entity scope, source authority, limitations, and review evidence.

The high-level delivery sequence is summarized in [ROADMAP.md](ROADMAP.md): Waves E–F establish reporting, audit, jurisdiction/pack and Accounting Actuals foundations; Waves G–H implement the persistence framework and first-party providers; Wave I consolidates the SDK architecture; Wave J establishes manual verification and release foundations without introducing hosted build/test CI.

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


## Wave M — reporting delivery and ecosystem integration

Wave M extends existing reporting foundations with a renderer-neutral document contract, baseline PDF/XLSX/CSV byte renderers, storage access and retention provider contracts, SHA-256 verification of actual stored readback bytes, external source capture lineage, reporting/reconciliation/disclosure conformance helpers and a versioned JSON-safe Accounting Actuals envelope. It does not move physical bytes into the accounting store or claim provider durability based on capability declarations alone. Advanced PDF/XLSX styling, accessible/regulator-specific rendering and independent provider execution remain separate evidence gates. Actuals data flows from Accounting Engine to Budget Engine; package dependency direction is Budget Engine importing Accounting Engine. Budget-specific mappings, import workflows, commitment/forecast calculations and variance reports remain downstream-owned.

# Accounting Engine Architecture

> Status: Waves A–C and the PR #30 Wave B/F framework-jurisdiction overlay extension are merged. PRs #31–#38 deliver bounded public Wave D specialist domains and Fund Accounting lifecycle additions; full FX/lease and consolidation lifecycles, authoritative sources, integrations and qualified review remain open. Wave E delivers Notes and Disclosures, Audit Support, Accounting Actuals, MIS, unified Reconciliation, first-party normalizers, report-artifact manifests and versioned reporting snapshots. Wave F delivers jurisdiction/pack metadata, exact-version applicability foundations and the Accounting Actuals consumer contract. Waves G–H deliver the persistence framework, package verification, first-party SQLite/IndexedDB/PostgreSQL providers, shared conformance and controlled migration/restore recovery tests. **Wave I is implemented and merged in PR #40:** domains are grouped under `src/core/domains/`, and `./domains`, `./utils`, and `./client` are public entrypoints alongside the root and opt-in persistence/provider entrypoints. **Wave J is in progress in PR #41** and adds manual verification/support documentation, fail-closed local real-provider test requirements, actual-browser/worker IndexedDB coverage and packed-consumer verification. Wave J does not add or modify hosted build/test CI; the existing CodeQL workflow remains unchanged. Provider deployment certification, unexpected-crash recovery, failover/PITR, source-owner review and professional accounting review remain separate evidence gates.
> Package: @thezelijah/accounting-engine
> Upstream calculation foundation: @thezelijah/quanti-fi
> Money foundation: @thezelijah/majik-money
> Cross-engine context: Majikah Finance Engine Ecosystem.

## 1. Intent

Build an independently consumable accounting SDK that owns accounting records, journal and posting lifecycles, ledgers, accounting controls, accounting-period workflows, accounting subledgers within scope, framework-aware reporting projections, and accounting use cases from basic bookkeeping through specialized and managerial accounting.

The SDK must support small businesses and complex organizations, Philippine business and regulatory contexts, and international framework compatibility without forcing users to adopt the integrated Majikah Finance Suite.

## 2. Governing rule

**QuantiFi calculates. MajikMoney represents money. Accounting Engine owns accounting. The suite composes engines.**

QuantiFi provides reusable mathematical and financial formulas, numerical methods, date/rate/cash-flow foundations, and applicable accounting arithmetic. MajikMoney provides currency-aware monetary values and arithmetic. Accounting Engine adds the records, business invariants, policies, workflows, and provenance around those foundations.

The engine must not absorb Tax, Costing, Payroll, Budget Management, Financial Modeling, Cash & Runway, or KPI engines.

## 3. Goals

- Provide a complete and extensible accounting domain map, from general ledger and trial balance to managerial, financial, and specialized accounting.
- Establish double-entry accounting and immutable posted history as core invariants.
- Support multiple legal entities, ledger books, accounting bases, currencies, and accounting periods.
- Make accounting framework and jurisdiction support explicit, versioned, and effective-dated.
- Treat Philippine frameworks and regulator overlays as first-class use cases while preserving an extensible global framework model.
- Reuse QuantiFi and MajikMoney instead of creating parallel mathematical or money foundations.
- Remain independent of databases, transport, cloud, providers, and the integrated suite.
- Support auditable, reproducible, tenant-aware integration and future modular deployment.

## 4. Non-goals

- Implementing every accounting domain in the initial foundation release.
- Turning QuantiFi into a ledger or reimplementing its formulas.
- Becoming a tax calculation, tax legal interpretation, tax filing, payroll, procurement, invoicing, banking, payment, inventory-management, or HRIS system.
- Starting with mandatory microservices, a shared database, or an event bus.
- Treating a report template or calculation as proof of statutory compliance.
- Inferring jurisdiction, framework eligibility, accounting treatment, rates, or legal policy from a locale or entity size without an authoritative versioned rule.
- Reproducing copyrighted IFRS, PFRS, US GAAP, IPSAS, or other standards text in the package.

## 5. Architecture approaches

### A. Broad, layered Accounting Engine — selected

One independent accounting package with domain-specific modules, framework packs, application use cases, and ports. It owns accounting records and workflows while reusing QuantiFi and MajikMoney. Philippine and international requirements are delivered as separate versioned profiles and reporting overlays.

Trade-off: requires careful domain boundaries and phased delivery, but preserves reuse, global compatibility, and future independent installation.

### B. General-ledger-only package

Build the chart of accounts, journals, posting, ledger, and trial balance only, leaving the wider accounting disciplines to separate packages.

Trade-off: provides the smallest initial core, but does not meet the intended comprehensive accounting-domain roadmap. General-ledger foundations remain the first implementation slice, not the final product boundary.

### C. One combined finance and compliance package

Place accounting, tax computation, costing, payroll, budgeting, invoicing, and regulatory filing in one SDK.

Trade-off: appears convenient for consumers but contradicts the ecosystem ownership model, duplicates domain capabilities, creates heavy dependencies, and limits independent reuse. Rejected.

## 6. Logical layers

1. Calculation and money foundations: QuantiFi and MajikMoney.
2. Accounting core: accounting entities, records, invariants, accounting policy contracts, application use cases, ports, and domain events.
3. Framework packs: global and jurisdictional accounting-framework requirements, editions, effective dates, transitions, and presentation/disclosure mappings.
4. **In-package adapters:** domain-owned persistence, source-system, reporting/export, and framework integration adapters, exposed through explicit opt-in subpaths.
5. **Suite/application composition:** authorization, tenant provisioning, APIs, jobs, user interfaces, deployment, and cross-engine orchestration.

The package root remains usable with only mandatory QuantiFi and MajikMoney dependencies. First-party adapters are shipped in this repository/package rather than separate official adapter repositories or npm packages by default. Optional provider/source SDKs are isolated behind opt-in subpaths and optional peer dependencies; no optional SDK is eagerly loaded by the root facade.

## 7. Source layout

All accounting core implementation remains under `src/core`. On the Wave I implementation branch, the source layout is `common/`, `domains/`, `engine/`, `persistence/`, and `utils/`. The domain folders are physically grouped under `domains/`; the shared kernel and persistence remain outside that directory. The application client and developer utilities occupy their own layers:

~~~text
src/
  index.ts
  accounting-engine.ts
  core/
    common/
    domains/
      index.ts
      [existing accounting domain folders]
    engine/
      index.ts
      client.ts
      client.contract.ts
      client.types.ts
      client.state.ts
    utils/
      index.ts
      [implemented builder/parser/inspector/migration helpers]
    persistence/
    index.ts
~~~

The root facades remain `src/index.ts` and `src/accounting-engine.ts`. `common` remains the lowest-level shared kernel. `domains` owns independently reusable accounting capabilities and exports implemented domains through one barrel. `persistence` remains provider-neutral infrastructure outside `domains`. `utils` is a higher-level DX layer that composes authoritative domain APIs; domain implementations must never depend on it. `engine` is the application-facing composition/lifecycle layer and must not become a dependency of any domain.

The package paths on this branch are `.`, `./domains`, `./utils`, `./client`, `./persistence`, and the existing opt-in persistence provider paths. Individual domain package subpaths have been removed without deprecated aliases; root named exports and persistence/provider paths remain. The source/API change is on the implementation branch and requires full local typecheck, unit-test, build, and packed-consumer verification before merge.

Dependency direction: `common` is lowest-level; domains depend on common, QuantiFi and MajikMoney; persistence depends on common/domain contracts; utils composes common/domains; engine composes common/domains/persistence/utils; and the root facade composes public barrels. No core module imports the package root, and no circular dependency is permitted.

First-party adapters remain in this repository/package. Durable providers live under `persistence`, domain-owned adapters with their domain, and reporting/export adapters with their owning integration surface. Optional third-party SDKs must not leak into mandatory core dependencies or be eagerly loaded by the root facade. Consumer-owned custom adapters remain supported.

## 8. Accounting ownership

Accounting Engine is the system of record for posted accounting entries and accounting balances within each configured book. Operational systems own the commercial or operational transaction that caused a posting. Accounting receives validated posting instructions, enforces journal invariants, and records immutable posting history.

The accounting core owns:
- Chart of accounts and account hierarchy.
- Journal lifecycle, validation, approval state, and posting batches.
- Balanced postings, ledger balances, and account activity.
- Accounting periods, opening balances, period close, adjustments, and reversals.
- Trial balance and financial reporting projections.
- Accounting-specific subledgers and supporting schedules where included in this package.
- Framework-aware accounting policies and presentation/reporting projections.

It does not own invoice, order, employee, bank-account-provider, payment-provider, tax-rule, or inventory-quantity source-of-truth records.

### Period control and posting boundary

Accounting Foundations owns immutable fiscal-period references and their date boundaries. Accounting Periods and Close owns a separate, versioned operational control for a (bookId, periodId) pair. It records open/soft-closed/closed state, explicit cutoff instants, and append-only close/reopen events without mutating the underlying fiscal calendar.

Journal Accounting continues to own journal content, approvals, posting batches, and reversal lineage. A posting request may carry a period-scoped adjustment authorization or approved close-checklist reference. The persistence adapter must read the current period, authorization, and checklist snapshots and enforce the posting policy inside the same atomic commit boundary that writes posted journal and reversal snapshots. An application preflight check alone is insufficient because it can race a concurrent close.

A registered soft-closed period admits only adjusting/reversal journals named by a currently approved authorization, or closing journals backed by an approved checklist for that same book and period. A hard-closed period rejects every new posting. Reopening requires a reason and external source authorization reference. A period with no registered control preserves legacy posting behavior and makes no close/cutoff guarantee; consumers must register controls before relying on them.

Recurring journal schedules are reusable date-generation instructions that point to externally owned templates. The core produces bounded, deterministic occurrence descriptors only; it does not create journal IDs, approve, or post journals. Accrual/deferral amounts and recognition decisions remain explicit caller-supplied accounting inputs.

### Financial accounting policy and reporting projection

Financial Accounting stores caller-supplied, effective-dated recognition and measurement policy references scoped to entity, ledger book, accounting basis, subject, and policy kind. Approval and supersession are immutable lifecycle events. Resolution is exact-scope and returns exactly one approved effective reference or a typed error; no framework rule or fallback is inferred.

Financial Reporting consumes complete Trial Balance snapshots, explicit chart-version account mappings, caller-supplied cash-flow movements, approved policy references, and external note metadata. It generates the statement of financial position, income statement, cash-flow statement, and statement of changes in equity, with up to five comparative period columns. All columns must share entity, book, basis, currency, and Trial Balance stage.

The presentation side and amount basis are always explicit in each account mapping. The engine never infers statement placement from account name/type/normal balance. Every postable account in a used chart version must be mapped or explicitly excluded with a reason. Account/dimension-filtered Trial Balances are rejected; dimension-grouped rows may be summed back to account scope.

Cash-flow classifications are not derivable from Trial Balance totals. A consumer supplies each operating/investing/financing movement with positive MajikMoney amount, direction, activity line, and source reference. Opening/closing cash comes from explicit account mappings. The projection reports cash-flow and caller-defined reconciliation results without modifying values.

Generic policy and mapping metadata are not an implementation of PFRS, IFRS, US GAAP, IPSAS, or regulator requirements. Concrete framework-specific presentation and disclosure rules remain in selected framework packs, with source/edition/effective-date evidence.

## 9. Integration and dependency direction

Allowed:
- Accounting Engine depends directly on QuantiFi and MajikMoney.
- Consuming applications depend on Accounting Engine public exports.
- First-party adapters translate external records to accounting-owned posting contracts and are shipped as opt-in modules in this package.
- Suite composition may use multiple independently installed engines.
- Framework packs may depend on the stable public contracts of the accounting core.

Prohibited:
- Circular engine dependencies.
- Direct imports of sibling engine internals.
- Direct reads or writes against another engine's database.
- Dependencies from QuantiFi back into business engines.
- Mandatory direct dependencies on MajikProduct, MajikService, MajikSubscription, Tax Engine, Costing Engine, Payroll, Budget, or other peer engines.
- Database, UI, HTTP, cloud, broker, or provider dependencies in accounting core.
- Treating an event stream as a substitute for a documented query or consistency contract.

Peer engines integrate through narrow contracts. Examples:
Budget Engine consumes accounting actuals from Accounting Engine; the dependency is one-way (`Budget Engine -> Accounting Engine`). Any adapter/bridge that combines both belongs on the Budget Engine side or in consuming-application composition, never as a callback hosted by Accounting Engine.
- Tax Engine supplies a selected tax result or validated accounting posting instruction; Accounting records tax-related balances but does not choose tax law.
- Costing Engine supplies cost objects, allocations, or valuation results through a port; Accounting records the resulting accounting effects but does not own the enterprise cost model.
- Payroll supplies approved pay-run posting instructions; Accounting does not own employee records or payroll calculations.
- Budget Engine depends on Accounting Engine and consumes processed posted actuals and accounting context through public query contracts; Accounting Engine never imports, calls or hosts Budget Engine classes/functions/adapters.
- Financial Modeling consumes actual ledger information through documented query contracts; forecasts do not create accounting postings.
- Commercial SDKs supply transaction context through optional adapters; catalogue definitions and forecasts alone never create postings.

## 10. Core accounting invariants

- A posted journal balances under the selected book, currency, and posting rules.
- Currency-bearing amounts use MajikMoney.
- Monetary arithmetic does not use binary floating-point.
- No implicit currency conversion or exchange-rate selection occurs.
- Posted history is append-only; corrections use reversal and adjustment workflows.
- Each posting is bound to an entity, ledger book, accounting period, accounting date, source reference, and idempotency key as applicable.
- Transaction date, document date, effective date, accounting date, and processing timestamp remain distinct.
- Multi-currency records distinguish transaction, functional, and presentation/reporting currencies.
- Accounting policy, framework profile, and rule pack selection are explicit and versioned.
- Framework-specific outputs retain framework edition, effective date, policy version, source references, and assumptions.
- State-changing operations carry actor, source, correlation, causation, and audit context where applicable.
- Reconciliation, close, and approval workflows retain status history and evidence references.
- Registered period controls gate journal posting by cutoff and lifecycle state inside the adapter's atomic commit boundary; a hard close blocks all new postings.
- Inputs and batch sizes are bounded; untrusted external data is validated at the boundary.
- Sensitive accounting data is minimized in logs and diagnostics.

## 11. Multi-book and reporting-basis model

The engine must support separate ledger books or controlled adjustment layers for different reporting bases when an entity has legitimate parallel reporting needs. A book is associated with an explicit accounting basis, currency context, and selected framework profile. Shared source transactions may be mapped to multiple books only through explicit posting instructions and tested mapping policies.

Framework conversion must never silently rewrite historical postings. Differences between reporting bases are represented through traceable adjustments, mappings, or separate books. The application must decide whether a use case needs separate books or an adjustment layer.

A framework profile is not a journal template. The chart of accounts and posting model remain reusable; framework packs define applicable policy metadata, accounting treatments where implemented, financial-statement presentation, disclosure mappings, and transition requirements.

## 12. Framework and jurisdiction support

The framework registry must support:
- Framework identity and jurisdiction.
- Standard setter or competent authority.
- Framework family and edition/version.
- Publication, adoption, effective-from, and effective-to dates.
- Early application availability and transition provisions.
- Entity and industry applicability metadata.
- Local modifications, interpretations, reliefs, and regulator overlays.
- Source references and provenance.
- Supported requirements, known exclusions, and validation evidence.

Initial Philippine architecture targets include full PFRS Accounting Standards, PFRS for SMEs, PFRS for SEs, the amended cooperative reporting framework, and public-sector IPSAS with Philippine Application Guidance. International architecture must accommodate IFRS/IAS and future US GAAP or other jurisdiction packs.

BSP prudential reporting, Insurance Commission reporting, SEC submissions, COA reports, and BIR books-of-accounts requirements are represented as regulatory/reporting overlays or adapters, not interchangeable accounting-framework families.

The applicable framework and regulatory obligations must be validated against authoritative, current sources before an implementation is released. See FRAMEWORK_SUPPORT.md and PHILIPPINES_ACCOUNTING_LANDSCAPE.md.

## 13. Public API and documentation

Public exports are intentionally curated through src/accounting-engine.ts and src/index.ts. Internal deep imports are unsupported. Public types, classes, functions, enums, and methods require useful JSDoc covering meaning, inputs, outputs, currency, timing, conventions, assumptions, failure cases, limits, and framework scope.

Each implemented domain must have a dedicated README. The API reference and package export map must change together. Examples must use APIs that exist in the release, not roadmap placeholders.

## 14. Testing and release quality

Vitest is the test runner. The target test categories are unit, integration, contract, architecture, and security. TypeScript remains strict, with exact optional properties and unchecked indexed access checks.

The release gate must include typecheck, Vitest, build, architecture checks, package-tarball verification, and consumer import tests. Initial repository foundation tests must not imply accounting functionality that has not been implemented.

## 15. Delivery strategy

Build general-ledger foundations first, then deliver independently testable vertical slices. Each phase adds its own domain documentation, tests, curated exports, and migration/compatibility notes. The complete sequence is in IMPLEMENTATION_ROADMAP.md.

## 16. Sources and design lineage

- QuantiFi ecosystem architecture: https://github.com/jedlsf/quanti-fi/blob/main/docs/architecture/MAJIKAH_FINANCE_ENGINE_ECOSYSTEM.md
- QuantiFi commercial SDK integration: https://github.com/jedlsf/quanti-fi/blob/main/docs/architecture/MAJIKAH_FINANCE_ENGINE_COMMERCIAL_INTEGRATIONS.md
- QuantiFi calculation domains: https://github.com/jedlsf/quanti-fi/tree/main/src/core


## 17. Wave C — subledger, management, and project accounting contracts

Wave C introduces bounded vertical slices above the immutable General Ledger rather than additional sources of truth for operational transactions.

### Shared subledger boundary

Subledger modules retain their own accounting-side source snapshots and expose `SubledgerControlBalance` positions. The common reconciliation function compares those positions against caller-supplied complete General Ledger history. It does not bypass the persistence port or mutate journal/ledger records. Signed balances are debit-positive and credit-negative minor-unit strings; the result is exact GL-minus-subledger variance and retains contributing journal-line lineage.

Source provenance is part of the accounting contract: system/type/identifier/version, record version, event ID, source fingerprint, capture timestamp, actor, and optional correlation ID. A `SubledgerJournalLink` identifies the exact posted journal, line, batch, book/entity/basis, accounting date, amount, side, and originating source event.

### Domain schedule boundaries

Accounts Receivable and Accounts Payable reuse immutable open-item mechanics for outstanding balances, idempotent settlement allocations, aging, and control-balance calculations. Cash and Bank Accounting imports source statements and evaluates caller-selected GL candidates; it does not connect to bank APIs or guess matches.

Fixed Asset, Inventory, Revenue Recognition, and Expense Accounting accept explicit caller-supplied policy references and planned amounts. Their APIs validate limits, currency, dates, schedule totals, and journal evidence, but do not choose framework treatment, valuation methodology, useful life, performance obligations, accrual assumptions, or tax treatment. Operational master records remain external.

### Management, cost, and project views

Management, Cost, and Project Accounting project actual posted ledger facts. Account category, positive debit/credit side, center/project dimension, and reporting window are explicit. Output preserves journal IDs, line IDs, posting batch, date, side, exact signed amount, and source fingerprint. A view must not quietly turn forecasts, budgets, estimates, or allocations into actual accounting facts.

### Dependency direction

All Wave C domain modules depend on Accounting Engine core contracts and MajikMoney. QuantiFi remains the reusable calculation foundation. Costing, tax, HR/payroll, budget, project execution, bank connectivity, procurement, and product/service/subscription systems integrate through source references and optional adapter boundaries; none becomes a required runtime dependency.


## 18. Wave D — specialized accounting and group reporting

Wave D extends the accounting core with bounded policy-driven records, not automatic standards interpretation. Milestone 10 includes the merged PR #31 public Foreign Currency Accounting module for exact rational conversion, source/policy evidence, and caller-classified remeasurement, plus the merged PR #32 Lease Accounting module for QuantiFi XNPV commencement measurement, ROU cost adjustments, and subsequent schedule/journal-link validation. Full FX/lease lifecycles and qualified review remain open; external tax assessment capture is still an internal prototype, and financial-instrument measurement/ECL is not implemented. Milestone 11 keeps two separate domains: PR #33 merged public Intercompany Accounting records for scoped reciprocal balances, source ingestion replay protection, confirmations, partial settlements and mismatch-preserving matching; PR #34 proposes public Consolidation Accounting with complete date-pinned member snapshots, caller-applied method evidence, recomputed FX and posted elimination lineage for point-in-time balance projection. Legal control, method selection, ownership/NCI, comprehensive translation/CTA, elimination generation/reversal and consolidated statements remain open. Milestones 12–13 provide metadata-only specialized-framework and regulator-overlay catalogues, fund/nonprofit/cooperative/government and sector measurement records, and output artifact manifests.

### Authority, source and date semantics

Every specialized record is tied to an explicit policy, authority/source reference, jurisdiction, scope and source-review date where applicable. Framework families/local adoptions remain separate from prudential/statutory/recordkeeping overlays. Issue date, publication date, legal effective date, early application, source-as-of date, compliance deadline and commencement date must not be collapsed.

### Ownership boundaries

Tax results are sourced from the Tax Engine. ECL, fair-value, actuarial, lease present-value, discount-rate, sector valuation and FX rate selection remain external unless a separately reviewed calculation provider is integrated. Group control and accounting method are supplied by a qualified process; the projection validates scope and linked source evidence but does not decide control or ownership.

### Compliance and review boundary

Metadata-only catalogues do not implement standards. Output manifests bind an artifact to sources and policies; they do not attest compliance or regulator acceptance. Any future framework/regulator output requires current authoritative source validation, effective-date and entity-scope rules, executable tests, documentation and qualified professional review.


## 19. Reporting, audit and reconciliation architecture

The current Financial Reporting APIs produce four mapped statement families: Statement of Financial Position, Income Statement, Cash Flow Statement and Statement of Changes in Equity. Trial Balance is implemented separately. Notes and Disclosures provides structured assembly and a separate assessment against a caller-maintained exact-version requirement set; Audit Support provides immutable evidence-register snapshots; Accounting Actuals supplies a revision-pinned complete posted-facts snapshot; MIS composes those actuals with explicitly sourced external series; and unified Reconciliation compares normalized sources with verified actuals while preserving exact variances and exceptions. Report-artifact manifests retain exact source snapshots and external renderer/storage metadata. The caller-maintained requirement set is not authenticated or certified by the SDK; source-specific integrations, durable-provider guarantees and report rendering/storage remain separate work. A generated report or internally reconciled balance is not an independent audit opinion. See [REPORTING_AND_ASSURANCE.md](REPORTING_AND_ASSURANCE.md).

The ten-report target, including Budget Report ownership, is captured in that design. Budget Engine remains the owner of budget records/calculations and depends on Accounting Engine for posted actuals. No reverse integration API is permitted in this package.

## 20. Jurisdiction and framework-pack model

Jurisdiction applicability is hierarchical, multi-valued and effective-dated. Framework adoption, regulatory/prudential overlays, recordkeeping overlays, specialist industry packs and reporting adapters are distinct extensions. Exact pack versions and source/transition evidence must be retained. See [JURISDICTION_AND_FRAMEWORK_PACKS.md](JURISDICTION_AND_FRAMEWORK_PACKS.md).

## 21. Accounting Actuals for downstream consumers

Accounting Engine is the source of processed accounting actuals: committed posted entries, GL/Trial Balance balances and movements, account/chart mappings, dimensions, periods, currencies, reversal lineage, source fingerprints and completeness metadata. Downstream Budget Engine may consume these APIs; it owns budget versions, approvals, commitments, forecasts and budget-versus-actual calculations. Any bridge is Budget-side or application-owned. See [ACCOUNTING_TO_BUDGET_ENGINE.md](ACCOUNTING_TO_BUDGET_ENGINE.md).

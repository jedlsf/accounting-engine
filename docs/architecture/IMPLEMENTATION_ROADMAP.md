# Accounting Engine Implementation Roadmap

> Status: Phases 0–6 are implemented and merged (Wave B in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9)). Wave C Milestones 7–9 are implemented in the current consolidated branch. Package typecheck/test/build evidence, packed-consumer verification, provider guarantees, and accounting-domain review remain release gates unless recorded in the checklist.

## Delivery principles

- Build a working vertical slice before expanding a domain.
- General Ledger Foundations are the first accounting implementation; broad accounting coverage is the long-term package scope.
- Keep Tax, Costing, Payroll, Budget, Financial Modeling, Cash & Runway, and KPI capabilities as independent peer engines.
- Reuse QuantiFi and MajikMoney.
- Deliver accounting-framework support as reviewed, versioned packs.
- Each phase includes domain documentation, JSDoc, unit tests, integration/contract tests where appropriate, and curated public exports.
- Do not claim a framework or regulator's compliance beyond the verified and professionally reviewed scope.

## Phase 0 — Repository and architecture foundation

Deliver:
- Package identity @thezelijah/accounting-engine.
- ESM and strict TypeScript configuration.
- Vitest setup and baseline package tests.
- Direct dependencies on MajikMoney and QuantiFi.
- Root public facades src/index.ts and src/accounting-engine.ts.
- Domain map, framework strategy, Philippine source register, architecture, agent guidance, and roadmap.
- Public export and dependency-direction conventions.

Exit criteria:
- Package typechecks and builds.
- Vitest runs the foundation tests.
- Root entrypoints work from a consumer import.
- Package identity and required dependencies are verified.
- No accounting functionality is claimed prematurely.

## Phase 1 — Accounting foundations and chart of accounts

> Implementation status: Phase 1 was merged in PR #2. Code, domain documentation, public contracts, validation, factories, and unit tests are in main. Package typecheck/test/build and packed-consumer verification still need to be run in a network-enabled development environment.

Deliver:
- Legal-entity and ledger-book references.
- Accounting basis, functional currency, fiscal calendar, and period context.
- Account types, normal balances, account hierarchy, and posting controls.
- Versioned chart-of-accounts definitions and mapping references.
- Explicit source, actor, and audit metadata.
- Typed interfaces and stable validation errors for entity, basis, fiscal calendar, accounting period, dimension, ledger book, and resolved context.
- Immutable, detached factories for foundation definitions and context snapshots.
- Read-only adapter ports for foundations and chart resolution.
- Documented module scaffolds for planned later accounting domains, without placeholder runtime APIs.

Exit criteria:
- Invalid account structures are rejected.
- Books and account definitions are immutable/versioned where required.
- Currency and accounting context are explicit.
- Unit and contract tests cover account hierarchy and validation.

## Phase 2 — Journal accounting and double-entry posting

> Implementation status: Phase 2 was merged in PR #3. Journal contracts, exact balance validation, lifecycle transitions, reversals, posting-batch preparation, and the atomic idempotent JournalPostingPort are in main. The core port does not itself prove durable provider transactionality; provider implementations must demonstrate their own atomicity and concurrent uniqueness.

Deliver:
- Journal entry and journal line contracts.
- Debit/credit classification and balanced journal validation.
- Draft, submitted, approved, posted, rejected, and reversed lifecycle where applicable.
- Posting batches and idempotency keys.
- Source transaction references and posting audit metadata.
- Immutable lifecycle snapshots and append-only workflow history.
- Atomic posting-batch port with a ledger-book-scoped idempotency contract.
- Reversal journal creation with exact line-by-line references to the original.

Exit criteria:
- Unbalanced journals cannot post.
- Duplicate idempotency keys cannot create duplicate postings.
- A posted journal cannot be mutated or deleted.
- Cross-currency or cross-book balancing follows explicit book policy, never implicit conversion.

## Phase 3 — General Ledger, Trial Balance, and provider-neutral persistence

> Implementation status: Phase 3 was merged in PR #4. It adds journal-derived General Ledger postings, account activity/balance queries, opening-balance carry-forward, stage-aware Trial Balances, provider-neutral persistence contracts, and an isolated in-memory default. The repository checklist retains package and packed-consumer gates until their evidence is recorded.

Deliver:
- Append-only General Ledger postings projected one-for-one from committed journal lines.
- Idempotent ledger projection append and full-book rebuild from the latest committed journal snapshots.
- Account activity and balance queries with book, period, date, account, and dimension filters.
- Opening balances and carry-forward calculated from all posted journal history before the selected period start.
- Unadjusted, adjusted, and post-closing Trial Balances.
- Reversal-aware stage classification, exact debit/credit reconciliation, dimension filters, and dimension grouping.
- Provider-neutral JournalRepository and GeneralLedgerRepository contracts.
- AccountingPersistenceAdapter and `createAccountingStore({ adapter? })`.
- Fresh, instance-scoped in-memory persistence by default; custom providers implement the same public contract.
- Atomic journal posting/reversal persistence, idempotent ledger projection append, bounded cursor pagination, and revision-guarded rebuilds.
- No provider-specific database SDK or connection dependency in core.

Exit criteria:
- Each committed journal line projects to exactly one General Ledger posting.
- Ledger projection retries are idempotent; reused source batch IDs with different content conflict.
- Journal history remains authoritative and posted journal/ledger facts are immutable.
- Full-book projection rebuild is deterministic, atomic, and revision-guarded.
- Trial Balance debit and credit totals reconcile exactly when the underlying complete ledger history is balanced.
- Unadjusted/adjusted/post-closing inclusion rules, opening balance carry-forward, dimension filters, reversals, and period boundaries are covered by tests.
- Default stores are isolated from one another; custom providers can implement the same repository contracts.
- Package typecheck, Vitest, build, and packed-consumer verification pass in a network-enabled environment.
- Durable custom providers demonstrate transactionality and concurrent idempotency; the in-memory implementation is not presented as production persistence.

## Phase 4 — Accounting periods, adjustments, and close

> Implementation status: Consolidated implementation was merged in PR #5. Period-control, adjustment, checklist, recurrence, and persistence contracts plus focused tests are present in main. Runtime verification is not claimed; the full typecheck, Vitest, build, and packed-consumer gates still require actual evidence.

Deliver:
- Separate, versioned operational period-control snapshots keyed to the immutable Accounting Foundations book/period reference.
- Explicit `open`, `soft-closed`, and `closed` lifecycle states, append-only transitions, reasoned reopen events, actor/time audit, and optimistic versions.
- RFC 3339 normal-posting and adjustment cutoffs; time passing never silently changes period status.
- Period-scoped adjustment permissions naming the exact journal IDs, reasons, optional source period/date, evidence, and append-only approvals/rejections.
- Late-entry provenance that keeps the original/source accounting date separate from the target journal accounting date.
- Close checklist tasks, evidence references, reasoned waivers, submission, distinct approval thresholds, and hard-close gating.
- Posting-policy enforcement inside the persistence adapter's atomic journal commit boundary. Soft close admits only specifically authorized adjusting/reversal journals and checklist-approved closing journals; hard close rejects every new posting.
- Recurring journal schedules with daily, weekly, monthly, quarterly, and annual calendar frequencies, explicit month-end rules, bounded deterministic occurrence keys, and pause/resume/complete lifecycle.
- Provider-neutral period repository and isolated in-memory persistence with optimistic snapshot versions.
- Optional authorization/checklist references on journal posting items, included in the canonical request fingerprint.
- Public subpath/root exports, API documentation, domain README, ADRs, architecture/domain map, agent routing, roadmap, and checklist updates.

Explicit non-goals:
- Mutating Accounting Foundations period dates or creating a second fiscal calendar.
- Automatically calculating accrual/deferral amounts or deciding recognition/measurement policy.
- Automatically creating journal IDs, posting recurring journals, or synthesizing closing/retained-earnings entries.
- Tax computation, depreciation, impairment, allocation, inventory costing, FX remeasurement, or financial statement preparation.
- Database-specific implementations, authentication, role-based access control, or approval UI.

Exit criteria:
- Period-control snapshots validate against the exact immutable foundation period and use optimistic append-only transitions.
- Normal posting cutoff and period status are validated inside the same adapter transaction/mutation boundary as journal and reversal writes.
- A blocked post leaves all journal, reversal, and period snapshots unchanged.
- Soft-close adjustment posting requires an approved matching authorization that names the exact journal; authorization approval and posting respect adjustment cutoff.
- Hard close requires an approved checklist for the same book/period; closing journal posting is permitted only under the documented soft-close rule.
- Closed periods reject all new postings; reopen requires a reason and source authorization reference.
- Required close tasks cannot be submitted while pending; completion requires evidence; waiver requires a reason; distinct approvals meet the configured threshold.
- Late-entry source date and target journal date are validated separately; no automatic amount recognition/measurement is inferred.
- Recurrence dates are deterministic, bounded, timezone-independent, and tested for month-end, leap-year, interval, and skip/clamp behavior.
- Provider repositories reject stale versions and preserve immutable record definitions and event history.
- Phase 1–3 regression suite, Phase 4 tests, typecheck, build, and packed-consumer verification pass with evidence recorded.
- Durable adapters document/verify their own serializable transaction or locking guarantees; the default in-memory adapter is not represented as production persistence.

## Phase 5 — Financial accounting and reporting foundation

> Implementation status: Delivered and merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7). The scoped policy-reference and statement-projection APIs, focused tests, public exports, domain documentation, and architecture updates are merged. Runtime verification evidence and accounting-domain review remain separate release gates; merge status alone does not satisfy them.

Deliver:
- Immutable, effective-dated recognition/measurement policy references scoped to legal entity, book, accounting basis, subject, and policy kind.
- Explicit draft, approved, and superseded policy states with actor/time/reason and append-only lifecycle events.
- Exact-scope, no-fallback policy resolution with inclusive-start/exclusive-end date matching.
- Trial Balance query-scope metadata for account filters, dimension filters, group-by dimensions, and zero-balance inclusion.
- Versioned statement mapping sets with explicit statement-line hierarchy, chart-version account mappings, amount basis, positive side, reconciliation rules, and reasoned account exclusions.
- Full statement projections for statement of financial position, income statement, cash-flow statement, and statement of changes in equity.
- One-to-five comparative columns with common entity, book, accounting basis, functional currency, and Trial Balance stage; chart versions may differ only with explicit chart-specific mappings.
- Cash-flow movement inputs with explicit direction, activity classification, positive MajikMoney amount, and source reference; opening and closing cash come from explicit Trial Balance account mappings.
- Notes/disclosure metadata with external note source references, related statement lines, and supporting policy references.
- Exact signed minor-unit values using BigInt and MajikMoney magnitudes, account and source lineage, caller-defined reconciliation equations, and automatic cash-flow reconciliation.
- Root exports, package subpaths, domain READMEs, API documentation, agent routing, architecture decisions, masterplan, roadmap, and checklist updates.

Explicit non-goals:
- Implementing or interpreting PFRS, IFRS, US GAAP, IPSAS, tax law, or regulator reporting rules.
- Calculating recognition/measurement, accruals, deferrals, estimates, provisions, impairment, depreciation, lease measurement, or FX remeasurement.
- Inferring account-to-statement presentation, positive side, or cash-flow classification from account names, account types, or normal balances.
- Reconstructing a cash-flow statement from Trial Balance totals without source-classified movements.
- Generating journal entries, statutory disclosure text, published statements, or filing outputs.
- Claiming framework compliance based on generic mapping metadata or a successful mathematical reconciliation.

Exit criteria:
- Policy references validate scope, effective dates, immutable approvals, and event chronology; resolution is exact and fails on missing or ambiguous matches.
- Trial Balance scope metadata distinguishes filtering from dimension grouping, and filtered inputs are rejected by full-statement projections.
- Every postable account in every used chart version is mapped at least once or explicitly excluded with a reason.
- Comparative columns share entity/book/basis/currency/stage and use chart-version-specific mappings where charts differ.
- All statement signs are caller-defined through explicit mapping sides, with no inferred normal-balance or account-type presentation.
- Statement line aggregation, subtotals, totals, and reconciliation outcomes are deterministic and exact.
- Cash-flow statements use only explicitly supplied, source-referenced movements and mapped opening/closing cash balances.
- Notes, policy references, chart mappings, Trial Balance metadata, and cash-flow source references remain available in projection outputs.
- Record successful Phase 0–5 regression tests, typecheck, build, and packed-consumer verification for the merged package revision before treating the package as release-verified.
- Record accounting-domain review of statement sign conventions and example output before framework-specific profile claims are introduced.

## Phase 6 — Initial global and Philippine framework profiles

> Implementation status: Wave B / Milestone 6 is merged in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9). The catalogue remains metadata-only; it does not interpret standards or determine compliance.

Deliver (Wave B implementation scope):
- Immutable metadata-only profile catalogue for Full PFRS Accounting Standards, PFRS for SMEs Third Edition, PFRS for SEs, and the global IFRS Accounting Standards reference edition.
- Exact profile ID/version selection with jurisdiction and reporting-period date validation.
- Explicit early-application election for the PFRS for SMEs Third Edition and source-backed entity-eligibility attestations for PFRS for SMEs and PFRS for SEs.
- Source-backed standard-specific date review for Full PFRS and global IFRS, where a single profile effective date would be misleading.
- Financial Reporting integration that requires and retains the framework selection and accounting-basis identity/version separately for each comparative period.
- Boundary and immutability tests proving historical selections keep the originally selected profile and basis versions.

Exit criteria for this foundation:
- Every reporting column identifies its exact reporting profile and accounting-basis version, including its period and application mode.
- Profile, early-application, and standard-specific effective-date posture are explicit and tested.
- No latest-version fallback or silent jurisdiction inference occurs.
- Historical report columns retain immutable framework/basis selection snapshots.
- Sources and implementation limitations are documented.

Not delivered by this metadata milestone: standards interpretation; entity-eligibility determination; full recognition/measurement/presentation/disclosure requirements; transition adjustment calculations; automatic framework conversion; dual-book journal generation; statutory report completeness; or regulator overlays. Those capabilities require separately scoped framework packs, validated source research, representative accounting cases, and qualified professional review. This PR does not claim PFRS or IFRS compliance.

## Phase 7 — Receivables, payables, cash, and reconciliation

> Implementation status: Wave C branch adds shared subledger provenance and exact control-account reconciliation, AR/AP open-item APIs, and cash statement import/matching. Domain and runtime verification remain pending.

Deliver:
- Shared `SubledgerProvenance`, `SubledgerControlBalance`, and `SubledgerJournalLink` contracts with bounded validation.
- Exact debit-positive/credit-negative control-account reconciliation against caller-supplied complete General Ledger history, including exact variance and source journal-line lineage.
- Accounts Receivable and Accounts Payable immutable open items with explicit entity/book/basis/control-account/party/document/due-date/source context.
- Idempotent receipt and payment allocations, conflicting replay detection, outstanding balance validation, deterministic aging buckets, and receivable/payable control balances.
- Cash/bank statement import snapshots preserving source line, transaction date, value date, bank reference, source version, and provenance.
- Explicit statement-line matching against a caller-selected GL posting by context, control account, currency, exact amount, and expected debit/credit side.
- Public root and package subpath exports, dedicated READMEs, API reference, tests, and architecture/domain routing updates.

Explicit non-goals in this milestone:
- Customer, supplier, invoice, credit-note, purchase-order, procurement, collections, or payment lifecycle ownership.
- Payment execution, bank credentials, bank API connectivity, cash custody, or transfer initiation.
- Automatic journal generation, write-off policy, implicit currency conversion, or fuzzy statement matching.
- Provider-specific persistence or automatic queries of the GL repository from a subledger calculation.

Exit criteria:
- Receivable/payable control balances compare exactly with complete GL history using matching book/entity/basis/account/currency/date.
- Reconciliation retains source record and journal-line provenance and exposes non-zero variance without auto-correction.
- Identical settlement replays are idempotent; conflicting idempotency-key reuse and over-allocation fail.
- Aging uses an explicit as-of date and due date and is grouped by currency.
- Bank statement imports are immutable and bounded; only exact caller-selected GL matches are marked matched.
- Focused tests, full typecheck, full Vitest, build, and packed-consumer imports pass with evidence recorded before release verification is claimed.

## Phase 8 — Fixed assets, inventory, revenue, and expense accounting

> Implementation status: Wave C branch adds bounded asset, inventory, revenue, and expense snapshots/schedules with explicit policy references and journal-link evidence. It does not automate framework decisions or generate journals.

Deliver:
- Fixed asset register snapshots with explicit gross asset and accumulated depreciation accounts, gross cost, opening accumulated depreciation, residual value, useful life, depreciation method code, policy ID/version, and source provenance.
- Caller-calculated depreciation schedules with ordered period amounts, depreciable-base ceiling validation, and recognition links to posted journal facts.
- Inventory valuation snapshots supplied by the authoritative inventory source, with item/location, decimal quantity, carrying value, valuation method, policy version, and source provenance.
- Inventory issue accounting records with explicit supplied issue cost and inventory-credit / COGS-debit journal links.
- Revenue recognition schedules tied to external contract references, transaction price, policy version, per-period caller-calculated amounts, and posted recognition events.
- Prepaid/accrual expense schedules with explicit control and expense accounts, exact schedule totals, policy version, and posted expense-recognition links.
- Public root/subpath exports, module READMEs, API documentation, domain tests, and architecture/domain routing updates.

Explicit non-goals:
- Physical asset/inventory ownership, valuation method selection, cost layer calculations, impairment or useful-life judgement, purchase/warehouse operations, customer contracts, performance-obligation assessment, invoice/billing lifecycle, tax, or statutory disclosure.
- Automatically generating depreciation, inventory, revenue, or expense journals.
- Treating schedule creation as evidence that a method or policy is compliant with a selected framework.

Exit criteria:
- Schedule periods, versions, input amounts, currencies, dates, source records, and selected policies remain explicit and immutable.
- Planned totals and depreciable-base constraints are exact using MajikMoney/BigInt.
- Recognition events cannot exceed their planned schedule-line amount and must carry matching posted journal/source evidence.
- Inventory issues cannot exceed the referenced snapshot quantity and require explicit inventory/COGS journal links.
- Domain-specific control balances are supplied from authoritative snapshots and reconciled using the shared subledger contract; schedule-to-GL tests cover both balanced and out-of-balance cases.
- Focused tests, regression, typecheck, build, and packed-consumer imports pass with evidence recorded.

## Phase 9 — Management, cost, and project accounting

> Implementation status: Wave C branch adds read-only actuals projections for management centers, classified cost accounts, and project dimensions. Budgets, forecasts, enterprise costing, and operational project execution remain outside this domain.

Deliver:
- Versioned management centers mapped to explicit accounting dimension values.
- Explicit per-account management category and positive debit/credit side mappings.
- General Ledger-derived management views for a specified entity/book/basis and half-open accounting period, with source journal/line/batch IDs and source fingerprints.
- Actual cost account classifications and cost report rows with exact signed minor-unit totals.
- Standard/actual cost variance with caller-supplied standard-cost amount and source provenance.
- Project references mapped to explicit dimensions; project actual revenue, direct/indirect costs, WIP, and contribution projections.
- Public exports, dedicated domain READMEs, API reference, focused unit tests, and agent routing / architecture updates.

Explicit non-goals:
- Budgets, forecasts, approved commitments, operational KPIs, enterprise cost pools, allocation drivers, bill-of-materials, overhead absorption, resource planning, and work execution.
- Automatic account classification, dimension inference, budget-vs-actual policy, percentage-of-completion, or capitalization judgement.

Exit criteria:
- Management, cost, and project views use only matching posted GL facts and explicit context/date/dimension/account maps.
- Every included row retains exact original journal, journal-line, posting-batch, accounting-date, side, amount, and source fingerprint.
- Signed amounts and cost variances are calculated with exact BigInt minor units.
- Estimates, standards, classifications, and project mappings preserve source/version provenance.
- Tests prove no source line is omitted or duplicated within the selected scope and that provenance survives projection.
- Full test/typecheck/build/packed-consumer evidence is recorded before the Wave C exit condition is called release-verified.

## Phase 10 — Foreign currency, lease, financial instruments, and tax accounting

Deliver:
- Foreign currency accounting and explicit exchange-difference workflows.
- Lease accounting schedules and postings under selected framework versions.
- Financial-instrument accounting extensions where supported.
- Current/deferred tax accounting balances and reconciliation.
- Tax Engine integration ports without embedding tax law in Accounting Engine.

Exit criteria:
- Currency/rate/date conventions are explicit.
- Tax computations are sourced from selected versioned tax rules outside this engine.
- Framework-specific treatment and limitations are documented.

## Phase 11 — Intercompany and consolidation accounting

Deliver:
- Intercompany accounts, confirmations, settlement matching, and elimination journals.
- Group hierarchy, consolidation scope, translation and adjustment entries.
- Consolidated reporting projections and non-controlling-interest accounting metadata.

Exit criteria:
- Consolidation scope and ownership inputs are explicit.
- Eliminations preserve source references.
- Consolidated reports can be reproduced.

## Phase 12 — Philippine specialized framework and regulator packs

Deliver:
- CDA amended cooperative financial reporting framework support.
- IPSAS with Philippine Application Guidance and applicable COA government accounting mappings.
- BSP Financial Reporting Package and Manual of Accounts adapter.
- Insurance Commission/PFRS 17 reporting extensions.
- BIR books-of-accounts and computerized accounting records/export adapter.

Exit criteria:
- Each pack has current official source references and effective dates.
- Each overlay is distinct from the accounting framework.
- Regulator formats and recordkeeping status are not overstated as certification or approval.

## Phase 13 — Specialized accounting and further global frameworks

Deliver:
- Fund, nonprofit, government, cooperative, and specialized industry extensions.
- Agriculture/biological asset, insurance, financial services, extractive, utility, and other bounded sector modules.
- US GAAP and other global/local framework packs as prioritized and researched.
- Additional language, localization, and report presentation support where justified.

Exit criteria:
- Each specialized module has an explicit owner and non-goals.
- Framework source and professional review evidence are retained.
- Global compatibility does not require country-specific branches of the general ledger.

## Phase 14 — Production hardening and ecosystem integration

Deliver:
- Contract and consumer-install verification.
- Package-tarball and public export checks.
- Persistence adapter examples and event/inbox/outbox ports where needed.
- Tenant, authorization, observability, retention, and data minimization guidance.
- Optional adapter packaging based on actual independent consumers.
- Integrated suite workflows without coupling the core package to suite infrastructure.

Exit criteria:
- Standalone installation remains supported.
- Domain contracts do not depend on database or transport internals.
- End-to-end workflows preserve idempotency, provenance, and framework versioning.
- Published claims accurately match tests and reviewed functionality.

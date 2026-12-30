# Accounting Engine Implementation Roadmap

> Status: Waves A–C and Wave D Milestones 10–13 were merged through PRs #9–#11. Wave D prototypes remain internal/unexported and incomplete; PR #11 did not record final full typecheck/test/build or packed-consumer verification. Waves E–G add reporting/assurance, jurisdiction/framework-pack and one-way accounting-actuals integration, and production/ecosystem finalization.

## Delivery principles

- Build a working vertical slice before expanding a domain.
- General Ledger Foundations are the first accounting implementation; broad accounting coverage is the long-term package scope.
- Keep Tax, Costing, Payroll, Budget, Financial Modeling, Cash & Runway, and KPI capabilities as independent peer engines. Budget Engine depends on Accounting Engine; Accounting Engine exposes posted actuals and has no reverse Budget Engine dependency.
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

> Implementation status: Merged in PR #10. Shared subledger provenance/reconciliation, AR/AP open-item APIs, and cash statement import/matching are in the merged Wave C baseline. Package and release verification remains open.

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

> Implementation status: Merged in PR #10. Bounded asset, inventory, revenue, and expense snapshots/schedules with explicit policy references and journal-link evidence are in the merged Wave C baseline. It does not automate framework decisions or generate journals.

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

> Implementation status: Merged in PR #10. Read-only actuals projections for management centers, classified cost accounts, and project dimensions are in the merged Wave C baseline. Budgets, forecasts, enterprise costing, and operational project execution remain outside this domain.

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

## Phase 10 — Advanced accounting: foreign currency, leases, financial instruments, and tax

> Implementation status: Partial prototype. FX conversion/remeasurement and caller-valued lease schedule/recognition contracts exist in `src/core/specialized-accounting/foundations.ts`. A tax-assessment posting recorder exists, but its complete public input contract and dedicated domain module are not integrated. Financial-instrument accounting is not implemented.

### Foreign currency accounting

Deliver:
- Rational FX quote inputs using numerator/denominator strings, exact BigInt minor-unit conversion, caller-selected rounding and immutable remainder evidence.
- Source-backed rate provenance and an approved effective-dated currency policy.
- Explicit transaction, functional and presentation currency contexts; separate initial recognition, settlement, closing-rate remeasurement and foreign-operation translation.
- Explicit gain/loss and P&L/OCI classification under the selected, approved accounting policy.
- No hidden rate selection, market-data fetching or implicit currency conversion.

Current prototype boundary: supplied quote/policy/provenance can be used for conversion and a remeasurement difference. This is not a full PAS 21/PFRS implementation, settlement workflow, foreign-operation translation engine or verified public module.

### Lease accounting

Deliver:
- Immutable source contract/version reference and caller-supplied terms/assumptions.
- Initial right-of-use asset and lease liability values, ordered bounded schedule lines and explicit payment/principal/interest/depreciation amounts.
- Recognition only when supplied journal links match expected account, side, amount and accounting context.
- Future discount-rate evidence, term/options, incentives, initial direct costs, residual/guarantee assumptions, modifications and reassessments as separately versioned inputs.

Current prototype boundary: caller-valued schedule validation and journal-link checking exist. It does not calculate lease measurement, select discount rates, identify leases, interpret contracts or implement a complete PFRS 16/IFRS 16 schedule engine.

### Financial-instrument accounting

Deliver:
- Bounded supported instrument classes and explicit unsupported cases.
- Classification/measurement decision evidence, contractual cash-flow/business-model inputs, fair-value source, impairment/ECL evidence, derecognition and disclosure lineage.
- Separate policy/version records for classification, measurement, impairment, fair-value hierarchy and hedge relationships only when each behavior is implemented and reviewed.
- External valuation/risk outputs as sourced inputs; no market-data, trading, pricing or credit-risk platform.

Current status: no financial-instrument runtime contract is present. PFRS 9/IFRS 9, PFRS 7/IFRS 7 and PAS 32/IAS 32 must be resolved by exact local edition and reporting period before any behavior is claimed.

### Tax accounting

Deliver:
- Versioned external tax-assessment/result input with entity, jurisdiction, tax type, reporting period, tax-basis/temporary-difference references, source version and assumptions.
- Accounting-only reconciliation, tax-expense presentation and journal-linked recognition of the externally determined tax result.
- Narrow integration port to Tax Engine or authorized tax-advice process; no tax law or tax calculation inside Accounting Engine.

Current prototype boundary: a tax-posting recorder validates journal context, but its tax-assessment type is not yet a complete public contract. No tax computation, legal interpretation, return preparation or filing is implemented.

Exit criteria:
- Currency roles, rate source/quotation/type/date, rounding, policy version and source fingerprint are explicit and tested.
- Foreign-currency settlement, remeasurement and translation are distinct and historical results reproducible.
- Lease assumptions, schedules, modifications and posted journal links are complete and professionally reviewed.
- Financial-instrument coverage identifies supported classes and tested treatments; unsupported products fail closed.
- Tax Accounting accepts only authoritative, versioned external tax results and validates exact accounting context.
- Focused tests and qualified accounting review support the exact claimed scope.

## Phase 11 — Intercompany accounting and group consolidation

> Implementation status: Partial prototype. Reciprocal intercompany balance creation and matching exist in the shared Wave D file. Group scope, consolidation adjustments, eliminations, NCI and consolidated statements are not implemented in the reviewed source tree.

Deliver:
- Effective-dated group hierarchy/control/ownership references supplied by the authoritative corporate-structure system.
- Counterparty and reciprocal account mapping, source transaction, currency, book/basis/period, settlement/confirmation state and provenance.
- Matching at explicit entity-pair/transaction/account/currency/period grain; preserve mismatches, cut-off differences and reason codes without automatic correction.
- Separate consolidation-scope snapshots and consolidation-layer adjustments/eliminations linked to subsidiary source journals/lines.
- Translation adjustment references, ownership-change facts, NCI inputs and consolidated financial-reporting projections.

Explicit invariants:
- Subsidiary posted journals and entity GL projections remain immutable.
- Group membership/control is a versioned external input; the engine does not become the legal-entity master or decide control without approved policy.
- Elimination/adjustment events are balanced, reversible, idempotent and traceable to subsidiary source journals.

Exit criteria:
- Group and ownership scope is effective-dated and reproducible.
- Reciprocal balances can be confirmed, partially settled and reconciled without silent netting.
- Consolidated reports reproduce from immutable scope, subsidiary snapshots, elimination set, framework selections and translation evidence.
- Tests cover nested groups, entity exclusions, ownership changes, period/currency differences, elimination reversals and NCI.
- Qualified group-accounting review approves the supported consolidation treatment.

## Phase 12 — Philippine frameworks and regulator/recordkeeping overlays

> Implementation status: Partial metadata foundation. The Wave D catalogue contains metadata-only CDA/COA/IPSAS, US GAAP/IFRS, SEC, BSP, Insurance Commission and selected BIR source records. A government accounting-effect validator exists. No government/cooperative accounting rules or regulator schedule generators are implemented.

### Framework and public-sector packs

Deliver:
- CDA cooperative framework records with current amendment/supersession and effective-date evidence. The official CDA page marks MC 2022-25 as amended; inspect the current amendment before encoding eligibility or reporting behavior.
- IPSAS with Philippine Application Guidance under COA Circular 2021-004 and applicable government accounting manuals/mappings, separately from commercial PFRS.
- Government appropriation/allotment/obligation/disbursement control records linked to authoritative budget/treasury sources; no authority or availability is inferred.
- SEC-local PFRS adoption records and PIC Q&A metadata. SEC MC No. 22, s. 2026 is dated 22 July 2026 and adopts named pronouncements/PIC Q&As; each retains its own effective date and transition rules.

### Prudential and regulator overlays

- BSP bank FRP/MoA is a prudential/reporting overlay composed with the entity's accounting basis. BSP CL-2026-002 is dated 23 January 2026 and points to the bank FRP-MoA as of 31 December 2025; it is not a general GAAP profile.
- Insurance Commission CL 2025-04 (11 March 2025) covers insurers/professional reinsurers and requires PFRS 17 in AFS from 1 January 2027, with early application from 1 January 2025. CL 2025-05 separately addresses HMOs; keep their scope and report annexes distinct.
- BIR books/CAS/CBA, ORUS, e-invoicing and PTI are distinct recordkeeping/e-invoicing concerns, not accounting frameworks. RMC 123-2026 extends the relevant covered-taxpayer e-invoice deadline to 30 April 2027, with covered taxpayers beginning issuance on 1 May 2027; pilot taxpayers under RR 8-2022 remain under that separate requirement. RMO 34-2026 on PTI is dated 9 December 2026.
- Add each regulator schema/filing format as a separately versioned overlay/report adapter with entity scope, dates, outputs and limitations.

Explicit non-goals:
- No generic Philippine GAAP switch, automatic entity-eligibility decision, legal/tax advice, tax computation/return filing, portal submission, system registration, accreditation, permit status or regulator acceptance claim.
- A framework/overlay catalogue entry does not mean schedule generation, filing or compliance behavior exists.

Exit criteria:
- Every source record includes authority, instrument, issue/publication/effective dates, scope, jurisdiction, supersession/transition state, official URL, source-review date, supported feature and limitations.
- Exact historical versions are explicitly selected and retained by each report; no latest-version fallback.
- Cooperative and IPSAS/PAG profiles remain distinct from SEC/BSP/IC/BIR overlays and recordkeeping adapters.
- Tests cover effective-date/supersession and entity/regulator applicability boundaries.
- Philippine accounting/regulatory specialists review each claimed framework or regulator output.

## Phase 13 — Further specialist and global accounting

> Implementation status: Partial primitives and metadata only. Fund definition/balance and caller-valued specialist-measurement aggregation prototypes exist; dedicated nonprofit, cooperative, industry-specific and additional local-framework runtimes are not implemented.

Deliver:
- Fund accounting for unrestricted, donor-restricted, statutory-restricted and board-designated balances, source/use tracking, release conditions, interfund transfers and statements.
- Nonprofit accounting for donation/grant restrictions, program/function dimensions, fund releases and jurisdiction-specific statements; no donor CRM, grant administration or beneficiary system.
- Cooperative extensions only under current CDA source/eligibility rules and explicit exclusions.
- Separate industry packs for insurance, banking/financial services, agriculture/biological assets, extractives and utilities; each names its standard-setter/regulator, edition, entity class, dates, supported behavior, exclusions and qualified reviewer.
- US GAAP as a distinct FASB/ASC family; further local frameworks as jurisdictional adoptions rather than aliases of global IFRS.

Current prototype boundary: the fund helper calculates balances from supplied source-linked posted movements; the industry helper aggregates caller-valued amounts by sector/fact/currency. Neither implements industry measurement, nonprofit/cooperative rules or complete reporting packs.

Exit criteria:
- Every sector has a bounded owner, source-of-truth contract, effective-dated policies, exclusions and tests.
- Fund restrictions/releases reconcile to posted GL control accounts and preserve authority/source evidence.
- Each industry/jurisdiction uses an exact source version and has professional review before coverage claims.
- Additional framework packs do not alter universal journal and General Ledger invariants.

## Wave D cross-cutting delivery gates

- Preserve Accounting Engine / QuantiFi / MajikMoney / Tax Engine / Costing Engine / Budget Engine ownership boundaries.
- Use MajikMoney for all currency-bearing values and only public QuantiFi APIs for matching calculations.
- Require immutable, source-backed, effective-dated inputs for rates, lease assumptions, tax results, ownership/group scope, sector measurements and framework/overlay versions.
- Keep metadata catalogue, accounting validation, accounting calculation, regulator formatting and external filing as separate capability layers.
- Create focused domain modules and barrels; never leave package exports pointing at missing `index.ts` files.
- Keep API Reference, package export map, root README, core module map, tests and domain READMEs synchronized.
- Run checks on the final PR head and retain actual evidence; do not infer success from source code or previous commits.
- Record professional review separately from implementation and technical verification.

## Phase 14 — Reporting, audit and reconciliation completeness

> Partially implemented. Bounded Notes and Disclosures assembly, immutable Audit Support evidence-register and MIS composition foundations are implemented. Framework-pack applicability and completeness, expanded Cash Flow, unified Reconciliation, external MIS adapters/calculations and report artifacts remain planned; existing four-statement projections and bounded reconciliation primitives retain their documented limits.

Deliver:
- Framework/industry-pack disclosure applicability, required-note catalogues and complete disclosure coverage on top of the implemented structured assembly foundation. The foundation already records caller-calculated schedules, externally supplied facts, professional judgments and unsupported items with source and report links.
- Audit Support evidence references for requests, schedules, working papers, findings, proposed adjustments, management responses, and externally attributed auditor opinions/sign-offs. External evidence authenticity, independence, persistence, authorization, workflow transitions, and assurance remain outside the current foundation.
- Reproducible report artifacts with immutable inputs, source fingerprints, policy/framework/chart/mapping versions, generation metadata and reconciliation outcomes.
- Expanded Cash Flow Statement preparation (direct/indirect methods, non-cash adjustments, working capital and currency effects) only where supported by explicit source facts and reviewed policy.
- A unified Reconciliation Framework spanning bank, subledgers, assets, inventory, payroll/tax integrations, intercompany, suspense/clearing, migration balances and financial statements.
- Extend MIS reporting composition to downstream adapters/calculations for ledger-derived actuals and externally sourced operational KPIs. Budget/forecast results remain downstream Budget Engine data; the current foundation composes explicit series without calculating them.

Exit criteria:
- Each report type has deterministic fixtures, source-lineage tests, boundary/adversarial tests and clear unsupported cases.
- Audit-ready output is not represented as an independent audit opinion without external auditor evidence.
- Notes distinguish calculated schedules, supplied source facts and professional narrative judgments; structured assembly preserves unsupported items and preparer/reviewer state. Framework-specific completeness requires an authoritative pack and qualified review.
- Reconciliation preserves variance, exceptions and resolution evidence; it never silently forces balances.
- MIS output distinguishes actual accounting facts from budgets, commitments, forecasts and operational indicators.
- Qualified professional review is recorded before any standards-specific output claim.

## Phase 15 — Jurisdiction, framework packs and accounting actuals contracts

> **Status:** Initial public foundations implemented: effective-dated jurisdiction hierarchy/relationships, exact-version metadata pack manifests and selection, and a complete revision-pinned Accounting Actuals reader. Consumer-side adapters, durable-provider conformance and the remaining Wave E/G gates are open.

Deliver:
- [x] A hierarchical, effective-dated jurisdiction registry for global/supranational, country, subnational, territorial and local authority scopes.
- [x] Multiple jurisdiction relationships for entities, establishments, transactions, assets, tax events and reporting artifacts, with explicit scope and source evidence.
- [x] Distinct extension contracts for accounting framework, local adoption, regulatory/prudential overlay, recordkeeping overlay, specialist industry pack and reporting/export adapter.
- [x] Pack manifests with stable ID/version, exact Accounting Engine API compatibility, authority/source, jurisdiction/entity/industry scope, effective/transition dates, declared topics, limitations and test/review evidence references.
- [x] Exact historical pack selection and reproducible output; no implicit latest-version fallback.
- [x] A stable Accounting Actuals read contract for downstream engines, including Budget Engine: complete posted actuals with entity/book/basis/period/stage/account/chart/dimensions/currency, journal/reversal/source lineage and completeness/reconciliation metadata.
- [ ] Consumer-side adapter examples and contract tests. Budget Engine imports Accounting Engine; any application bridge is owned by Budget Engine or the consuming application.

Exit criteria:
- [x] Jurisdiction applicability is explicit and not inferred solely from locale, currency, address or legal form.
- [x] Framework adoption is distinct from regulator/recordkeeping obligations.
- [x] Pack compatibility and historical versions are tested and reproducible.
- [x] Actuals exclude draft/unposted facts, preserve reversals/adjustments and reject/identify incomplete scopes.
- [ ] Architecture checks prove no Budget Engine dependency, type, callback or adapter host exists in Accounting Engine.

## Phase 16 — Production hardening and ecosystem integration

Deliver:
- Contract and packed-consumer verification for the root and every supported public subpath.
- Persistence adapter expansion for every supported aggregate and derived read model, preserving immutable accounting facts and explicit rebuildable projections.
- Adapter conformance examples and tests for transaction atomicity, isolation, concurrency, idempotency, replay conflicts, versioning, cursor stability, recovery and migrations.
- Tenant, authorization, segregation-of-duties, observability, retention, privacy and data-minimization guidance.
- Optional persistence, source-system and reporting-adapter packages based on actual independent consumer needs.
- Integrated suite workflows without coupling the core package to suite infrastructure.

Exit criteria:
- Standalone installation remains supported.
- Domain contracts do not depend on database, transport or provider internals.
- Durable adapters demonstrate required provider guarantees rather than relying only on TypeScript interface conformance.
- End-to-end workflows preserve idempotency, provenance and framework versioning.
- Published claims accurately match tests and qualified review evidence.

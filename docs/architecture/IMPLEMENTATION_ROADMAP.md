# Accounting Engine Implementation Roadmap

> Status: Waves A–C and the PR #30 framework-family/jurisdiction-overlay foundation are merged. PRs #31–#38 deliver bounded public FX, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement domains; full Wave D lifecycle and external review gates remain open. Waves E–F deliver reporting, assurance, jurisdiction/pack and Accounting Actuals foundations. Waves G–H deliver the adapter framework, package verification, first-party SQLite/IndexedDB/PostgreSQL providers and shared conformance/recovery tests. **Wave I is implemented and merged in PR #40:** the source tree and public package entrypoints are consolidated under the shipped architecture. **Wave J is merged in PR #41** and provides documentation closeout, fail-closed local real-provider test requirements, manual runtime verification, real-browser/worker IndexedDB conformance, and packed-consumer integrity. Wave J adds no hosted build/test CI; CodeQL and Dependabot remain unchanged. **Wave K is drafted in `feat/wave-k-advanced-accounting-lifecycle`** and consolidates FX, Lease, Intercompany and Consolidation lifecycle extensions. Final-head software verification and qualified accounting review remain open.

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

> **Status:** PR #31 and PR #32 merged the bounded FX and Lease foundations; PR #37 added external tax-result evidence only. Wave K drafts FX initial recognition, open-item remeasurement/settlement, foreign-operation translation, and posted journal lineage; it also drafts lease effective-interest/depreciation schedules, modifications/reassessments, impairment, termination, and maturity disclosure snapshots. Final-head verification and qualified PAS 21/IAS 21 and PFRS 16/IFRS 16 review remain pending. Tax calculations remain external; financial-instrument accounting is explicitly deferred.

Deliver:
- [x] Extract FX into a domain-owned public module with typed quote/position/conversion/remeasurement contracts, source provenance, explicit rate convention, observed/effective dates, approved measurement-policy context, exact BigInt minor-unit math, and rounding-remainder evidence (merged PR #31; no new verification or professional-review result inferred).
- Define FX initial recognition, settlement, closing-rate remeasurement, and foreign-operation translation as distinct workflows; only conversion and caller-provided remeasurement inputs are in the bounded public slice.
- [x] **Wave K branch:** add initial recognition, open-item remeasurement/settlement, foreign-operation translation to an explicitly supplied presentation book, CTA worksheet residual, and exact posted-journal lineage.
- [ ] Run stale/conflicting-quote, large-value, partial/full settlement, liability-side, rounding-boundary and replay tests; validate translation worksheet completeness/rate basis; obtain qualified PAS 21/IAS 21 review.
- [x] Extract Lease Accounting into a domain-owned public module with approved policy scope, caller-selected payment/rate evidence, dated QuantiFi XNPV initial liability measurement, ROU cost adjustments, a fully payment-allocated subsequent schedule, and exact posted journal-link validation (merged PR #32; fresh verification and qualified review not inferred).
- Define and review the appropriate inclusion of variable/index-linked payments, purchase options, residual guarantees, termination penalties, initial direct costs, and restoration obligations; this PR stores caller-classified evidence and does not decide eligibility.
- [x] **Wave K branch:** add commencement journal proposal, rolling effective-interest schedule, straight-line/units-of-production depreciation, caller-decided modification/reassessment/index reset, caller-valued impairment, termination and maturity disclosure snapshot.
- [ ] Run the lease lifecycle tests, validate irregular/partial-period and discount-rate behavior, and obtain qualified PFRS 16/IFRS 16 review.
- [x] Explicitly defer financial-instrument accounting from supported package scope. No IFRS 9/PFRS financial-instrument domain or compliance claim is shipped; reconsider only through a separately sourced, bounded and professionally reviewed proposal.
- Keep tax law, classification/rate selection, tax calculation, returns, and filing in Tax Engine or an authorized process. Accounting consumes versioned results and validates scope and journal evidence.

Exit criteria: domain-owned modules, source/policy evidence, exact monetary behavior, journal links, adversarial tests, documentation, curated exports, packed-consumer verification, and qualified review.

## Phase 11 — Intercompany accounting and group consolidation

> **Status:** Intercompany Accounting (PR #33) and Consolidation Accounting (PR #34) are merged bounded domains. Wave K drafts date-pinned intercompany reconciliation runs, nested effective-dated ownership, exact ownership roll-up, immutable ownership-change history, NCI attribution, balanced elimination proposals/reversals, exact posted lineage and five-statement group projections. These are unverified until final-head tests/build/package checks run; qualified accounting review remains mandatory before compliance claims.

Deliver:
- [x] **PR #33 merged:** add entity-pair, book, basis, counterparty, account, transaction, period, functional-currency, original-date and as-of-date scope with approved policy and posted journal evidence.
- [x] **PR #33 merged:** support counterparty confirmations/disputes, partial settlement, exact outstanding recomputation, source idempotency and scoped import/replay.
- [x] **PR #33 merged:** add focused reciprocal-matching, period/currency mismatch, signed-variance, journal-link, confirmation, over-settlement and replay-conflict tests. The earlier maintainer run found three type errors and two test failures; later fixes were committed, but a fresh check on the final merged head was not reported.
- [x] **PR #34 merged:** extract Consolidation Accounting into a public domain with effective-dated scope, approved group policy, exact member/book scope and common accounting basis, common point-in-time cut-off and complete source-snapshot contracts.
- [x] **PR #34 merged:** require caller-applied method evidence, recompute foreign-currency amounts from exact closing quotes dated at the cut-off via the shared FX API, validate elimination-date membership and exact already-posted journal evidence, and return immutable deterministic balance projections.
- [x] **PR #34 merged:** add focused tests for parent/member scope, complete set coverage, common cut-off, FX recomputation and tampering, posted elimination evidence, duplicates and malformed nested values (tests authored; final-head run not reported).
- [ ] Record `npm run check` and packed-consumer verification on the final merged PR #34 head if a clean baseline is required; obtain qualified consolidation policy review.
- [ ] Keep legal control, method, ownership and NCI decisions externally resolved and evidenced; design nested groups, ownership changes, period-weighted memberships, CTA, elimination generation/reversal, and statement/disclosure consolidation as separately reviewed work.

Exit criteria: scope-compatible components, policy evidence, posted elimination lineage, and reproducible consolidated output.

## Phase 12 — Philippine frameworks and regulator/recordkeeping overlays

> **Status:** Framework Support and Jurisdiction/Accounting Packs contain versioned metadata and overlays. Government Accounting is a merged bounded public module from PR #36 for source-linked posted effects, approved policy, caller-supplied budget-control snapshots and exact availability calculations. It does not implement source-system authentication, authoritative budget execution, COA/PAG rules, government statements or regulator filing.

Deliver:
- Revalidate source records against current primary authority publications, amendments, entity class, scope, and effective dates.
- Keep Full PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting, IPSAS with Philippine Application Guidance, and COA manuals distinct.
- Keep SEC, BSP prudential FRP/MoA, Insurance Commission, CDA, and BIR tax/recordkeeping/e-invoicing as separate overlay scopes.
- Implement exact-version, effective-dated applicability and immutable historical source snapshots.
- Implement schedules only against official schema/version, approved entity scope, and reviewed mappings.
- Test amendments, supersession, dates, applicability, unsupported schedules, and reproducibility.
- Keep portal submission, accreditation, registration, e-invoice issuance, and legal compliance certification outside accounting core.

Exit criteria: authoritative sources, effective-date/entity-scope rules, tests, professional review, and explicit limitations.

## Phase 13 — Further specialist and global accounting

> **Status:** Fund Accounting merged as a bounded public domain in PR #35. Government Accounting merged separately in PR #36. PR #37 adds source-measurement-only Specialized Industry Accounting; no sector-specific treatment is implemented. PR #38 merged caller-defined restriction terms and conditions, approval attestations, paired transfer/release events and normalized fund-to-GL reconciliation. Nonprofit grant/donation accounting, cooperative member-capital/surplus behavior, authoritative government budget integrations, COA/PAG treatments and qualified review remain unimplemented or externally gated.

Deliver:
- [x] PR #38 merged: validate caller-defined restriction terms by source reference, effective window, required conditions and exact fund policy ID/version.
- [x] PR #38 merged: require source-linked evidence for every declared release condition and distinct release approver attestations separate from the requester.
- [x] PR #38 merged: record equal-and-opposite already-posted transfer/release movements between funds in one exact accounting scope and currency; prevent generic transfers from bypassing restricted-to-unrestricted release controls.
- [x] PR #38 merged: compare point-in-time fund projections with caller-verified, revision-pinned and normalized General Ledger control balances using exact minor-unit variance.
- [ ] Obtain qualified fund-accounting review and verify PR #38 on the final PR head before treating these workflows as reviewed or release-ready.
- [ ] Add source-authenticated fund statements and nonprofit/grant reporting only after reviewed requirements, source ownership, fixtures and explicit scope are established.
- Implement nonprofit donation/grant restrictions, program/function dimensions, release workflows, and jurisdiction-specific reporting.
- Implement cooperative member capital and patronage/surplus distribution from amended/effective authority records and explicit entity exclusions.
- Define separately reviewed insurance, banking, agriculture/biological assets, extractives, and utilities behavior.
- Add US GAAP and other local adoption profiles as distinct source-backed framework families.
- Require authority, version, entity class, effective dates, supported treatments, exclusions, fixtures, and qualified reviewer per specialist pack.

Exit criteria: each implemented pack passes source, applicability, test, documentation, consumer-import, and professional-review gates.

## Wave D cross-cutting implementation and release gates

The shared `src/core/domains/specialized-accounting/foundations.ts` now retains metadata-only framework/regulatory catalogues and report-artifact manifest helpers; its internal barrel is not a public API. Foreign Currency Accounting (PR #31), Lease Accounting (PR #32), Intercompany Accounting (PR #33), Consolidation Accounting (PR #34), Fund Accounting (PR #35), Government Accounting (PR #36), Tax Accounting evidence recording and Specialized Industry caller-valued measurements (PR #37) are merged bounded public domains. PR #38 merged Fund Accounting release/transfer/reconciliation workflows. The Tax and Industry modules do not implement tax calculations or sector-specific accounting treatments.

- Continue splitting the remaining prototypes into domain-owned modules and focused contracts.
- Reuse the approved/effective-dated Financial Accounting policy resolver and shared validation errors.
- Add provenance/effective-date contracts, immutable factories, deterministic/adversarial tests, JSDoc, and domain READMEs.
- Add only complete domains to curated exports and package subpaths.
- Preserve separate software-verification and professional-review gates.

## Phase 14 — Reporting, audit and reconciliation completeness

> **Status:** Wave E SDK foundation implemented by this consolidated PR. Notes and Disclosures assembly was merged in PR #13. This phase now includes explicit caller-maintained disclosure coverage assessment, Audit Support evidence registers, Accounting Actuals-backed MIS composition, unified Reconciliation, first-party source normalizers, immutable report-artifact manifests, and versioned reporting-snapshot repositories.

Delivered:
- Structured Notes and Disclosures assembly for caller-calculated schedules, external facts, professional judgments, and unsupported items, with exact report/line/policy/source links.
- Separate disclosure coverage assessment against a caller-maintained, exact-version requirement set recording authority source/version, catalogue revision, jurisdiction, entity class, effective dates and reviewer evidence. The result assesses the supplied set only; it does not authenticate the authority or certify legal/framework completeness.
- Immutable Audit Support evidence registers for requests, schedules, working papers, findings, proposed adjustment references, responses, and externally attributed opinion references. Assurance remains `not-assessed`.
- Accounting Actuals read model with complete journal-history/General Ledger consistency checks under stable revisions.
- MIS composition of complete actuals with explicitly sourced external KPI/planning/budget/commitment/forecast/scenario series. These series are not calculated by this package.
- Unified Reconciliation consuming a complete, reconciled Accounting Actuals snapshot from `readAccountingActuals`, with exact scope, revisions, account/currency variance calculations, explicit one-to-one references, and immutable unmatched/ambiguous/value-mismatch exceptions.
- First-party normalizers for Bank/Cash, AR/AP open items, Subledger control balances, Inventory, Fixed Assets, and Trial Balance. Financial-statement column reconciliation recomputes account-backed line values from the exact mapping-set and Trial Balance snapshots; external lines remain unassessed.
- Report-artifact manifests retaining scope, exact source snapshots, renderer/version, format, MIME type, byte size, SHA-256 digest and external storage reference. Rendering, upload and digest verification against bytes remain caller responsibilities.
- Versioned reporting snapshot repositories for reconciliation runs, disclosure assemblies/assessments, audit registers, MIS reports, and artifact manifests. The default/fallback repositories are process-local; first-party SQLite, IndexedDB, and PostgreSQL adapters provide provider-backed Wave E/F snapshot storage through the shared transactional snapshot driver.

Remaining:
- Official, source-backed framework/industry requirement catalogues, applicability rules, required-note mapping and qualified disclosure review. The coverage assessor does not curate or certify the caller's set.
- External integrations for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, bank APIs, and regulator platforms.
- Full provider conformance for every Wave E repository, including concurrent create/replay/conflict, rollback, namespace isolation, backup/restore and restart retention across the target database/runtime. The first-party providers implement snapshot storage, but complete deployment certification is not established by the package test suite alone.
- Renderer/file-store integrations, digest verification against actual bytes, retention/access controls, and regulator export/submission workflows outside the accounting core.
- Independent professional review for standards-specific reporting and any external audit/assurance evidence.

Exit criteria: all implemented report/reconciliation snapshots preserve exact scope and source revisions; unsupported or incomplete inputs remain visible; no balancing journal or automatic tolerance is introduced; disclosure completeness is limited to a source-versioned caller-maintained set; assurance is never self-certified; durable-provider and professional-review claims are evidenced independently.

## Phase 15 — Jurisdiction, framework packs and Accounting Actuals contracts

> **Status:** Wave F SDK foundations are implemented. The contracts include an exact-version authority-source registry, source date/currentness/review posture, declarative applicability evaluator over verified effective-dated facts, separate case-specific decision review, conformance fixture/observation comparison, 17 Philippine metadata-only pack blueprints across distinct overlays, Wave F snapshot repositories, and the downstream Accounting Actuals consumer contract. The default/custom-adapter fallback is process-local; first-party SQLite, IndexedDB, and PostgreSQL adapters persist these snapshots. All bundled Philippine source records remain `revalidation-required`; no executable Philippine applicability rules or qualified compliance claims are shipped.

Delivered in this phase:
- Keep framework/local adoption, regulatory/prudential, recordkeeping, specialist industry, and reporting/export packs distinct.
- Store exact authority and instrument references, official HTTPS host, date posture and key dates, amendment/supersession relationships, currentness assertion, source-review level, reviewer evidence, and limitations.
- Bind declarative applicability rule sets to exact pack/version, jurisdiction/version, entity class and effective window. Facts require explicit types, source references, effective dates, verification actor/time and evidence; decimal predicates use exact decimal-string comparison.
- Fail closed unless the rule set is professionally reviewed, exact source versions are marked reviewed-current and in scope, required facts are verified and cover the reporting period, matching rule outcomes agree, and an approved case-specific review is recorded.
- Compare conformance observations supplied by an external test runner against the exact suite fingerprints. The engine does not execute fixtures; a pass means only that the declared fixture set passed.
- Keep the Philippine source register and 17 pack blueprints metadata-only and separate SEC, BSP, Insurance Commission insurer/HMO, CDA, COA NGA/LGU/IPSAS-PAG, and BIR books/CAS/e-invoice overlays.
- Add versioned repositories for jurisdiction snapshots, pack manifests, authority-source registries, applicability rule sets/assessments, and conformance suites/assessments. The default implementation is process-local; first-party Wave H providers back the snapshot driver.
- Document the one-way Accounting Actuals consumer contract. Any actual Budget Engine adapter belongs downstream in Budget Engine or a consuming application; Accounting Engine must not host it.

Remaining gates:
- Revalidate each official source against the signed instrument and later amendments. Obtain qualified source-owner/professional approval for the exact rule set before it can be advertised as authoritative or used for definitive legal/accounting applicability.
- Add pack-specific adversarial fixtures as approved rules are authored. Generic conformance evaluation does not prove standards coverage or regulator accreditation.
- Implement and test a real downstream actuals bridge in its owning repository if required.
- Complete provider-specific Wave F repository conformance and real-runtime recovery tests. First-party SQLite, IndexedDB, and PostgreSQL adapters already provide the storage implementation; custom adapters that omit `jurisdictionPacks` still receive a process-local fallback.

Exit criteria: exact selections and source/rule versions are reproducible; approved decisions retain source/fact/reviewer evidence; conformance claims are bounded to declared fixtures; actuals consumer inputs retain explicit scope and lineage; no legal, regulatory, or assurance claim exceeds source-owner review.

## Phase 16 — Production hardening and ecosystem integration

> **Status:** Wave G PR #20 is merged. Wave H PRs #22–#26 add the SQLite snapshot foundation, `SQLiteAdapter`, `IndexedDBAdapter`, and `PostgreSQLAdapter`, with checksummed namespace backup/atomic restore. PR #27 merges reusable cross-provider conformance and restore-failure tests; PR #28 adds atomic reversal, stale source-history rebuild rejection, and SQLite/PostgreSQL interrupted-migration rollback/retry coverage. Maintainer-confirmed: the standard test suite and `npm run check` passed after PR #28 merged. Real-browser/worker and opt-in PostgreSQL integration, full provider conformance, and deployment recovery evidence remain pending; no provider is production-readiness certified.

### Wave H — durable provider implementations and conformance

Implement the first-party durable adapters in this repository and npm package, under `src/core/persistence/providers/` and opt-in public subpaths:

- `IndexedDBAdapter` for browser/worker environments.
- `SQLiteAdapter` for embedded/local Node deployments.
- `PostgreSQLAdapter` for server and managed relational deployments.

All providers extend `BaseAdapter` and implement the complete Journal, General Ledger, Period, Wave E reporting-snapshot, and Wave F jurisdiction/pack contracts. A provider may explicitly declare a narrower supported surface only when its public type and documentation make that limitation unambiguous; it must not silently fall back to memory for unsupported repositories.

**Current IndexedDB delivery:** the opt-in `/persistence/indexeddb` subpath uses browser/worker IndexedDB, a version-one checksummed object-store schema, exact MajikMoney minor-unit serialization, and native multi-store transactions for journal posting/reversal, period-policy checks, General Ledger append/rebuild, and Wave E/F snapshots. It provides deterministic bounded queries, revision-bound cursors, and checksummed logical namespace backup with atomic restore. The test suite uses `fake-indexeddb` to exercise separate adapter instances and rollback; this is useful integration coverage, not evidence of conformance across real browser engines. `durable` defaults to false, `crossProcessConcurrency` remains false, and quota/eviction recovery, browser/worker matrix testing, backup encryption, and production readiness remain open.

**Current SQLite delivery:** the opt-in `/persistence/sqlite` subpath includes the native Node `node:sqlite` wrapper, checksummed v1/v2 migrations, exact MajikMoney serialization, accounting-specific repositories, and namespace-scoped backup/restore. Backup is a logical export rather than a raw SQLite/WAL image; restore requires an exact schema match and atomically replaces only one namespace. Independent-connection, multi-process, contention, and full provider-conformance evidence remain open.

**Current PostgreSQL delivery:** the opt-in `/persistence/postgresql` subpath accepts an application-injected structural pool contract; `pg` is an optional peer and is not imported by the package root or generic persistence entrypoint. The transaction driver pins each callback to one checked-out connection, uses SERIALIZABLE isolation for accounting writes and REPEATABLE READ READ ONLY for deferred reads/backups, and retries PostgreSQL serialization failures, deadlocks, and uniqueness races with bounded attempts. The provider includes PostgreSQL-specific v1/v2 schema migrations protected by a transaction-scoped advisory lock, accounting-specific Journal/General Ledger/Period repositories, shared Wave E/F snapshots, exact MajikMoney serialization, bounded revision-bound queries, and checksummed logical namespace backup with atomic restore. The always-on driver tests use a scripted pool; real database tests are opt-in through `ACCOUNTING_ENGINE_POSTGRES_URL` (and a separate `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL` for cross-database restore). Server-version/pool matrix testing, independent-pool race conformance, crash/restart and managed-service recovery remain pending. Capabilities `durable` and `crossProcessConcurrency` default to false.


Provider requirements:

- Keep vendor clients and runtime-specific modules out of required dependencies, the package root, and the generic `/persistence` entrypoint. Publish provider-specific optional subpaths and peer/dependency guidance.
- Use provider-native transactions for posting batches, reversal pairs, period policy checks, ledger projection commits/replacements, and snapshot writes. Read/modify/write steps must share the same transaction and concurrency boundary.
- Enforce book-scoped `(bookId, idempotencyKey)` uniqueness, batch identity uniqueness, journal optimistic versions, ledger source identity uniqueness, projection revision checks, and sequential immutable snapshot versions with database constraints/transactions rather than process-local locks.
- Preserve exact MajikMoney minor-unit/currency data through a documented deterministic storage encoding and explicit rehydration. Never use floating-point amounts.
- Provide deterministic bounded queries and filter/generation-bound cursors. Reject stale cursors and unsupported query behavior; do not silently return partial history.
- Implement ordered, versioned, checksummed migrations. Serialize migration execution across independent instances, reject checksum drift, and make interrupted migrations safely retryable.
- Produce consistent backups under the provider's real snapshot/transaction mechanism. Validate the backup envelope and SHA-256 payload checksum before restore; restore atomically or into a quarantined target that is not exposed until verification succeeds.
- Sanitize diagnostics, health metadata, errors, and logs. Never expose credentials, connection strings, SQL parameters containing secrets, or raw provider clients.
- Keep Supabase, AWS, GCP, Firebase, MongoDB, and other integrations consumer-owned `BaseAdapter` implementations unless a separate concrete provider module is implemented and conformance-tested. Do not imply support merely because a provider can be configured.

### Provider conformance

PR #27 added `tests/conformance/persistence-provider-conformance.ts`, registered in `tests/unit/persistence-provider-conformance.test.ts` against two independent adapter instances sharing one namespace and backing store. PR #28 extends the suite with cross-connection atomic reversal posting (including the original journal's reversed status), exact reversal ledger rows, and stale source-history rebuild rejection. The shared contract also covers initialization/migration and health lifecycle, declared capability defaults, cross-connection idempotent journal posting, exact MajikMoney minor units, changed-request conflict, stale revision-bound cursors, General Ledger rebuild, immutable Wave E report-artifact replay/conflict/sequential versions, and soft-close policy enforcement with no partial journal commit.

Provider execution boundaries are explicit: IndexedDB currently runs through `fake-indexeddb` and is not evidence of real browser/worker behavior; SQLite uses separate connections to a temporary file when `node:sqlite` is available; PostgreSQL tests are opt-in through `ACCOUNTING_ENGINE_POSTGRES_URL` and require a real test server. The PostgreSQL cross-database backup/restore test additionally requires `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`. A skipped environment-gated suite is not passing evidence.

The provider-specific recovery tests inject a mid-restore write failure for IndexedDB and PostgreSQL; SQLite already has an injected trigger failure test. All assert that a failed restore leaves pre-existing namespace data intact. PR #28 also adds SQLite migration failure/retry coverage using a file-backed database and PostgreSQL migration failure/retry coverage using a temporary schema. Both fail after a migration has begun, verify provider-native transaction rollback, reopen the connection/pool, and retry the corrected versioned plan. The PostgreSQL test requires schema creation/drop privileges. These are controlled migration-error recovery tests, not proof of recovery from unexpected process or machine crashes.

Maintainer-confirmed: the standard test suite and `npm run check` passed after PR #28 merged. The shared suite runs as part of `npm test`; opt-in PostgreSQL conformance additionally requires the PostgreSQL environment variables and installed application-side `pg` client. The following are still required before provider certification:

- Two or more independent adapters/connections racing on the same book, journal, idempotency key, projection revision, and snapshot identity.
- Atomic all-or-nothing journal posting, reversal/original status updates, period authorization checks, and General Ledger projection replacement.
- Identical replay versus changed-payload conflict; optimistic version rejection; cross-instance isolation; deterministic query ordering; bounded pages and stale-cursor rejection.
- Source-history and projection revision protection, complete projection rebuilds, and rejection of missing, duplicate, orphaned, stale, or mismatched ledger rows.
- Snapshot sequential append, replay, conflict, detached immutable read, and transaction rollback.
- Migration ordering, checksums, concurrent migration attempts, and controlled migration interruption/retry. PR #28 adds rollback/retry tests for SQLite and PostgreSQL; execution against every target deployment remains pending.
- Consistent backup, corrupted-checksum rejection, restore verification, and recovery after actual process/runtime restart.
- Failure injection at transaction boundaries and process/runtime restart after committed and uncommitted work.

In-memory tests remain useful fast tests, but they do not satisfy provider conformance. Provider capability flags must match the behavior that has actually passed the relevant suite.

### CI and release evidence

The repository currently contains CodeQL analysis and Dependabot configuration, but no general hosted typecheck/test/build workflow. Maintainer-confirmed: the standard suite and `npm run check` passed after PR #28; retain provider-specific, real-browser, opt-in PostgreSQL, and deployment recovery evidence separately in `CHECKLIST.md`.

Exit criteria: all advertised provider subpaths build and import from a packed consumer without eagerly loading unrelated SDKs; each provider's actual transaction/concurrency/migration/backup/restore suite passes; operations and recovery guidance is published; no capability is marked complete based only on declarations, mocks, or in-memory behavior.


## Wave I — SDK architecture simplification and developer experience

**Status:** Implemented and merged in PR #40. Wave I's source layout and package entrypoints are shipped; final-head software verification and packed-consumer evidence are recorded separately in Wave J.

### Objective

Reduce architectural duplication and make the SDK easier to consume without removing accounting context, domain behavior, tests, persistence semantics, or root-level APIs.

### Delivered changes

1. **Domain relocation and export consolidation:** moved implemented domain folders under `src/core/domains/`, added one curated domain barrel, removed individual domain package subpaths without aliases, preserved root named exports, and retained persistence/provider entrypoints.
2. **Utilities:** introduced `src/core/utils/index.ts` and the `./utils` entrypoint for typed payload builders, parsers, inspectors, explicit versioned pure migrations/upgrades, and supported serialization. Utilities delegate to authoritative domain APIs and do not mutate persisted or posted accounting history.
3. **Application client:** introduced `AccountingEngineClient` and `AccountingEngineClientContract` under `src/core/engine/`, with async initialization, typed persistence/tax-evidence/overlay/customization configuration, immutable observable state, explicit resource ownership, and idempotent disposal. It is framework-neutral.

### Architecture constraints

- `common` and `persistence` remain outside `domains`.
- Domains may use common, QuantiFi and MajikMoney, but never engine, persistence or utils.
- Persistence depends on domain contracts and common; utils compose common and domain APIs; engine composes lower layers.
- Domain-specific accounting rules remain in their owning domains. Truly repeated cross-domain primitives belong in shared core code. Pure deterministic transformations remain pure.
- Tax configuration is limited to external assessment/evidence integrations; Tax Engine remains responsible for calculations and legal interpretation.
- README-only planned domains and prototypes remain outside the public domain barrel.

### Plan documents

- [Design](../superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md)
- [Domain/export consolidation](../superpowers/plans/2027-01-01-accounting-domain-export-consolidation.md)
- [Utilities](../superpowers/plans/2027-01-01-accounting-sdk-utilities.md)
- [AccountingEngineClient](../superpowers/plans/2027-01-01-accounting-engine-client.md)

### Implementation delivery criteria

PR #40 delivers the physical source layout and package export map; preserves implemented domains and root exports; exposes the `./domains`, `./utils`, and `./client` entrypoints; retains opt-in provider subpaths; enforces architecture dependency boundaries; and includes client lifecycle/ownership and utility edge-case coverage. Final-head verification of typecheck, the complete test suite, build, architecture checks, and packed-consumer imports is tracked as separate manual evidence in Wave J.

## Wave J — verification and release foundations

**Status:** In progress in consolidated draft PR #41. Verification is run manually by the maintainer; this wave does not add or modify hosted build/test CI. The existing CodeQL workflow remains unchanged.

### Objective

Establish a truthful, reproducible verification baseline after Wave I without treating a merge, a mock, or an unexecuted environment-gated test as evidence.

### Delivery slices

1. **Documentation closeout:** reconcile the root roadmap, masterplan, checklist, package README, architecture documentation and SDK migration notes with the Wave I implementation merged in PR #40.
2. **Manual verification/support matrix:** document exact Node versions, PostgreSQL configuration, browser engine, commands, environment variables, executed test groups, and provider limitations. Record only versions and guarantees that have actually been tested.
3. **Fail-closed real-provider tests:** opt-in local requirement flags make missing `node:sqlite`, the PostgreSQL client/URL, or a separate restore database fail the test run rather than silently skip.
4. **SQLite:** execute real native file-backed tests for independent connections, posting/reversal races, idempotency, transaction rollback, migrations, exact-money persistence, backup/restore and reopen; add subprocess evidence only where practical and deterministic.
5. **PostgreSQL:** execute real server and independent-pool conformance, SERIALIZABLE transactions, migration retry, namespace backup/restore and injected restore failure against a disposable test server/database pair.
6. **IndexedDB:** preserve `fake-indexeddb` fast tests and add a real Chromium browser suite with separate contexts and a dedicated module worker for native storage, concurrent transactions, schema upgrades, rollback, reopen and backup/restore.
7. **Package integrity:** verify every public `package.json#exports` entry from the packed tarball and prove optional `pg` remains outside core/non-PostgreSQL import paths.

### Manual verification protocol

The maintainer runs and records:

- `npm ci` and `npm run check` on Node.js 22.12.0, 24.x and 26.x. Enable `--experimental-sqlite` for Node 22.12.0 where required.
- Native SQLite integration suites with `ACCOUNTING_ENGINE_REQUIRE_SQLITE=1`.
- Real PostgreSQL integration/conformance with `ACCOUNTING_ENGINE_REQUIRE_POSTGRES=1`, `ACCOUNTING_ENGINE_POSTGRES_URL`, and a separate `ACCOUNTING_ENGINE_POSTGRES_RESTORE_URL`.
- Real Chromium browser and dedicated-worker IndexedDB tests via `npm run test:browser`.
- Packed-consumer verification for all declared public entrypoints and optional dependency isolation.

These flags fail closed; they do not provision services, run tests, or imply that a test group was executed.

### Constraints

- No new CI workflow and no changes to CodeQL or Dependabot.
- No package version bump or npm publication.
- No unrelated accounting-domain changes or speculative public API changes.
- Preserve the optional `pg` peer dependency; browser/test tools remain development-only.
- Keep `durable` and `crossProcessConcurrency` false unless the specific advertised guarantees are demonstrated.
- Controlled exception recovery is not power-loss/process-crash recovery. A local PostgreSQL service is not managed-service/failover certification. Chromium does not establish cross-browser or quota/eviction guarantees.

### Exit criteria

Every check is supported by final-branch evidence; the three Node versions have recorded `npm run check` results; real SQLite and PostgreSQL suites execute rather than skip; native Chromium and worker tests pass; all packed exports import; optional-provider isolation is proven; and all documentation accurately distinguishes implementation, software verification, source/professional review, and deployment certification.

## Wave L — Philippine framework source governance and activation

See [Wave L plan](../superpowers/plans/2027-01-01-wave-l-philippine-framework-activation.md). The in-progress branch adds append-only authority-source review events and refreshed 2027 framework metadata. Definitive applicability rules, regulator schedule catalogues, nonprofit/cooperative runtime workflows and qualified source-owner review remain explicit exit gates. BIR tax preparation and eBIRForms integration are out of scope.

## Wave K — advanced accounting lifecycle completion

**Status:** Drafted in `feat/wave-k-advanced-accounting-lifecycle` as one consolidated implementation. Final typecheck, full tests, build, packed-consumer verification and qualified accounting review are pending.

### Foreign Currency Accounting
- Initial recognition with caller-selected transaction-date quote, recognition policy, asset/liability classification, accounts and provenance.
- Open-item snapshots that apply later remeasurement before partial/full settlement, preserving carrying-value allocation, rounding, realized-difference P&L/OCI selection and idempotency.
- Foreign-operation translation from caller-attested trial-balance components using explicit closing/average/historical quotes and distinct presentation-book identity/policy.
- CTA is the balancing residual of the supplied worksheet; completeness of opening balances, income/expense, equity movements and consolidation adjustments remains a source-owner responsibility.
- Balanced unposted journal proposals and posted journal-lineage checks.

### Lease Accounting
- Commencement recognition proposal, rolling effective-interest schedules, straight-line/units-of-production ROU depreciation with exact allocation remainder.
- Caller-selected modification/reassessment/index-reset decisions and future cash flows, signed ROU adjustment, impairment from supplied recoverable value, termination and maturity disclosure snapshots.
- Separate-lease decisions are retained but creation/approval of a new lease record is caller-owned. Disclosure snapshots are not statutory notes.

### Intercompany and Consolidation
- Date-pinned intercompany reconciliation across supplied reciprocal balances with unmatched, duplicate, ambiguous, disputed/pending confirmation and variance exceptions.
- Nested effective-dated group ownership with exact rational multiplication, caller-owned control/method decisions, and append-only ownership-change evidence.
- NCI from explicitly identified net-assets, profit/loss or OCI attribution bases.
- Generic and reciprocal intercompany elimination proposals, explicit confirmation/exception choice, posted-lineage validation and reversal proposals linked to original journal-line IDs.
- Consolidated statement projections for financial position, profit or loss, OCI, changes in equity and cash flows, with explicit position and cash reconciliations.

### Guardrails and exit criteria
- Policy references/versions, quote and discount evidence, classification, ownership/control decisions, account/statement mappings, rounding, source provenance and completeness decisions remain caller-provided.
- The SDK produces balanced proposals; authorization, posting, persistence, period controls and access control remain application-owned.
- Run `npm run check` and packed-consumer verification on the final branch head; authored tests do not count as executed evidence.
- Obtain qualified review of applicable PAS/PFRS/IAS/IFRS requirements before making standards-compliance or statutory-reporting claims.
- No hosted CI, CodeQL or Dependabot changes are part of this wave.

See the [Wave K implementation plan](../superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md) and [progress checklist](../../CHECKLIST.md).

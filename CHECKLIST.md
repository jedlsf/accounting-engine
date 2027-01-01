# Accounting Engine Progress and Development Checklist

> **Baseline:** `main` includes Waves I–L (PRs #40–#43), and Wave M is in progress on `feat/wave-m-reporting-ecosystem-integration`. Wave M adds baseline report renderers and actual-byte storage verification, source adapter contracts, provider conformance helpers and the Accounting Actuals consumer envelope. Final-head software verification, independent provider evidence and downstream integration evidence remain separate gates.

## Wave L — Philippine frameworks and accounting-pack activation

- [x] Add an append-only authority-source review event and new registry snapshot version; retain previous source record versions.
- [x] Require qualification evidence and a professional-review level before a source can be marked `reviewed-current`.
- [x] Refresh the authority source register to 1 January 2027 while preserving all bundled entries as `revalidation-required` unless separately reviewed.
- [x] Add metadata-only framework profiles for the 2027 international IFRS reference, IPSAS with Philippine Application Guidance, and the CDA cooperative reporting framework.
- [ ] Execute Wave L authority governance and profile tests on the final branch head.
- [ ] Revalidate each FSRSC/SEC/CDA/COA/IPSASB/BSP/IC authority source against the signed instruments and current effective-date/transition provisions.
- [ ] Author exact-version applicability rules only after source-owner review, professional qualification evidence, golden fixtures and fail-closed negative cases are available.
- [ ] Implement and test regulator schedule/disclosure requirement sets for each supported SEC, BSP, IC, COA and CDA reporting context.
- [ ] Implement nonprofit and cooperative workflows with explicit ownership, source evidence, approved policy references and exact posted-journal lineage.
- [ ] Record qualified Philippine accounting/legal review for every enabled framework, schedule and sector workflow.
- [ ] Run `npm run check` and the packed-consumer verifier on the final branch head. The code authoring process has not executed these commands.
- [x] Exclude tax preparation from Accounting Engine Wave L. BIR records are limited to authority/recordkeeping source provenance; no eBIRForms dependency, tax-return model, tax calculation or filing workflow is in scope.

## 1. Current progress snapshot

### Delivered implementation

- [x] **Wave A — accounting system of record (Milestones 0–4):** package foundation, Accounting Foundations, Chart of Accounts, journals/double-entry posting, General Ledger, Trial Balance, provider-neutral persistence contracts with an isolated in-memory adapter, and period controls/close.
- [x] **Wave B — financial reporting foundation (Milestones 5–6):** effective-dated policy references, explicit chart-version statement mappings, four statement projections, comparatives, exact-version framework selection, extensible framework-family codes and explicit Accounting Basis family mapping for new profiles (PR #30).
- [x] **Wave C — subledgers and management accounting (Milestones 7–9):** AR/AP open items/allocations/aging, cash statement import/matching, fixed-asset and inventory records/schedules, revenue/expense schedules, and ledger-derived management/cost/project views.
- [x] **Wave D — bounded specialist domain foundations (Milestones 10–13):** PRs #31–#38 merge public FX, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement modules, including caller-evidenced fund restriction releases, paired transfers and fund-to-General-Ledger reconciliation. Full FX/lease and consolidation lifecycles, authoritative government budget integrations, COA/PAG treatments, financial-instrument accounting (deferred), nonprofit/cooperative workflows, sector-specific treatments and qualified reviews remain incomplete.
- [x] **Wave E — initial reporting foundations:** Notes and Disclosures assembly (PR #13), Audit Support evidence registers, Accounting Actuals read model, and MIS composition of actuals with explicitly sourced external series.
- [x] **Wave F — source-backed SDK foundations (PR #19 merged):** exact-version authority registry, fail-closed applicability, fixture conformance, 17 metadata-only Philippine pack blueprints, Wave F snapshot persistence and downstream Accounting Actuals consumer contract.
- [x] **Shared jurisdiction overlay architecture (PR #30):** abstract root, country/subnational/dependent-territory extensions, exact-version graph composition, explicit framework-family basis mapping, and independently selectable Philippines PFRS, SEC, BSP, IC, CDA, COA and BIR overlays.
- [x] **Wave I — SDK architecture simplification (PR #40):** implemented `src/core/domains/`, curated `./domains`, `./utils`, and `./client` entrypoints, preserved root and persistence/provider entrypoints, and documented the breaking import migration.
- [x] **Wave J — verification and release foundations (PR #41):** reconciled Wave I documentation, added a manual verification/support matrix, fail-closed local SQLite/PostgreSQL requirements, real-browser/worker IndexedDB harness, and isolated packed-consumer verification. Final manual runtime evidence remains a separate gate.

### Remaining delivery

- [ ] Complete Wave K final verification and obtain qualified source-owner/accounting review. The branch drafts FX recognition/remeasurement/settlement/translation, lease effective-interest/depreciation/modification/reassessment/impairment/termination/disclosure, intercompany reconciliation runs, and nested consolidation/ownership changes/NCI/elimination/statement workflows. Authoritative budget-source integrations, COA/PAG treatments, nonprofit/cooperative workflows and sector-specific treatments remain separate; financial instruments are deferred.
- [x] Deliver Wave E SDK foundations: unified source-versioned Reconciliation; built-in normalizers for existing accounting domains; a caller-maintained disclosure coverage assessment; versioned reporting snapshots with an in-memory default and first-party provider storage; and immutable report-artifact manifests.
- [ ] Complete Wave E external integrations, authoritative requirement catalogues, full reporting-snapshot provider conformance, file rendering/storage, and professional review before making framework/assurance claims.
- [x] Add source registry, exact source versions, official-host validation, explicit date posture, amendment/supersession links, currentness assertions, reviewer evidence, and limitations.
- [x] Add exact pack/version and jurisdiction/version applicability rule-set contracts with declared facts, bounded predicates, explicit effective windows, and case-specific review.
- [x] Fail closed for stale or out-of-scope authority sources, missing/unverified/undeclared facts, contradictory rule matches, and absent/rejected decision review.
- [x] Add external-runner conformance suite/observation comparison with passed/failed/not-run states and fixture-set-only claim boundaries.
- [x] Add a Philippine authority-source discovery register and separate SEC, BSP, IC insurer/HMO, CDA, COA NGA/LGU/IPSAS-PAG, and BIR books/CAS/e-invoice metadata-only pack blueprints.
- [x] Add process-local jurisdiction/pack repositories using the immutable version/replay semantics from Wave E.
- [x] Document Accounting Actuals consumer acceptance and one-way Budget Engine dependency; actual bridge implementation remains downstream-owned.
- [ ] Revalidate sources and obtain qualified source-owner/professional approval for any rule set before making a definitive legal/accounting applicability claim.
- [ ] Implement and test any actual Accounting Actuals bridge in Budget Engine or consuming-application composition; do not add it to this repository.
- [x] Deliver first-party SQLite, IndexedDB, and PostgreSQL providers for Journal, General Ledger, Period, and Wave E/F immutable snapshots, with opt-in package subpaths, checksummed migrations, and logical namespace backup/restore (Wave H PRs #22–#28).
- [ ] Complete real-runtime provider conformance and deployment recovery evidence. Wave J implementation merged in PR #41; its manual verification instructions remain separate. No hosted build/test CI is being added by maintainer request.

## 2. Cross-cutting invariants

- [x] Keep accounting domain implementation under `src/core`; keep root facades small and curated.
- [x] Group implemented domain implementations under `src/core/domains/` while keeping `common`, `persistence`, `utils`, and `engine` as separate layers (Wave I, PR #40).
- [x] Use QuantiFi public APIs for matching calculations/date operations and MajikMoney for all currency-bearing runtime values.
- [x] Preserve exact minor-unit arithmetic, explicit currency identity, immutable posted history, idempotency, source lineage, and bounded inputs.
- [x] Keep tax, enterprise costing, payroll, budgets, forecasts, banking/payment operations, and product/service/subscription source ownership with their respective systems.
- [x] Keep framework/jurisdiction/entity scope and effective dates explicit; do not infer applicability from locale, currency, address, or entity label.
- [x] Keep the Budget Engine dependency one-way: `Budget Engine -> Accounting Engine`.
- [ ] Every new public API has complete JSDoc, domain README, focused/adversarial tests, curated barrel, package export, and packed-consumer coverage.
- [ ] Every integration preserves source identity/version, accounting context, date/period, currency, classification, provenance, and failure/unsupported-state behavior.
- [ ] No integration silently creates journals, chooses policy, converts currency, or changes source-system records.

## 3. Wave A — accounting system of record

**Implementation:** merged in PRs #1–#5.

- [x] Accounting context, legal entity/book/basis/calendar/period/dimension and chart contracts.
- [x] Immutable journal lifecycle, exact double-entry validation, reversal lineage, and atomic posting-batch contract.
- [x] Append-only General Ledger projection, idempotent projection/rebuild, account activity, and stage-aware Trial Balance.
- [x] Period controls/cutoffs, adjustment authorization, close checklist/evidence/approvals, recurring occurrence descriptors, and reasoned reopen.
- [x] Isolated per-store in-memory adapter and provider-neutral journal/ledger/period repository contracts.
- [x] Implement provider-specific atomic posting/reversal, concurrent idempotent replay, transaction-bound period policy, migration, backup/restore, and stale-projection checks; shared conformance coverage is registered for each first-party provider.
- [ ] Complete real-browser/worker IndexedDB and opt-in PostgreSQL execution, independent-process/pool contention, unexpected crash/restart, failover, and deployment-specific recovery evidence before provider certification.

## 4. Wave B — financial reporting foundation

**Implementation:** merged in PRs #7–#9; extensible family codes, explicit basis-family mapping, and exact-version framework composition are delivered by merged PR #30. Framework catalogues remain metadata-only.

- [x] Add extensible framework-family identifiers.
- [x] Require an explicit Accounting Basis family for new framework families while preserving legacy mappings for existing PFRS/IFRS families.
- [x] Permit bounded country-subdivision jurisdiction codes in profile metadata.
- [x] Supply country-specific profiles through exact-version country/framework overlays.

- [x] Effective-dated policy-reference lifecycle and exact-scope resolution.
- [x] Explicit chart-version mappings and four statement projections: Statement of Financial Position, Income Statement, Cash Flow Statement, and Statement of Changes in Equity.
- [x] Comparative periods with per-period framework/basis version snapshots and source lineage.
- [x] Caller-supplied source-referenced cash-flow movements and exact reconciliation.
- [x] Exact-version metadata profiles for Philippine PFRS families and global IFRS reference.
- [ ] Validate source records, effective dates, adoption status, and entity eligibility before framework-specific coverage claims.
- [ ] Obtain qualified review of presentation conventions, sample statements, profile scope, and limitations.
- [ ] Extend cash-flow behavior only through reviewed methods and explicit source classifications; do not infer categories from Trial Balance totals.

## 5. Wave C — subledgers and management accounting

**Implementation:** merged in PR #10. These are accounting-side records/projections, not complete operational systems.

- [x] Shared subledger provenance, journal links, signed control balances, and exact subledger-to-GL comparison.
- [x] AR/AP open items, idempotent allocations, aging, and control balances.
- [x] Immutable bank statement import and explicit candidate matching.
- [x] Fixed-asset/depreciation, inventory/issue, revenue-recognition, and expense/accrual schedules with explicit caller policy and journal links.
- [x] Ledger-derived management, cost, and project actuals with source-lineage metadata.
- [ ] Add provider-backed integration fixtures for bank/GL and each supported subledger control balance, including opening balances/exceptions.
- [ ] Add control-balance builders and balanced/out-of-balance tests for fixed assets, inventory, deferred revenue, and prepaid/accrual positions.
- [ ] Add adversarial cases for duplicate source lines, missing classifications, unmatched dimensions, currency mismatch, replay, and partial histories.
- [ ] Record qualified review of AR/AP aging, depreciation inputs, inventory valuation, recognition boundaries, cost classifications, and project semantics.

## 6. Wave D — specialized accounting and group reporting

**Implementation:** PR #11 introduced shared internal prototypes. PRs #31–#38 merged bounded public FX, Lease, Intercompany, Consolidation, Fund, Government, Tax-evidence and Specialized Industry measurement domains, with PR #38 adding source-evidenced Fund Accounting restriction releases, paired transfers and caller-verified fund-to-General-Ledger reconciliation. This does not complete the full Wave D lifecycle or its external professional/source-review gates.

### Milestone 10 — advanced accounting

- [x] Existing bounded FX prototype has exact rational minor-unit conversion, caller-selected rounding, remainder evidence, and caller-classified remeasurement.
- [x] **PR #31 merged:** extracted FX into `src/core/foreign-currency-accounting` with public types, error, factory, barrel, README, root export, and package subpath; added quote source/observed/effective-date metadata, explicit rate convention, approved measurement-policy checks, accounting context, and tamper-resistant remeasurement recomputation. Merge does not itself establish fresh test or professional-review evidence.
- [x] **PR #32 merged:** extracted Lease Accounting into `src/core/lease-accounting` with XNPV-based commencement liability measurement, ROU asset adjustments, caller-valued schedule validation, exact posted-journal-link recognition, public root/package exports, and focused tests. The merge does not establish fresh test/check or qualified-review evidence.
- [ ] Re-run and record `npm run check` on the merged PR #32 baseline if a clean final-head verification record is required; obtain qualified PFRS 16 / IFRS 16 policy review before advertising an accounting treatment.
- [x] **PR #32 merged:** Lease initial measurement uses QuantiFi dated XNPV over caller-selected, source-backed payments; explicit discount-rate evidence and effective window; approved policy binding; prepaid/direct/restoration/incentive ROU adjustments; complete payment allocation; and posted journal-link checks for subsequent recognition.
- [x] **PR #37:** extract Tax Accounting as a bounded evidence-recording module for externally assessed tax results, with scope/date/currency validation, balanced already-posted journal evidence, immutable snapshots, typed errors and a dedicated package subpath. Tax calculation, legal interpretation, tax rates/classification, returns and filing remain owned by Tax Engine or an authorized process.
- [x] Split FX into a domain-owned module with quote source/convention/type, observed/effective dates, policy context, explicit functional-currency position, exact conversion, and remeasurement evidence (merged PR #31).
- [x] **Wave K branch:** add initial recognition, open-item remeasurement/settlement, foreign-operation translation proposals, source evidence and posted journal lineage. CTA remains a caller-supplied trial-balance worksheet residual until completeness and treatment receive qualified PAS 21/IAS 21 review.
- [ ] Execute the FX lifecycle tests, validate translation component completeness/rate-basis semantics, and obtain qualified PAS 21/IAS 21 review.
- [ ] Run additional stale/conflicting quote, large-value, rounding-boundary, liability/asset and replay/conformance tests on the final branch head. Authored Wave K tests have not been executed.
- [x] Add an explicit caller-selected rate method, decimal annual effective rate, day-count convention, effective window and source provenance; explicit selected payment categories and dates; and separately represented prepayments, incentives, direct costs and restoration present value (merged PR #32).
- [ ] Complete supported payment-inclusion judgments and rate-source suitability controls; add independent rate-source evidence review.
- [x] **Wave K branch:** add commencement recognition proposal, rolling effective-interest schedule, straight-line/units-of-production ROU depreciation, modification/reassessment/index-reset calculation, caller-valued impairment, termination and maturity disclosure snapshot.
- [ ] Execute the lifecycle tests, validate irregular/partial-period and discount-rate calculations, assess sale-and-leaseback and other excluded lease events, and obtain qualified PFRS 16 / IFRS 16 review.
- [x] **Scope decision — financial instruments deferred:** no financial-instrument accounting domain or IFRS 9/PFRS financial-instrument compliance claim is included in the supported package scope. Revisit only as a separately scoped module with authoritative classification/measurement, fair value, ECL, derecognition and hedge-accounting sources, test fixtures and qualified review.
- [ ] Keep tax law, classification/rate selection, tax calculation, returns, and filing in Tax Engine or an authorized process. Accounting consumes versioned results and validates scope and journal evidence.

### Milestone 11 — intercompany and consolidation

- [x] Retain the original reciprocal receivable/payable matching prototype as the behavior migrated into the new domain-owned API.
- [x] **PR #33 merged:** add explicit entity/book/basis/account/functional-currency/period/as-of scope, approved policy binding, source provenance, and exact original posted-journal evidence.
- [x] **PR #33 merged:** add counterparty confirmations/disputes, posted partial settlements, exact outstanding-balance recomputation, event/idempotency protection, scoped source-ledger ingestion, and complete replay checks.
- [x] **PR #33 merged:** preserve reciprocal context, period, currency, outstanding-amount and confirmation differences as reconciliation exceptions rather than auto-netting or converting.
- [x] Add focused tests for counterparty errors, reciprocal direction, variance sign, duplicates, currency, period, cut-off, settlement replay/over-settlement, confirmation state, and tampered journal evidence (authored; execution pending).
- [x] Move intercompany matching, the consolidation perimeter/projection prototype, and the fund definition/balance prototype out of `specialized-accounting/foundations.ts` into their respective domain-owned modules (merged PRs #33–#35).
- [x] **PR #36 merged:** move government budget-control snapshots, budget-availability calculations and posted-effect validation out of `specialized-accounting/foundations.ts` into `src/core/government-accounting`.
- [ ] Record a fresh `npm run check` and packed-consumer result for merged PR #33 if a clean final-head verification record is required. The earlier maintainer run exposed three TypeScript errors and two test failures; fixes were committed later, but a rerun on the final merged head was not reported. Obtain qualified intercompany accounting review.
- [x] **Wave K branch:** add an effective-dated nested hierarchy with exact ownership roll-up, caller-recorded control/method decisions, immutable ownership changes and NCI calculation; the SDK does not determine control.
- [ ] Validate period-weighted membership, nested proportionate/equity methods, ownership transitions and NCI against qualified accounting review.
- [x] **PR #34 merged:** extract Consolidation Accounting into `src/core/consolidation-accounting` with effective-dated group scope, approved policy/provenance, one complete date-pinned component set per member, one common accounting basis, explicit caller-applied method evidence, closing FX quote recomputation through the shared FX API, elimination-date perimeter validation, exact posted journal evidence, immutable projections, curated root/package exports, and focused adversarial tests.
- [x] **PR #34 merged:** preserve source entity books and require exactly one complete snapshot for every in-scope member at the same cut-off; reject duplicates, missing components, cross-scope evidence and reused elimination journal lines.
- [ ] PR #34's first maintainer `npm run check` reported 10 TypeScript errors across four files and two failing tests. Fixes were committed before merge, but a successful rerun on the final merged head was not reported; do not infer verification from merge status.
- [ ] Record a clean `npm run check` and packed-consumer result for the final merged PR #34 baseline if a verified baseline is required; obtain qualified consolidation-accounting and policy review.
- [ ] Keep legal control, consolidation method, ownership and NCI determinations externally resolved, source-backed and professionally reviewed. This module records caller-supplied membership/method decisions; it does not determine them.
- [x] **Wave K branch:** add deterministic intercompany reconciliation runs, balanced consolidation elimination proposals and reversals with original posted-line references, NCI attribution classifications, and consolidated position/P&L/OCI/equity/cash-flow projections with explicit balance sheet and cash-flow reconciliation outcomes.
- [ ] Execute the group workflows against complete source trial balances; add qualified review for acquisition/disposal accounting, goodwill, unrealized profit, tax effects, comprehensive CTA, disclosures and statutory statements.

### Milestone 12 — Philippine frameworks and regulatory overlays

- [x] Metadata-only framework and regulatory/recordkeeping source catalogues. Government Accounting is extracted into a public bounded domain in merged PR #36 with approved policy, source provenance, posted-effect validation and caller-supplied budget-control arithmetic; no complete COA/PAG or regulator treatment is implied.
- [ ] Revalidate source records against current primary authority publications, amendments, entity class, scope, and effective dates.
- [ ] Keep Full PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting, IPSAS with Philippine Application Guidance, and COA manuals distinct.
- [ ] Keep SEC, BSP prudential FRP/MoA, Insurance Commission, CDA, and BIR tax/recordkeeping/e-invoicing obligations as separate overlay scopes.
- [ ] Implement exact-version, effective-dated applicability and immutable historical source snapshots.
- [ ] Implement regulator schedules only against official schema/version, approved entity scope, and reviewed mappings.
- [ ] Test amendments, supersession, dates, applicability, unsupported schedules, and reproducibility.
- [ ] Keep BIR e-invoicing/PTI/recordkeeping and tax computation outside the generic framework resolver.
- [ ] Implement IPSAS/PAG/COA behavior only after source review, bounded scope, representative tests, and qualified review.

### Milestone 13 — specialist and global packs

- [x] **PR #35 merged:** extracted fund-definition/balance aggregation into public `src/core/fund-accounting`, with immutable definitions, approved policy/provenance, exact posted movement links, and deterministic as-of projections.
- [x] **PR #37:** extract caller-valued industry measurements into `src/core/specialized-industry-accounting` with domain-owned contracts, validation, immutable factories, typed errors, JSDoc, README, exact BigInt aggregation, source lineage, focused/adversarial tests, and curated exports. It does not implement sector-specific recognition or measurement rules.
- [x] **PR #38 merged:** add caller-supplied effective-dated restriction terms, required-condition evidence, distinct release-approval attestations, restricted-to-unrestricted release movement pairs, equal-and-opposite inter-fund transfers, and exact caller-verified fund-to-GL reconciliation. No journal generation, approver authentication, or donor/statutory interpretation is implied.
- [ ] Obtain qualified fund-accounting review of restriction and transfer semantics; authenticate source-owner evidence and approval identity in the consuming application.
- [ ] Implement nonprofit donation/grant restrictions, program/function dimensions, release workflows, and jurisdiction-specific statements.
- [ ] Implement cooperative member capital and patronage/surplus distribution from amended/effective authority records and explicit entity exclusions.
- [ ] Define separately reviewed insurance, banking, agriculture/biological assets, extractives, and utilities behavior.
- [ ] Add US GAAP and other local adoptions as distinct source-backed framework families.

### Wave D exit gate

- [ ] Each specialist domain has source owner, bounded scope, non-goals, authority/source register, and effective-dated policy model.
- [x] Runtime specialist prototypes are split into domain-owned modules with validation, immutable factories, typed errors, JSDoc, focused/adversarial tests, READMEs, and curated exports. Metadata catalogues and report manifests remain shared evidence helpers.
- [x] Only bounded, implemented and documented domain contracts are exported through curated root/subpath entries; unfinished lifecycle behavior is explicitly excluded and documented.
- [ ] Focused/adversarial tests, full package checks, packed-consumer imports, and professional review are recorded before coverage claims.

## 7. Wave E — reporting, audit, reconciliation and MIS

**Implemented foundations:** Notes and Disclosures (PR #13), caller-maintained disclosure coverage assessment, Audit Support, Accounting Actuals, MIS Reporting, unified Reconciliation, first-party normalizers for existing accounting-side domains, report-artifact manifests, and Wave E reporting snapshot repositories.

- [x] Assemble caller-supplied schedules, external facts, professional judgments, and unsupported disclosure sections against a selected Financial Reporting column.
- [x] Preserve statement-line, policy, source, reviewer, mapping-set, framework/basis, and Trial Balance references.
- [x] Create immutable evidence registers for audit requests, schedules, working papers, findings, proposed adjustments, responses, and external opinion references.
- [x] Keep disclosure coverage and audit assurance explicitly `not-assessed`; external evidence is not authenticated by the SDK.
- [x] Compose complete, revision-pinned Accounting Actuals with caller-supplied external KPI/planning/budget/commitment/forecast/scenario series.
- [x] Implement the unified Reconciliation foundation against a complete `AccountingActualsSnapshot` from `readAccountingActuals`, including exact scope/revisions, account variances, explicit matching keys, and exception preservation.
- [x] Add first-party normalizers for Bank/Cash statements, AR/AP open items, subledger control balances, fixed-asset cost/depreciation, inventory valuation, and Trial Balance positions.
- [x] Add exact Trial Balance/mapping-set comparison for account-backed financial-statement lines; externally sourced lines remain unassessed.
- [x] Add disclosure coverage assessment against a caller-maintained, exact-version, effective-dated requirement set with source/reviewer metadata and required-note/section diagnostics.
- [x] Add immutable report-artifact manifests retaining file digest/size, renderer/version, external storage reference, and exact source snapshots.
- [x] Add in-memory versioned repositories on `AccountingStore.reporting` for reconciliation, disclosure, audit evidence, MIS and report-artifact snapshots. Identical replay is idempotent; conflicting replay is rejected.
- [ ] Build authoritative framework/industry disclosure requirement catalogues, applicability rules, and reviewed mappings. The SDK's coverage result only assesses the exact caller-supplied set; it does not authenticate authority or certify legal completeness.
- [ ] Add source-specific integrations for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, external bank systems and regulator platforms.
- [x] Implement Wave E reporting-snapshot persistence through the first-party SQLite, IndexedDB, and PostgreSQL snapshot drivers. A custom provider omitting `reporting` still receives an in-memory fallback.
- [ ] Complete full reporting-snapshot provider conformance, including every Wave E repository, concurrent create/replay/conflict, rollback, and restart behavior against the target databases.
- [ ] Add renderer/file-store integrations, digest verification against actual bytes, access/retention controls, and export workflow. The current artifact module stores a manifest only; it does not render or upload files.
- [ ] Add sample outputs, adversarial lineage/mapping tests, and qualified professional review for each supported reporting scope.

## 8. Wave F — jurisdiction, packs and downstream actuals

- [x] Add shared BaseAccountingOverlay plus country, subnational, territory, framework, authority, regulator, recordkeeping, industry and reporting/export base classes.
- [x] Resolve exact overlay parents in parent-first order; reject missing versions, cycles, country mismatches, effective-window gaps and contribution conflicts.
- [x] Bundle a global root and independently selectable Philippines country, PFRS, SEC, BSP, IC, CDA, COA and BIR overlays.
- [x] Keep the existing exact-version JurisdictionRegistry as the source of truth for territory and subnational ancestry.
- [ ] Add source-reviewed subnational/territory definitions as new jurisdiction coverage is researched.
- [x] Versioned jurisdiction hierarchy and exact parent-version path resolution.
- [x] Multi-valued, effective-dated subject/jurisdiction relationships.
- [x] Exact-version pack manifests and selection with jurisdiction, entity class, period, and API-version compatibility.
- [x] Revision-pinned Accounting Actuals reader that verifies journal history against the GL projection and rejects incomplete/mismatched history.
- [x] Add fail-closed applicability evaluation against explicit authority versions, jurisdiction, entity class, effective dates, verified facts, and separately recorded professional review.
- [x] Add conformance suite and observation contracts that distinguish passed, failed, and not-run fixtures without claiming regulator accreditation.
- [x] Add a Philippine metadata-only discovery catalogue with separate framework, SEC, BSP, IC, CDA, COA, and BIR overlays; bundled source records remain `revalidation-required`.
- [ ] Add qualified source-owner review and executable professionally-approved rule sets for each pack that claims applicability or accounting behavior.
- [ ] Demonstrate Accounting Actuals through a downstream Budget Engine adapter or consuming-application composition. Do not add Budget dependencies/callbacks here.
- [x] Add in-memory persistence repositories for jurisdiction registry snapshots, pack manifests, authority-source registries, applicability rules/assessments, and conformance suites/assessments.
- [x] Implement Wave F snapshot persistence through the first-party SQLite, IndexedDB, and PostgreSQL snapshot drivers; generic/custom adapters may still use the process-local fallback.
- [ ] Complete provider-specific Wave F repository conformance and real-runtime recovery verification before making durability claims.

## 9. Wave G — extensible persistence adapter framework

- [x] Add configurable `BaseAdapter<TConfiguration>` as the reusable provider extension point with safe descriptors, protected configuration, declared capabilities, lifecycle, health, migration, backup, and restore hooks.
- [x] Retain `AbstractAccountingPersistenceAdapter` as a deprecated source-compatibility subclass.
- [x] Add the transactional snapshot-storage contract and reusable Wave E/F immutable snapshot repositories.
- [x] Add `InMemoryAdapter` as the isolated reference implementation and default store adapter.
- [x] Keep provider-neutral accounting repository interfaces and consumer-owned custom adapter support.
- [x] Add the packed-package consumer verification script and CodeQL analysis.
- Durable first-party SQLite, IndexedDB, and PostgreSQL providers are delivered in Wave H. Their remaining operational conformance and production-readiness evidence is tracked below.

Wave G is complete as an adapter-framework milestone. It does not establish durable storage, cross-process guarantees, or production readiness for any database provider.

### Wave H implementation progress — SQLite, IndexedDB, and PostgreSQL providers

- [x] Add an opt-in SQLite connection/transaction contract with an explicit provider-native IMMEDIATE transaction requirement.
- [x] Add namespace-scoped Wave E/F snapshot storage and checksummed v1/v2 migrations.
- [x] Add exact MajikMoney JSON serialization and rehydration using canonical minor-unit strings.
- [x] Add a SQLite snapshot driver over the existing `PersistenceSnapshotStorageDriver` contract.
- [x] Implement SQLite Journal, General Ledger, and Period repositories using accounting-specific transaction and optimistic-version semantics.
- [x] Compose the repositories and Wave E/F snapshot driver in `SQLiteAdapter extends BaseAdapter`.
- [x] Add an optional Node.js built-in `node:sqlite` runtime binding without a third-party native dependency.
- [x] Author real-database integration tests for connection reopen/persistence, namespace isolation, period-close enforcement, and native transaction rollback.
- [x] Add namespace-scoped logical backup using one consistent SQLite read transaction.
- [x] Include every SQLite-owned namespace table, deterministic ordering, exact migration identifiers/checksums, and a canonical SHA-256 payload digest.
- [x] Validate backup envelope, exact namespace, strict row shapes, embedded snapshot JSON, schema version, row/byte ceilings, and migration checksums before restore.
- [x] Restore by replacing only the selected namespace inside one native `IMMEDIATE` transaction; preserve unrelated namespaces and the database-wide migration ledger.
- [x] Wire backup/restore through `BaseAdapter.createBackup()` and `restoreBackup()` and advertise the capability only when both lifecycle methods exist.
- [x] Maintainer confirmed `npm run check` and the test suite passed after merging SQLite adapter PR #23.
- [x] Add SQLite, IndexedDB, and PostgreSQL namespace backup/restore implementations and provider-specific rollback tests.
- [x] Merge the Wave H shared conformance work in PRs #27–#28, covering independent-connection posting/idempotency, reversal, stale projection rejection, snapshot replay/conflict/versioning, period policy, restore failure, and SQL migration rollback/retry.
- [ ] Complete independent-process/tab/pool contention, real-browser IndexedDB, unexpected crash/restart, failover, and deployment-specific recovery testing before claiming provider production readiness.
- [x] Add the opt-in IndexedDB schema, checksummed v1 migration record, namespace indexes, open/upgrade lifecycle, and version-change handling.
- [x] Implement the IndexedDB Journal, General Ledger, and Accounting Period repositories using native multi-store transactions and optimistic-version semantics.
- [x] Compose the shared Wave E/F snapshot driver and accounting repositories in `IndexedDBAdapter extends BaseAdapter`.
- [x] Add exact MajikMoney minor-unit serialization and rehydration without a Node-only runtime dependency.
- [x] Implement bounded deterministic Journal/General Ledger queries and revision/filter-bound cursors.
- [x] Add checksummed IndexedDB namespace backup and validated atomic restore through the standard adapter lifecycle.
- [x] Author fake-indexeddb integration tests for schema validation, separate adapter instances, exact money, period-close enforcement, stale cursors, transaction abort, and namespace backup/restore.
- [x] Maintainer merged IndexedDB PR #25 after resolving the local typecheck, dependency-install, backup-checksum, and namespace-validation test failures.
- [ ] Verify blocked upgrades, version-change handling, quota errors, restart behavior, and concurrent tabs on supported real browser/worker engines.
- [ ] Complete independent-tab provider conformance before advertising cross-process concurrency or production readiness.
- [x] Add the opt-in PostgreSQL pool/client/transaction contract; pin each transaction callback to one checked-out connection.
- [x] Use SERIALIZABLE accounting writes and repeatable-read read-only snapshots with bounded retries for PostgreSQL serialization failures, deadlocks, and uniqueness races.
- [x] Add PostgreSQL positional-parameter compilation that preserves quoted strings, identifiers, comments, and dollar-quoted bodies.
- [x] Add v1/v2 PostgreSQL schemas and ordered checksummed migrations protected by a transaction-scoped advisory lock.
- [x] Implement PostgreSQL Journal, General Ledger, and Period repositories and compose the shared Wave E/F snapshot driver in `PostgreSQLAdapter extends BaseAdapter`.
- [x] Preserve exact MajikMoney minor-unit serialization and bounded deterministic revision-bound queries.
- [x] Add checksummed namespace-scoped logical backup and serializable atomic namespace restore with payload/schema/migration validation.
- [x] Expose `/persistence/postgresql` as an opt-in subpath and keep the `pg` peer dependency optional.
- [x] Add always-on driver tests and opt-in real-PostgreSQL integration tests for migrations, exact-money persistence, independent-pool posting, period close, and namespace backup/restore.
- [x] Add a reusable provider conformance suite and register it against IndexedDB, SQLite (when `node:sqlite` is available), and PostgreSQL (when an explicit test connection is configured).
- [x] Verify independent-instance idempotency races, exact MajikMoney values, changed-request conflicts, stale cursors, ledger rebuild, immutable Wave E snapshot replay/conflict/versioning, period-close enforcement, and lifecycle/capability declarations.
- [x] Add an IndexedDB mid-restore write-failure injection test and a PostgreSQL trigger-based mid-restore failure test; SQLite retains its existing trigger-based restore rollback test.
- [x] Extend the shared provider contract with independent-connection atomic reversal/replay assertions, original-journal reversed-state verification, reversal ledger-row checks, and stale source-history rebuild rejection.
- [x] Add file-backed SQLite migration interruption coverage: a failing v2 DDL statement rolls back, the database is reopened, and the corrected same-version migration applies idempotently.
- [x] Add opt-in PostgreSQL migration interruption coverage: an invalid later DDL statement rolls back the migration transaction, then the corrected plan applies using a fresh pool against an isolated schema.
- [x] Maintainer-confirmed: the full Vitest suite and `npm run check` passed after PR #28 merged; `npm run check` includes typecheck, tests, build, and packed-package verification.
- [ ] Run `npm ci` plus the real PostgreSQL integration group against each supported PostgreSQL server/pool configuration; opt-in tests are not counted as executed when their environment is absent.
- [ ] Run real-browser/worker IndexedDB conformance and multi-tab contention tests on the supported browser matrix.
- [ ] Complete independent-process/tab contention, unexpected crash/restart, failover, and deployment backup/restore conformance before declaring production readiness.

The merged package test suite passed in the maintainer's environment after PR #28. The shared IndexedDB tests use `fake-indexeddb`, not real-browser/worker evidence. SQLite's real-database tests run only on a Node runtime with `node:sqlite`. PostgreSQL tests are opt-in and require the `pg` client plus `ACCOUNTING_ENGINE_POSTGRES_URL`; restore-failure tests may require a separate restore database and the migration-recovery test requires schema DDL privileges. A skipped optional test group is not passing evidence.

SQLite, IndexedDB, and PostgreSQL backup/restore are logical namespace exports, not raw database-file, browser-profile, or physical PostgreSQL/WAL backups. They require a compatible installed schema and provide SHA-256 integrity checks, not encryption or source authentication. Operators remain responsible for secure storage, access control, encryption, remote retention, WAL/PITR strategy, and recovery drills. IndexedDB data can be evicted or cleared; all three providers still require further independent-connection/tab or pool contention, crash/recovery, and complete durable-provider conformance evidence.


## 10. Current verification record

- [x] GitHub Actions `npm ci` and `npm run check` passed on Node 22.12.0, 24.x, and 26.x for PR #20 head `c4f27a7` ([CI run](https://github.com/jedlsf/accounting-engine/actions/runs/52949608753)).
- [x] GitHub Actions CodeQL analysis passed for PR #20 head `c4f27a7` ([CodeQL run](https://github.com/jedlsf/accounting-engine/actions/runs/52949608770)).
- [x] Maintainer confirmed all tests and `npm run check` passed on merged PR #23 (SQLite adapter).
- [x] Maintainer merged IndexedDB PR #25 after final local verification.
- [x] Packed-tarball consumer verification is part of `npm run check`; the maintainer confirmed that check passed after PR #28.
- [x] A Socket Security project report was recorded for an earlier repository revision; re-run/record current dependency findings as part of release verification.
- [x] Keep CodeQL analysis workflow and Dependabot configuration in the repository.
- [ ] Add a conventional CI workflow for `npm ci` and `npm run check` on the supported Node.js matrix, if hosted typecheck/test/build/package checks are part of the release policy.
- [ ] Retain real provider/runtime, concurrency, recovery, and deployment evidence separately from unit tests and fake-indexeddb tests.
- [ ] Retain source-owner/accounting-professional review records separately from software verification.

## 11. Remaining work before a production-ready, professionally supported release

The SDK foundation and first-party persistence implementations are delivered. The remaining work is not one missing core feature; it is a set of domain-completion, independent runtime-verification, source-review, integration, and operational gates.

### Priority 1 — finish and deliberately expose specialist accounting domains (Wave D)

- [x] Extract the first bounded FX domain into a dedicated module with factory, validators, typed error, JSDoc, README, focused tests, and curated root/package exports (merged PR #31; new verification/professional review not inferred).
- [x] Extract Lease Accounting into a dedicated domain with QuantiFi XNPV commencement measurement, immutable evidence, payment schedule controls, typed errors, JSDoc, README, focused tests, and curated exports (merged PR #32; fresh verification/professional review not inferred).
- [x] Extract Intercompany Accounting into a dedicated public domain with scoped balances, posted-link evidence, confirmations, partial settlements, idempotent ingestion, typed errors, JSDoc, README, focused tests, and curated exports (merged PR #33).
- [x] **PR #35 merged:** Fund Accounting has domain-owned validators, immutable factories, typed error, JSDoc, README, focused tests, and curated exports. Final-head verification and qualified review are not inferred from merge.
- [x] **PR #36 merged:** extract Government Accounting into its own bounded domain with validated public contracts, immutable factories, typed error, JSDoc, README, focused tests, root export and package subpath. Its merge does not establish qualified government-accounting review or source-system integration.
- [x] **PR #37:** split the remaining runtime specialist prototypes (tax recorder and sector measurement) into separately owned modules with complete bounded contracts, validators/factories, typed errors, JSDoc, READMEs, focused/adversarial tests, root exports and package subpaths. Metadata-only framework/overlay catalogues and report-artifact manifest helpers remain shared evidence foundations, not unfinished accounting domains.
- [ ] Complete FX source-owner controls, quote selection rules, initial recognition, settlement, foreign-operation translation, additional rate-source/replay conformance, and qualified PAS 21 / IAS 21 review. PR #31's merged bounded module does not claim those workflows.
- [ ] Complete the Lease Accounting lifecycle beyond the PR #32 foundation: selected payment eligibility, source/rate suitability, periodic schedule generation, initial/subsequent recognition posting, modification, reassessment, impairment, termination, and disclosures, with qualified PFRS 16 / IFRS 16 review.
- [ ] Define and implement the chosen financial-instrument scope (classification/measurement, fair value, ECL, derecognition, hedge accounting) or explicitly defer it from the supported package scope.
- [ ] Complete the remaining Intercompany workflow around external source completeness/authority, multi-period roll-forward, review/exception resolution, and qualified policy review. Keep legal group scope, translation, elimination/reversal generation, ownership/NCI, nested groups, and deterministic consolidated statements in the separate Consolidation domain.
- [ ] Complete fund restrictions and releases, nonprofit grant/donation accounting, cooperative member capital/surplus workflows, government/IPSAS-PAG/COA behavior, and separately scoped industry treatments only where authoritative sources and reviewers are available.

### Priority 2 — activate framework, disclosure, and jurisdiction packs (Waves B, E, F)

- [ ] Revalidate bundled authority-source records against current primary instruments, amendments, effective dates, issuer, jurisdiction, entity class, and reporting scope; replace `revalidation-required` with reviewed evidence only after source-owner approval.
- [ ] Produce pack-specific executable applicability rules, mandatory disclosure catalogues, regulator schedules/mappings, transition provisions, and adversarial fixtures, each bound to exact source/profile versions and approved by a qualified reviewer.
- [ ] Keep Full PFRS, PFRS for SMEs, PFRS for SEs, IPSAS with Philippine Application Guidance/COA, SEC, BSP, Insurance Commission, CDA, and BIR overlays distinct; do not imply compliance from metadata or generic fixture evaluation.
- [ ] Obtain qualified review of financial-statement presentation, cash-flow classifications, notes, sample reports, AR/AP aging, depreciation, inventory valuation, revenue/expense recognition boundaries, cost/project semantics, and supported source applicability.

### Priority 3 — complete reporting integrations and artifact delivery (Wave E)

- [ ] Add source-specific adapters/integration contracts for Payroll, Tax Engine, intercompany, suspense/clearing, opening-balance migration, bank APIs, and regulator platforms where required.
- [ ] Implement renderer/file-store workflows for PDF/XLSX/CSV or selected regulatory formats, compute/verify digests against actual bytes, and add access control, retention, export, and audit-log integration.
- [ ] Complete provider conformance for every Wave E/F snapshot repository, including concurrent writes, exact replay/conflict, transaction rollback, restart retention, namespace isolation, and restoration.
- [ ] Add provider-backed bank/GL and subledger control-balance fixtures, opening-balance/exception cases, and adversarial duplicate/missing/mismatch/partial-history tests.

### Priority 4 — certify persistence for the intended deployment (Wave H)

- [ ] Run real PostgreSQL integration and pool-contention tests on the supported server versions and intended managed deployment; record exactly which opt-in groups ran.
- [ ] Run IndexedDB tests in supported real browsers/workers, including multi-tab races, blocked upgrades, quota/eviction, and persistence/restart behavior.
- [ ] Test cross-process SQLite contention, multi-process/pool journal and projection races, snapshot transactions, and isolation on each intended provider configuration.
- [ ] Exercise unexpected process termination, recovery of committed/uncommitted work, backup/restore drills, PostgreSQL failover/PITR strategy, retention, encryption, and operator runbooks.
- [ ] Keep `durable` and `crossProcessConcurrency` false until each provider's claimed behavior is demonstrated for the actual deployment. Do not describe a provider as production-ready solely because `npm run check` passes.

### Priority 5 — integrations, security, CI, and release

- [ ] Implement the Accounting Actuals consumer bridge in Budget Engine or consuming-application composition if required; keep the dependency one-way and do not add Budget Engine to this repository.
- [ ] Implement authentication/authorization, tenant isolation, segregation-of-duties enforcement, security access logs, secrets management, encryption, and retention in the consuming application/provider; the SDK's actor/audit metadata is not an identity or authorization boundary.
- [x] Leave hosted build/test CI out of Wave J by maintainer direction; retain the existing CodeQL workflow unchanged.
- [ ] Complete package release tasks: final API/export review, semver/version decision, npm publication, install-from-registry test, release notes, and published consumer smoke tests.
- [ ] Record a scoped support matrix (Node versions, browser engines, PostgreSQL versions/pools, backup compatibility) and supported/unsupported feature declarations.

The items above are intentionally not all blockers for publishing a narrowly scoped SDK. Before any release, choose and document the product promise: a reusable SDK foundation, a limited set of professionally reviewed accounting domains, or a production-certified provider/deployment. The required evidence differs substantially.

### Priority 6 — unify SDK architecture and developer entrypoints (Wave I)

**Status: Implemented and merged in PR #40.**

- [x] Physically move accounting domain folders under `src/core/domains/` without losing source files, tests, READMEs, exports, or behavior.
- [x] Preserve `src/core/common/` and `src/core/persistence/` as shared infrastructure outside the domains directory.
- [x] Add the unified `./domains` barrel and remove individual domain package subpaths; preserve root named exports and all persistence/provider subpaths.
- [x] Consolidate focused pure DX helpers under `src/core/utils/` and publish `./utils`.
- [x] Implement `AccountingEngineClient implements AccountingEngineClientContract` under `src/core/engine/`, including async initialization, typed configuration, observable immutable state, ownership-aware persistence lifecycle, and idempotent disposal; publish `./client`.
- [x] Enforce dependency direction, no cycles, strict typing, explicit versioned migrations, and no mutation of persisted/posted history.
- [x] Update API Reference, Installation Guide, README, domain map, architecture decisions, and migration notes to describe the shipped package surface.
- [x] Merge PR #40. Wave J final-head verification of the consolidated architecture and packed package remains a separate evidence gate.

### Priority 7 — verification and release foundations (Wave J)

**Status: Implementation merged in PR #41. Manual verification remains maintainer-run; no hosted build/test CI is in scope.**

- [x] Reconcile roadmap, architecture and developer-facing documents with Wave I implementation merged in PR #40.
- [ ] Add a verification/support matrix that lists only Node, PostgreSQL, browser and provider configurations actually tested.
- [ ] Add fail-closed local test guards for required real SQLite and PostgreSQL runs; missing runtimes, clients or connection strings must fail when requirement flags are enabled.
- [ ] Manually run `npm ci` and `npm run check` on Node.js 22.12.0, 24.x and 26.x; enable `--experimental-sqlite` where Node 22.12 requires it.
- [ ] Execute native SQLite independent-connection, posting/reversal, transaction, migration, exact-money, backup/restore and reopen tests.
- [ ] Execute real PostgreSQL server and independent-pool conformance, including a separate disposable restore database.
- [ ] Add and manually execute real Chromium IndexedDB tests using separate browser contexts and a dedicated module worker; retain `fake-indexeddb` only as fast unit coverage.
- [ ] Verify all eight public package entrypoints from the packed tarball and prove core/non-PostgreSQL imports work without optional `pg`.
- [ ] Record exact commands, runtime/server/browser versions, executed test groups, failures, skips and known limitations in the support matrix and PR #41.
- [x] Keep CodeQL unchanged. Do not introduce or modify GitHub Actions build/test workflows.
- [ ] Keep provider capabilities and production-readiness statements conservative; software checks do not prove deployment recovery, failover/PITR, browser eviction resistance or accounting compliance.

### Priority 8 — advanced accounting lifecycle completion (Wave K)

**Status: Implementation drafted in `feat/wave-k-advanced-accounting-lifecycle`. One consolidated pull request covers FX, leases, intercompany and consolidation.**

- [x] Add FX initial recognition, open-item remeasurement and settlement roll-forward, explicit P&L/OCI classification, foreign-operation translation to a presentation book, and exact journal lineage.
- [x] Add lease commencement proposal, rolling effective-interest and ROU depreciation schedules, caller-decided modification/reassessment/index reset, impairment, termination and source-backed maturity disclosure data.
- [x] Add date-pinned intercompany reconciliation runs that preserve unmatched, duplicate, ambiguous, disputed, pending and variance exceptions.
- [x] Add nested ownership/control decision snapshots, exact effective ownership, immutable ownership-change history, NCI by attribution class, elimination proposals/reversals and consolidated financial-statement projections.
- [x] Retain caller-provided policy versions, quote/discount evidence, classifications, account/statement mappings, control/ownership conclusions, rounding choices, source provenance and decision reasons.
- [ ] Run `npm run check` and packed-consumer verification on the final PR head. The newly authored lifecycle tests have not yet been run.
- [ ] Perform adversarial tests for partial/full FX settlements, remeasurement replay, rate/rounding boundaries, liability-side differences, lease zero/negative-rate and partial-period cases, nested membership changes, NCI, reconciliation exceptions, elimination reversal and report equation failures.
- [ ] Obtain qualified review of applicable PAS/PFRS/IAS/IFRS treatments before standards-compliance or statutory-reporting claims. CTA from the translation worksheet is not authoritative without qualified completeness/treatment review.
- [ ] Keep all generated journals as proposals; the consuming application owns authorization, posting, persistence, period close and access control.
- [ ] Leave CodeQL, Dependabot and hosted CI workflows unchanged.

See [Wave K implementation plan](docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md).

## 12. Per-PR completion checklist template

Use these items for each future implementation PR; they are not a claim that every domain must be implemented before the current SDK can be published.

- [ ] Scope is a coherent, independently testable vertical slice.
- [ ] Tests cover normal, boundary, invalid, adversarial, replay, and incomplete-history cases.
- [ ] Source register contents, currentness assertions, effective-date semantics, entity eligibility, and legal applicability have qualified source-owner/professional review before any pack is advertised as authoritative.
- [ ] Typecheck, full tests, build, architecture checks, and packed-consumer checks pass on the final PR head.
- [ ] Public API, exports, README, API Reference, domain map, roadmap, checklist, and architecture decisions agree.
- [ ] No unsupported framework, regulatory, audit, or production-readiness claim is introduced.
- [ ] Required professional review is recorded for standards-specific or regulator-specific treatment.

## 12. Pull request completion gate

- [ ] Scope is a coherent, independently testable vertical slice.
- [ ] Tests cover normal, boundary, invalid, adversarial, replay, and incomplete-history cases.
- [ ] Source register contents, currentness assertions, effective-date semantics, entity eligibility, and legal applicability have qualified source-owner/professional review before any pack is advertised as authoritative.
- [ ] Typecheck, full tests, build, architecture checks, and packed-consumer checks pass on the final PR head.
- [ ] Public API, exports, README, API Reference, domain map, roadmap, checklist, and architecture decisions agree.
- [ ] No unsupported framework, regulatory, audit, or production-readiness claim is introduced.
- [ ] Required professional review is recorded for standards-specific or regulator-specific treatment.


## Wave M — reporting delivery and ecosystem integration

- [x] Add a bounded renderer-neutral report document and baseline PDF/XLSX/CSV renderers.
- [x] Compute SHA-256 and byte length from actual renderer output bytes.
- [x] Add storage provider contracts for immutable versions, authorization, retention registration and byte readback; fail closed when required provider capabilities are not declared.
- [x] Verify actual bytes retrieved from storage against the manifest digest/length before returning a verified artifact.
- [x] Add external source capture contracts preserving exact revision, capture time, completeness, fingerprint, item versions and normalized signed minor-unit values.
- [x] Add append-only reporting snapshot and artifact-storage conformance helpers.
- [x] Add versioned JSON-safe Accounting Actuals consumer envelope; preserve exact minor units and accounting/source lineage without Budget Engine types or calculations.
- [ ] Run final-head `npm run check`, including packed-consumer verification, and record exact Node.js version/output.
- [ ] Run reporting snapshot conformance against each first-party SQLite/IndexedDB/PostgreSQL provider.
- [ ] Run artifact storage conformance against production-like object stores with isolated tenant, authorization, retention/legal-hold and recovery tests.
- [ ] Validate PDF/XLSX outputs with independent readers and add specialist accessible/regulator-template renderers only where required.
- [ ] Implement Budget Engine-side account/dimension mapping, idempotent import, unmapped exceptions and import-run lineage in the downstream owner; do not add Budget Engine to Accounting Engine dependencies.
- [ ] Record downstream end-to-end evidence for scope mismatch, currency mismatch, reversal visibility, remapping, replay and source revision changes.


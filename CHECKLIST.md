# Accounting Engine Progress and Development Checklist

> **Baseline:** `main` at `792647b8d1c8b9859dacd445a0cbc6b023fc50c5fb3445c19e91cd9a5cba4f8a` (30 December 2026). This is the current source of truth for implementation, verification, integration, and release acceptance. Merge status, software verification, durable-provider conformance, and professional review are separate states.

## 1. Current progress snapshot

### Delivered implementation

- [x] **Wave A — accounting system of record (Milestones 0–4):** package foundation, Accounting Foundations, Chart of Accounts, journals/double-entry posting, General Ledger, Trial Balance, provider-neutral persistence contracts with an isolated in-memory adapter, and period controls/close.
- [x] **Wave B — financial reporting foundation (Milestones 5–6):** effective-dated policy references, explicit chart-version statement mappings, four mapped statement projections, comparatives, and exact-version metadata-only framework selection.
- [x] **Wave C — subledgers and management accounting (Milestones 7–9):** AR/AP open items/allocations/aging, cash statement import/matching, fixed-asset and inventory records/schedules, revenue/expense schedules, and ledger-derived management/cost/project views.
- [x] **Wave D — specialist prototypes merged (Milestones 10–13):** selected FX/lease helpers, reciprocal intercompany matching, fund/industry measurement foundations, selected tax/government evidence, limited consolidation projection, and framework/regulatory metadata. These remain internal prototypes, not complete or supported public accounting treatments.
- [x] **Wave E — initial reporting foundations:** Notes and Disclosures assembly (PR #13), Audit Support evidence registers, Accounting Actuals read model, and MIS composition of actuals with explicitly sourced external series.
- [x] **Wave F — initial jurisdiction/actuals foundations:** effective-dated jurisdiction definitions/relationships, exact-version pack manifests/selection, and revision-pinned Accounting Actuals that rejects incomplete or mismatched journal/ledger history.

### Remaining delivery

- [ ] Complete and split Wave D prototypes into bounded domain modules with full contracts, tests, source/effective-date evidence, and qualified review.
- [x] Deliver Wave E SDK foundations: unified source-versioned Reconciliation; built-in normalizers for existing accounting domains; a caller-maintained disclosure coverage assessment; persisted-in-memory reporting snapshots; and immutable report-artifact manifests.
- [ ] Complete Wave E external integrations, authoritative requirement catalogues, durable-provider persistence, file rendering/storage, and professional review before making framework/assurance claims.
- [ ] Complete Wave F source-backed applicability/conformance and downstream consumer integration. A Budget Engine bridge belongs downstream, not in Accounting Engine.
- [ ] Complete Wave G durable persistence, in-package first-party adapters, automated CI/security, migrations, recovery, and release evidence.

## 2. Cross-cutting invariants

- [x] Keep accounting domain implementation under `src/core`; keep root facades small and curated.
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
- [ ] Demonstrate durable-provider atomic posting/reversal, concurrent idempotency, transaction isolation, recovery, and migrations against an actual database adapter.
- [ ] Demonstrate closed-period/future-period posting policy against every supported durable provider. In-memory behavior alone is not durable-provider proof.

## 4. Wave B — financial reporting foundation

**Implementation:** merged in PRs #7–#9. Framework catalogues remain metadata-only.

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

**Implementation:** PR #11 merged a shared internal prototype file, internal barrel, and focused tests. The module is deliberately not exported through the root facade or package subpaths.

### Milestone 10 — advanced accounting

- [x] Rational FX quote, exact minor-unit conversion with caller-selected rounding, remainder evidence, and caller-classified remeasurement prototype.
- [x] Caller-valued lease initial amounts, bounded schedules, and journal-link recognition-validation prototype.
- [x] External tax-assessment result/journal evidence recorder prototype.
- [ ] Split FX into a domain-owned module with quote source/convention/type, observed/effective dates, policy version, functional/presentation currency, settlement, and translation scope.
- [ ] Test stale/inverse/conflicting quotes, date boundaries, currency mismatch, large values, rounding extremes, and replay; obtain qualified PAS 21/PFRS review.
- [ ] Complete lease inputs for discount-rate evidence, payment timing, options/incentives, direct costs, residual/guarantee assumptions, version, and approvals.
- [ ] Implement lease amortization/right-of-use depreciation, modification, reassessment, termination, and remeasurement; obtain qualified PFRS 16/IFRS 16 review.
- [ ] Define financial-instrument classification/measurement, ECL, fair value, derecognition, hedge accounting, and unsupported scope.
- [ ] Keep tax law, classification/rate selection, tax calculation, returns, and filing in Tax Engine or an authorized process. Accounting consumes versioned results and validates scope and journal evidence.

### Milestone 11 — intercompany and consolidation

- [x] Reciprocal intercompany balance snapshots and mismatch-preserving matching prototype.
- [x] Effective-dated consolidation scope and limited projection of caller-pretranslated/method-applied components with posted elimination evidence.
- [ ] Add book/basis/account/period scope, confirmations, partial settlement, exceptions, and idempotent source import/replay.
- [ ] Test counterparty/transaction errors, reciprocal direction, variance sign, duplicates, currency, period, and cut-off.
- [ ] Keep legal control, consolidation method, ownership, and NCI decisions externally resolved and evidenced.
- [ ] Implement reviewed translation, elimination generation/reversal, consolidated statements, nested groups, ownership changes, exclusions, and deterministic rebuild without mutating subsidiary books.

### Milestone 12 — Philippine frameworks and regulatory overlays

- [x] Metadata-only framework and regulatory/recordkeeping source catalogues plus source-linked government accounting-effect validation.
- [ ] Revalidate source records against current primary authority publications, amendments, entity class, scope, and effective dates.
- [ ] Keep Full PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting, IPSAS with Philippine Application Guidance, and COA manuals distinct.
- [ ] Keep SEC, BSP prudential FRP/MoA, Insurance Commission, CDA, and BIR tax/recordkeeping/e-invoicing obligations as separate overlay scopes.
- [ ] Implement exact-version, effective-dated applicability and immutable historical source snapshots.
- [ ] Implement regulator schedules only against official schema/version, approved entity scope, and reviewed mappings.
- [ ] Test amendments, supersession, dates, applicability, unsupported schedules, and reproducibility.
- [ ] Keep BIR e-invoicing/PTI/recordkeeping and tax computation outside the generic framework resolver.
- [ ] Implement IPSAS/PAG/COA behavior only after source review, bounded scope, representative tests, and qualified review.

### Milestone 13 — specialist and global packs

- [x] Fund-definition/balance aggregation and caller-valued sector-measurement prototypes.
- [ ] Complete fund restrictions, release dates/conditions, transfers, control-account reconciliation, and replay tests.
- [ ] Implement nonprofit donation/grant restrictions, program/function dimensions, release workflows, and jurisdiction-specific statements.
- [ ] Implement cooperative member capital and patronage/surplus distribution from amended/effective authority records and explicit entity exclusions.
- [ ] Define separately reviewed insurance, banking, agriculture/biological assets, extractives, and utilities behavior.
- [ ] Add US GAAP and other local adoptions as distinct source-backed framework families.

### Wave D exit gate

- [ ] Each specialist domain has source owner, bounded scope, non-goals, authority/source register, and effective-dated policy model.
- [ ] Prototypes are split into domain-owned modules with validation, immutable factories, errors, JSDoc, tests, and READMEs.
- [ ] Only completed domains are exported through curated root/subpath entries.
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
- [ ] Implement durable providers for all Wave E reporting repositories and prove transactions, concurrency, replay, isolation, migration, backup and recovery against a real database. A custom provider omitting `reporting` receives an in-memory fallback.
- [ ] Add renderer/file-store integrations, digest verification against actual bytes, access/retention controls, and export workflow. The current artifact module stores a manifest only; it does not render or upload files.
- [ ] Add sample outputs, adversarial lineage/mapping tests, and qualified professional review for each supported reporting scope.

## 8. Wave F — jurisdiction, packs and downstream actuals

- [x] Versioned jurisdiction hierarchy and exact parent-version path resolution.
- [x] Multi-valued, effective-dated subject/jurisdiction relationships.
- [x] Exact-version pack manifests and selection with jurisdiction, entity class, period, and API-version compatibility.
- [x] Revision-pinned Accounting Actuals reader that verifies journal history against the GL projection and rejects incomplete/mismatched history.
- [ ] Add source-backed applicability evaluation only with explicit authority, jurisdiction, entity class, effective dates, and professional review.
- [ ] Add conformance contracts/fixtures for each implemented framework, adoption, regulatory, recordkeeping, industry, and reporting/export pack.
- [ ] Demonstrate Accounting Actuals through a downstream Budget Engine adapter or consuming-application composition. Do not add Budget dependencies/callbacks here.
- [ ] Expand persistence beyond journals, GL, and period controls as aggregate lifecycle, immutability, query, replay, and rebuild semantics are defined.

## 9. Wave G — production and ecosystem readiness

- [ ] Extend persistence and first-party provider adapters to supported aggregates with transactional, concurrency, idempotency, isolation, migration, and recovery evidence.
- [ ] Keep first-party provider/source/reporting adapters in this repository/package under domain-owned folders or opt-in subpaths. Do not create separate official adapter packages by default.
- [ ] Keep optional SDKs out of mandatory core dependencies; isolate behind optional peer dependencies/subpaths. The package root must work without them.
- [ ] Retain support for consumer-owned custom adapters through public ports.
- [ ] Restore automated GitHub checks for clean install, typecheck, tests, build, architecture/dependency checks, and packed-package imports. Current main has no `.github/workflows`; the latest Socket report is not conventional CI.
- [ ] Add security/dependency automation, supported Node matrix, migration/recovery guidance, and release evidence.
- [ ] Verify every public subpath and example from a packed consumer; confirm package allowlist excludes development-only material.
- [ ] Record qualified professional review before standards, statutory, prudential, audit, or regulatory claims.

## 10. Current verification record

- [x] Current main checklist marks `npm run check` and packed-tarball consumer verification complete.
- [x] Latest main commit has a successful Socket Security project report.
- [ ] Re-run `npm ci`, `npm run check`, and packed-tarball root/subpath imports on each final implementation PR head.
- [ ] Add GitHub Actions so checks are repeatable and required; conventional workflow files are currently absent.
- [ ] Retain durable-provider/concurrency evidence separately from in-memory tests.
- [ ] Retain source/professional-review evidence separately from software test results.

## 11. Recommended next implementation PR

**Wave F — source-backed jurisdiction and Accounting Pack applicability/conformance.**

Build on the exact-version jurisdiction/pack registry and the new caller-maintained disclosure assessment. Start with a bounded Philippine framework/overlay scope that records the primary authority, source edition/version, entity class, exact framework/basis versions, jurisdiction relationships, adoption posture, effective windows, explicit exclusions, and conformance fixtures. Keep SEC, BSP, Insurance Commission, CDA, COA/IPSAS-PAG and BIR recordkeeping/tax obligations separate.

Do not infer legal applicability from address, currency, locale, or entity label. Each implemented rule needs current authoritative-source validation, adversarial effective-date/entity-scope tests, and qualified professional review. The Budget Engine actuals bridge remains downstream-owned.

**Why this is next:** Wave E now provides the report, evidence, reconciliation and explicit-coverage primitives that a source-backed pack can consume without mixing up metadata selection and legal/accounting applicability.

## 12. Pull request completion gate

- [ ] Scope is a coherent, independently testable vertical slice.
- [ ] Tests cover normal, boundary, invalid, adversarial, replay, and incomplete-history cases.
- [ ] Typecheck, full tests, build, architecture checks, and packed-consumer checks pass on the final PR head.
- [ ] Public API, exports, README, API Reference, domain map, roadmap, checklist, and architecture decisions agree.
- [ ] No unsupported framework, regulatory, audit, or production-readiness claim is introduced.
- [ ] Required professional review is recorded for standards-specific or regulator-specific treatment.

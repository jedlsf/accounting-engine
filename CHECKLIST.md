# Accounting Engine Development Checklist

> Use this checklist for architecture changes, domain implementation PRs, framework packs, and releases. Check an item only after its evidence exists. A planned feature is not an implemented feature.

## 1. Repository and package foundation

- [x] Repository initialized and feature branch established.
- [x] Package identity is `@thezelijah/accounting-engine`.
- [x] Direct dependencies on `@thezelijah/majik-money` and `@thezelijah/quanti-fi` are declared.
- [x] ESM package metadata and strict TypeScript configurations are present.
- [x] Vitest configuration and a package-facade unit test are present.
- [x] Public facades exist at `src/index.ts` and `src/accounting-engine.ts`.
- [x] Accounting core export directory exists at `src/core/index.ts`.
- [x] Apache-2.0 license and package file inclusion are present.
- [x] Architecture, domain map, framework strategy, Philippine landscape, and implementation roadmap are documented.
- [ ] Run `npm install` in a normal development environment.
- [x] Run `npm run check` and retain the actual typecheck, Vitest, and build output.
- [x] Verify the built package through a packed-tarball consumer install.
- [x] Verify the npm package allowlist contains intended public documentation and excludes development-only planning documents.

## 2. Before implementing a domain

- [x] Identify the domain's source-of-truth ownership and explicit non-goals.
- [x] Read the architecture, domain map, relevant ADRs, roadmap phase, and adjacent domain README files.
- [x] Identify matching QuantiFi and MajikMoney public APIs before designing new calculations or monetary types.
- [x] Define the smallest useful vertical slice and its public consumer workflow.
- [x] Define entity, book, accounting basis, period, date, currency, and dimension context required by the workflow.
- [x] Identify policy decisions that must be explicit caller inputs or versioned configuration.
- [x] Identify peer-engine inputs and define narrow ports rather than adding peer-engine runtime dependencies.
- [x] Define failure behavior, bounds, idempotency, audit metadata, and provenance requirements.
- [x] Write or update the domain README before exposing the domain publicly.

## 3. Domain implementation quality

- [x] Keep core implementation under `src/core`.
- [x] Use strict TypeScript; add no explicit or inferred `any`.
- [x] Use ESM relative import specifiers with `.js` extensions.
- [x] Use MajikMoney for every currency-bearing input and output.
- [x] Reuse QuantiFi formulas when their semantics match; document any deliberate difference.
- [x] Do not use JavaScript `number` arithmetic for posted monetary values.
- [x] Reject mismatched currencies unless an explicit, validated conversion instruction is supplied.
- [x] Validate required fields, enum values, dates, periods, ranges, and collection sizes at boundaries.
- [x] Keep calculation logic deterministic and avoid mutable global configuration.
- [x] Preserve immutability for finalized records and versioned policies.
- [x] Add meaningful JSDoc to every public class, method, function, type, interface, enum, and non-obvious public property.
- [x] Document assumptions, units, rounding, date conventions, currency behavior, limits, and failure cases.
- [x] Add public exports only through curated barrels and the package export map.


> Phase 2 uses MajikMoney amounts and exact minor-unit totals. Functional-currency-only posting is supported; foreign-currency conversion and rate selection remain deferred.

## 4. Journals, postings, and ledger acceptance

- [x] Journal lines have explicit account, debit/credit side, MajikMoney amount, currency, and optional dimensions.
- [x] Journal submission, approval, and posting preparation require exact debit/credit balance under the selected book functional currency.
- [x] Posted journal snapshots are immutable; lifecycle transitions append events and return new versions.
- [x] Corrections use a separately posted reversal journal with traceable line references to the original.
- [x] Posting batches carry an explicit idempotency key, source, actor, timestamp, and stable request fingerprint.
- [x] The posting port defines atomic commit, identical replay, and reused-key/different-payload conflict behavior.
- [ ] A production persistence adapter demonstrates concurrent duplicate-key protection and atomic no-partial-commit behavior.
- [x] Posting identifies legal entity, ledger book, accounting period, accounting date, source, and actor as applicable.
- [ ] Closed-period and future-period posting rules are explicit and tested.
- [x] General Ledger projection preserves one immutable posting per committed journal line with full source identity.
- [x] Trial Balance calculations expose account-level opening, period movement, ending debit/credit, and reconciliation status.
- [x] Opening balances and carry-forward are derived from prior posted ledger history; period-exclusive end boundaries are explicit.
- [x] General Ledger projection can be rebuilt from latest authoritative posted journal snapshots without modifying journals.
- [ ] Execute the ledger/trial-balance tests and verify reconciliation, stage, and rebuild behavior in a network-enabled environment.

## 5. Phase 3 — General Ledger, Trial Balance, and Persistence

- [x] Define provider-neutral `AccountingPersistenceAdapter`, `JournalRepository`, and `GeneralLedgerRepository` contracts.
- [x] Implement a fresh, isolated in-memory adapter as the default for each `createAccountingStore()` call.
- [x] Preserve versioned journal workflow snapshots and use optimistic expected-version checks.
- [x] Commit journal posting batches and original-journal reversal updates atomically in the in-memory adapter.
- [x] Project committed journal lines into append-only General Ledger postings with exact source lineage.
- [x] Define idempotent projection append and same-source/different-payload conflict handling.
- [x] Implement revision-guarded full-book ledger projection rebuilds that never mutate journal history.
- [x] Add bounded cursor pagination with filter/generation validation and stale-cursor errors.
- [x] Implement opening-balance carry-forward and unadjusted/adjusted/post-closing Trial Balance calculations.
- [x] Add a store-level account balance query with complete, revision-checked pagination.
- [x] Reject Trial Balance queries when journal history and the General Ledger projection are not complete and one-to-one.
- [x] Preserve functional-currency amounts and exact BigInt minor-unit calculations throughout the ledger and Trial Balance.
- [x] Document custom provider integration and IndexedDB/SQLite/Supabase/PostgreSQL as provider examples, not bundled dependencies.
- [ ] Run `npm run check` and inspect all typecheck, Vitest, and build output.
- [ ] Run packed-tarball consumer install/import verification.
- [ ] Demonstrate durable transactionality, concurrent idempotency, and atomic rebuild behavior with a real custom provider before production use.

## 6. Phase 4 — Accounting periods, adjustments, and close

- [x] Keep immutable fiscal-period date definitions in Accounting Foundations; add a separate book/period operational control.
- [x] Add versioned open, soft-closed, closed, and reasoned reopen lifecycle snapshots.
- [x] Add explicit RFC 3339 normal-posting and adjustment cutoff inputs.
- [x] Model period-scoped adjustment permissions tied to exact journal IDs and immutable approval/rejection events.
- [x] Preserve source/original accounting date and period separately for late-entry provenance.
- [x] Add evidence-backed close tasks, required-task gating, reasoned waivers, submission, distinct approver threshold, and approval/rejection events.
- [x] Add recurring journal schedule contracts and bounded date/key generation for daily, weekly, monthly, quarterly, and annual frequencies.
- [x] Add explicit month-end clamp/skip behavior and schedule pause/resume/complete transitions.
- [x] Extend journal posting items with period authorization/checklist references included in the canonical request fingerprint.
- [x] Add provider-neutral period repository contracts and isolated in-memory storage with expected-version appends.
- [x] Enforce period policy in the same in-memory adapter commit boundary as journal/reversal writes.
- [x] Add focused tests for hard-close no-partial-commit, soft-close authorized adjustments, checklist approvals, reopen, and recurrence boundaries.
- [ ] Run Phase 4 and full regression `npm run check`; retain actual output.
- [ ] Verify built root and `accounting-periods-and-close` subpath imports through a packed-tarball consumer.
- [ ] Review durable adapter contract changes for serializable transaction/locking implementations before production use.
- [ ] Resolve all typecheck, test, build, package/export, and documentation review feedback before declaring the package release-verified.

## 7. Phase 5 — Financial accounting and reporting foundation

> **Implementation status:** Delivered and merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7). All implementation and documentation deliverables below are merged. Runtime verification evidence and accounting-domain review remain separate release gates; do not infer their completion from PR merge status.

- [x] Add immutable, effective-dated recognition/measurement policy references scoped to entity, book, basis, subject, and policy kind.
- [x] Add draft, approved, and superseded policy lifecycle with actor, timestamp, reason, and append-only event history.
- [x] Add exact-scope policy resolution with inclusive-start/exclusive-end date matching and missing/ambiguous-match errors.
- [x] Preserve Trial Balance query-scope metadata for account filters, dimension filters, grouping dimensions, and zero-balance inclusion.
- [x] Add explicit financial statement mapping sets with line hierarchy, chart-version account mappings, and reasoned exclusions.
- [x] Require each postable account in every selected chart version to be mapped or explicitly excluded.
- [x] Project statement of financial position, income statement, cash-flow statement, and statement of changes in equity.
- [x] Require caller-supplied, source-referenced cash-flow movements; never infer cash-flow classification from Trial Balance totals.
- [x] Support 1–5 comparative periods with common entity/book/basis/currency/stage and explicit chart-version mapping.
- [x] Preserve Trial Balance provenance, account mapping lineage, cash-flow sources, policy references, and disclosure-note metadata.
- [x] Aggregate signed statement amounts with BigInt minor units and non-negative MajikMoney magnitudes.
- [x] Evaluate caller-defined reconciliation equations and automatic opening-cash plus net-movement equals closing-cash reconciliation.
- [x] Export Financial Accounting and Financial Reporting from the package root and dedicated subpaths.
- [x] Add domain READMEs, API documentation, architecture decisions, agent routing, roadmap, and masterplan updates.
- [ ] Record successful focused Phase 5 tests and complete regression-suite output for the merged `main` revision.
- [ ] Record successful `npm run check` output (typecheck, Vitest, and build) for the merged `main` revision.
- [ ] Verify packed root, `financial-accounting`, and `financial-reporting` imports and retain the consumer-test evidence.
- [ ] Record accounting-domain review of exact statement-sign conventions and sample statements before making framework-specific claims.

## 7A. Wave B — Financial reporting foundation (Milestones 5–6)

> **Implementation status:** Phase 5 is merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7); Wave B / Milestone 6 is merged in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9). These checks record implementation scope, not package release verification or professional approval.

- [x] Add immutable, metadata-only profile records for Full PFRS Accounting Standards, PFRS for SMEs Third Edition, PFRS for SEs, and the global IFRS Accounting Standards reference edition.
- [x] Keep Philippine adoption profiles distinct from the global IFRS reference and keep regulator overlays outside the universal framework registry.
- [x] Require exact profile ID/version, accounting-basis definition/version, entity jurisdiction, and reporting-period boundaries during resolution.
- [x] Require explicit early application for an eligible pre-effective PFRS for SMEs Third Edition reporting period.
- [x] Require source-backed entity-eligibility attestations for PFRS for SMEs and PFRS for SEs.
- [x] Require source-backed standard-date review for Full PFRS and global IFRS profiles with standard-specific effective dates.
- [x] Require every Financial Reporting comparative period to include its selected framework/basis snapshot.
- [x] Preserve profile version, basis version, application mode, jurisdiction, period boundaries, and supplied evidence in each report column.
- [x] Test ordinary effective dates, early application, jurisdiction mismatch, missing attestations, exact-version resolution, and immutable historical selection.
- [ ] Run focused framework/reporting tests and full regression npm test on the final PR head; retain output.
- [ ] Run npm run check (typecheck, Vitest, and build) on the final PR head; retain output.
- [ ] Verify packed root, financial-reporting, and framework-support imports through a consumer install.
- [ ] Record qualified accounting-professional review of profile sources, effective-date posture, eligibility process, and sample reports before making framework compliance claims.

Wave B's exit condition is met by report-level identification and immutable retention of the selected reporting basis/profile version, tested effective-date posture, and historical selection snapshots. Full framework rules, transition-adjustment calculations, automatic framework conversion, dual-book journal workflows, and statutory compliance are separate future deliverables and must not be checked off by this metadata milestone.

## 7B. Wave C — Subledgers and managerial accounting (Milestones 7–9)

> **Implementation status:** The current consolidated Wave C branch adds runtime contracts, public exports, focused tests, and domain documentation for Milestones 7–9. Implementation checkboxes below refer to the scoped APIs in this branch. The Wave C exit condition is not marked release-verified until the required test, consumer, reconciliation, and domain-review evidence is recorded.

### Milestone 7 — Receivables, payables, and cash

- [x] Add shared subledger provenance, control-balance, and journal-link contracts.
- [x] Add exact signed-minor-unit reconciliation between subledger control balances and supplied General Ledger history.
- [x] Preserve contributing General Ledger journal, line, batch, date, side, amount, and source-fingerprint references in reconciliation results.
- [x] Add receivable/payable open items with customer/supplier source references, book/basis/control-account context, due dates, and source snapshots.
- [x] Add idempotent receipt/payment allocation, replay conflict detection, over-allocation rejection, aging buckets, and AR/AP control-balance calculations.
- [x] Add immutable bank statement imports with separate transaction/value dates and source-line provenance.
- [x] Add explicit candidate bank-line matching using accounting context, account, currency, exact amount, and expected debit/credit side.
- [ ] Add/verify provider integration tests and complete statement reconciliation against production-shaped bank/GL fixtures.
- [ ] Implement future write-off/credit-note/settlement workflows only with explicit policy and journal lineage.

### Milestone 8 — Asset, inventory, revenue, and expense accounting

- [x] Add fixed-asset accounting records with explicit asset/contra-asset accounts and source provenance.
- [x] Add caller-calculated depreciation schedules with policy version, period boundaries, depreciable-base validation, and journal-linked recognition.
- [x] Add inventory valuation snapshots with explicit decimal quantity, monetary carrying value, method/policy version, and source reference.
- [x] Add inventory issue records requiring explicit inventory-credit and COGS-debit journal evidence.
- [x] Add revenue schedules whose caller-supplied period amounts sum exactly to transaction price and recognition events link to posted journals.
- [x] Add prepaid/accrual expense schedules whose period amounts sum exactly to the schedule total and recognition events link to posted journals.
- [ ] Add complete domain-specific control-balance builders and balanced/out-of-balance integration tests for asset, inventory, deferred revenue, and prepaid/accrual positions.
- [ ] Add professionally reviewed framework-specific valuation/recognition policy packs separately; Wave C schedule validation alone is not framework compliance.

### Milestone 9 — Management, cost, and project accounting

- [x] Add versioned management centers mapped to explicit accounting dimension values.
- [x] Add explicit account category/positive-side mapping; no account-name or normal-balance inference.
- [x] Add ledger-derived management views with journal/line/batch/source-fingerprint provenance.
- [x] Add actual posted cost-account reporting and exact caller-supplied standard/actual variance.
- [x] Add project dimension mapping and ledger-derived project revenue/direct-cost/indirect-cost/WIP/contribution views.
- [ ] Add adversarial tests for duplicate source lines, unmatched dimensions, multiple currencies, and missing account classifications.
- [ ] Add reconciliation examples tying management/cost/project views back to their source Trial Balance and General Ledger scope.
- [ ] Keep budgets, forecasts, enterprise cost pools, allocation drivers, and operational project execution in their owning systems.

### Wave C exit and verification gates

- [x] Add a shared control-account reconciliation function that returns exact variance and source journal-line lineage.
- [x] Add management/project projections that retain source journal, line, posting batch, and source fingerprint.
- [x] Add focused unit tests covering control-account equality, receipt replay/aging, and management/project provenance; add cash, fixed-asset, inventory, revenue, and expense workflow tests.
- [ ] Run focused Wave C tests and the complete regression suite on the final PR head; retain actual output.
- [ ] Run `npm run check` (typecheck, Vitest, and build) on the final PR head; retain actual output.
- [ ] Verify packed root and all Wave C subpath imports through a consumer install.
- [ ] Verify subledger-to-GL control balances for each supported subledger domain against complete history, including opening balances and exceptions.
- [ ] Record accounting-domain review of AR/AP aging, depreciation inputs, inventory valuation boundaries, revenue/expense policy boundaries, cost classifications, and project reporting semantics.
- [ ] Confirm README/API_REFERENCE/package exports/AGENTS/domain map/roadmap/checklist are aligned and no package version was changed.

**Wave C scope boundary:** These APIs do not own upstream operational records or create journals. They preserve and validate explicit caller-supplied facts, policy references, schedules, mappings, and posted journal links. Bank connections, payments, invoice lifecycles, physical asset/inventory operations, enterprise costing, budgets/forecasts, and standards interpretation remain separate work.

## 7C. Wave D — Specialized accounting and group reporting (Milestones 10–13)

> **Status:** Wave D was merged in PR #11. The specialized-accounting prototype barrel remains internal and intentionally absent from root/package exports. Focused tests were authored, but PR #11 did not record final typecheck/test/build or packed-consumer verification. Checkboxes below distinguish prototypes from complete domain delivery.

### Cross-cutting governance and integration

- [x] Establish the four-milestone Wave D scope and separate accounting frameworks from regulatory/recordkeeping overlays.
- [x] Preserve MajikMoney for monetary values and reuse Wave C source provenance/journal-link contracts.
- [x] Add source-backed metadata-only framework and regulator-overlay catalogue structures with explicit implementation limitations.
- [x] Reuse the approved, effective-dated `AccountingPolicyReference` resolver and add a specialized-accounting validation error; validate policy scope against lease/fund context.
- [x] Define the tax-assessment result and specialist monetary-measurement contracts referenced by current prototypes; these are bounded input/result contracts, not tax or sector accounting engines.
- [x] Align `tests/unit/specialized-accounting-foundations.test.ts` with actual policy, FX, intercompany, fund, tax-recording, industry-aggregation and catalogue APIs.
- [x] Add `specialized-accounting/index.ts` as an internal barrel; do not add root or package exports until these prototypes are split into supported domain modules.
- [x] Removed premature Wave D core re-exports and package subpaths; add each back only when its module barrel and packed-consumer check exist.
- [ ] Add JSDoc, domain READMEs and API Reference entries only for stable, genuinely exported contracts.
- [ ] Add deterministic unit, adversarial, bounds, effective-date, immutability, replay and serialized-contract tests per module.
- [ ] Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run check` on the final PR head and retain actual output.
- [ ] Verify root and each supported subpath through a packed-tarball consumer install.
- [ ] Record qualified accounting/regulatory review before any standards, statutory, prudential or regulator-output coverage claim.

### Milestone 10 — Advanced accounting

**Foreign currency — prototype present**
- [x] Add rational rate inputs using numerator/denominator strings and BigInt minor-unit conversion.
- [x] Add caller-selected `half-up`, `down`, and `up` rounding and preserve the rounding remainder.
- [x] Add a supplied-input remeasurement result with gain/loss/no-difference and caller-selected P&L/OCI classification.
- [ ] Complete quote evidence: rate source identifier, quotation convention, rate type, observed timestamp, policy version, source fingerprint and effective-date validation.
- [ ] Distinguish initial recognition, settlement, closing-rate remeasurement and foreign-operation translation under the selected local standard/policy.
- [ ] Add monetary/non-monetary scope, foreign-operation translation, and presentation-currency controls.
- [ ] Test invalid/inverse/stale/conflicting quotes, date boundaries, currency mismatch, large fractions, rounding extremes and replay.
- [ ] Obtain qualified review of PAS 21/PFRS adoption and supported gain/loss/OCI treatment.

**Lease accounting — caller-valued schedule prototype present**
- [x] Add lease identity, term, initial ROU/liability values, policy reference, ordered bounded schedule and source provenance.
- [x] Validate non-negative same-currency line inputs and cash = principal + interest.
- [x] Require journal links matching expected account/side/amount and accounting context before marking a line recognized.
- [ ] Add discount-rate evidence, payment convention, options, incentives, initial direct costs, residual/guarantee assumptions, contract version and approval references.
- [ ] Implement validated lease liability amortization and ROU depreciation schedules, including final residual and exact reconciliation.
- [ ] Add modification, reassessment, early termination and remeasurement workflows.
- [ ] Test date boundaries, schedule order, repeated recognition, journal mismatch and immutable historical versions.
- [ ] Obtain qualified review of the exact PFRS 16/IFRS 16 treatments implemented.

**Financial instruments — not implemented**
- [ ] Define bounded supported instrument classes and explicit unsupported cases.
- [ ] Capture classification/measurement decisions, contractual cash-flow/business-model evidence, fair-value sources, impairment/ECL inputs, derecognition and disclosure lineage.
- [ ] Separate external valuation/risk outputs from accounting validation; do not build a market-data, trading, pricing or credit-risk engine.
- [ ] Scope hedge accounting separately; no hedge-accounting claim without implementation, tests and qualified review.

**Tax accounting — external-result posting recorder prototype only**
- [x] Add a recorder for an externally determined tax assessment and validate accounting journal-link context, exact assessed expense debit, balanced journal links and source provenance.
- [x] Define the bounded result contract currently consumed by the recorder: jurisdiction, entity/book/basis, tax type, period, accounting date, expense, result fingerprint and provenance.
- [ ] Extend assessment lineage for tax basis, temporary differences, external source/version, assumptions and approval when the Tax Engine integration contract is designed.
- [ ] Consume Tax Engine or authorized adviser results only; keep tax-law interpretation, tax classification/rate selection, assessment computation, returns, filing and registration outside Accounting Engine.
- [ ] Test stale/conflicting result versions, entity/jurisdiction/period/currency mismatch, reversals and exact journal-link behavior.

### Milestone 11 — Intercompany and consolidation

**Intercompany — reciprocal matching prototype present**
- [x] Add source-side reciprocal entity/counterparty, transaction reference, receivable/payable kind, currency, date and provenance contracts.
- [x] Return matched, out-of-balance, context-mismatch and currency-mismatch results without silent netting or correction.
- [ ] Add book/basis/account/period scoping, confirmations, partial settlement, exception reasons and idempotent import/replay semantics.
- [ ] Test wrong transaction/counterparty, reciprocal direction, variance sign, duplicate source, currency and period differences.

**Consolidation — bounded scope and pre-translated projection prototype present**
- [x] Add a source-backed effective-dated scope snapshot with parent/book/basis/period/currency and explicit entity membership, method and ownership fields.
- [x] Project only caller-pretranslated, scope-method-applied entity balances and validate separate posted elimination evidence; never mutate subsidiary journals or entity GL projections.
- [ ] Resolve legal control/consolidation method, compute ownership/NCI, perform foreign-operation translation, and generate/reverse approved elimination journals.
- [ ] Add consolidated financial-statement projections, nested groups, ownership changes, exclusions, period/basis boundaries and deterministic rebuild tests.

### Milestone 12 — Philippine frameworks and regulatory overlays

**Framework and overlay metadata — prototype present**
- [x] Add metadata-only source profiles for CDA cooperative reporting, IPSAS with PAG, global IPSAS handbook, US GAAP ASC and global IFRS references.
- [x] Add metadata-only overlay records for IC CL 2025-04 insurers/reinsurers, BSP CL-2026-002 bank FRP-MoA, SEC MC 22 s. 2026 and selected BIR sources.
- [x] Keep framework profiles distinct from prudential, filing, recordkeeping, electronic-invoicing and sector-reportorial overlay kinds.
- [ ] Correct/revalidate source metadata: SEC MC 22 is dated 22 July 2026; IC CL 2025-04 is dated 11 March 2025; IC CL 2025-05 is HMO-specific; BSP CL-2026-002 is dated 23 January 2026.
- [ ] Inspect CDA MC 2022-25 amendments; the current CDA source page marks the framework circular as amended.
- [ ] Add distinct IC CL 2025-05 HMO and BIR RMC 98-2026/RMO 34-2026 PTI/e-invoicing source records, with correct scopes/dates.
- [ ] Implement exact-version, effective-dated, fail-closed profile/overlay resolution and historical report-source snapshots.
- [ ] Implement individual regulator schedules/mappings only against official schema versions and approved entity scope.
- [ ] Test amendment/supersession, dates, applicability, unsupported schedules and report reproducibility.

**Government accounting — posted-effect and caller-supplied budget-control prototypes**
- [x] Validate a government effect against authority/source and posted journal context.
- [x] Capture caller-supplied appropriation, allotment, obligation and disbursement balances with effective policy/source context and exact arithmetic for unobligated appropriation, unobligated allotment and unpaid obligations.
- [ ] Integrate authoritative budget-source versions, agency/account mappings, adjustment/reversion workflows and COA chart/manual mappings.
- [ ] Implement IPSAS/PAG statement behavior only after current source review and professional approval.

### Milestone 13 — Further specialist and global frameworks

**Fund accounting — prototype present**
- [x] Add fund identity, entity/book/basis/control account, restriction class, opening balance, policy and provenance.
- [x] Aggregate source-linked posted contribution/transfer/use movements using exact minor-unit arithmetic.
- [ ] Complete restriction-effective dates, release conditions, interfund transfer balancing and per-fund control-account reconciliation.
- [ ] Test movement kinds, releases, duplicates, period cutoff, journal-side/account mismatch and replay.

**Specialist industry — generic aggregation helper only**
- [x] Define validated caller-valued monetary measurement facts with bounded sector/fact-kind values, entity scope, measurement date and source provenance.
- [x] Group by entity, sector, fact kind and currency with exact minor-unit aggregation, preserving source rows.
- [ ] Define separate validated measurement contracts and accounting behavior for insurance, banking/financial services, agriculture/biological assets, extractives and utilities.
- [ ] Name the authority, standard/version, entity class, effective dates, supported treatment, exclusions and qualified reviewer for every industry pack.
- [ ] Do not represent generic aggregation as actuarial, bank prudential, biological-asset, extractive-reserve or utility-tariff accounting.

**Nonprofit/cooperative/global extensions — not implemented**
- [ ] Implement nonprofit donation/grant restrictions, program/function dimensions, fund releases and jurisdiction-specific statements.
- [ ] Implement CDA cooperative-specific capital/surplus/reporting rules using amended, effective source records and entity exclusions.
- [ ] Implement IPSAS/PAG/COA government reporting beyond metadata and individual source-linked effects.
- [ ] Add additional local GAAP profiles as jurisdiction-specific adoptions; preserve US GAAP as a distinct family and do not alias local PFRS to global IFRS.

### Wave D completion and release gate

- [ ] Every domain has a bounded scope, source-of-truth owner, non-goals, authoritative source set and effective-dated immutable policy.
- [ ] Runtime contracts, validators, immutable factories, error classes and curated module barrels exist for each claimed domain.
- [ ] Public types/functions have complete JSDoc and domain READMEs describe exact behavior and unsupported cases.
- [ ] Focused/adversarial tests align with the actual public API and pass on the final PR head.
- [ ] `src/core/index.ts`, `src/accounting-engine.ts`, `package.json`, `API_REFERENCE.md` and README entrypoints resolve to existing modules.
- [ ] `npm run check` and packed-consumer tests pass with retained output.
- [ ] Sources, effective dates, supersession and entity scope are revalidated for release.
- [ ] Qualified professional review is recorded before any framework/regulatory compliance claim.

**Wave D boundary:** a source catalogue, helper calculation, journal-link validator or artifact manifest does not prove standards compliance, entity eligibility, regulator approval, submission, filing or tax compliance.
## 7D. Wave E — Reporting, audit, reconciliation and MIS completeness (Milestone 14)

> **Status:** In progress. Bounded Notes and Disclosures assembly, immutable Audit Support evidence-register foundations, and MIS composition of revision-pinned actuals with explicitly sourced series are implemented. Framework-aware applicability/completeness, unified reconciliation, adapters, sample outputs, professional review, and the other Phase 14 workstreams remain open.

### Report coverage and extension requirements

- [ ] Preserve Trial Balance unadjusted/adjusted/post-closing reports with complete source-history and projection-consistency checks.
- [ ] Preserve Balance Sheet generation as Statement of Financial Position using explicit chart-version mappings and ending balances.
- [ ] Complete Cash Flow Statement support for the selected direct/indirect presentation methods, non-cash adjustments, working-capital movements and foreign-currency effects; source classification and reconciliation remain explicit.
- [ ] Preserve Profit and Loss generation as Income Statement with configurable reviewed presentation profiles and comparative outputs.
- [x] Implement immutable Audit Support evidence registers for audit requests, schedules, working-paper references, findings/exceptions, proposed adjustment references, management responses and externally attributed auditor sign-off/opinion evidence.
- [ ] Do not label a report as independently audited without external independent-auditor opinion/sign-off evidence; internal approval and reconciliation are not an audit opinion.
- [x] Provide bounded structured assembly for caller-calculated schedules, externally supplied facts, professional judgments and explicitly unsupported disclosures, with report/source/policy links and review state.
- [ ] Implement complete Notes and Disclosures assembly from selected framework/industry packs; determine applicability and required coverage from authoritative, versioned and professionally reviewed packs.
- [ ] Preserve Statement of Changes in Equity mapping and add explicitly sourced equity movement workflows where supported; never synthesize owner, reserve, OCI or distribution facts.
- [ ] Keep Budget Report generation and all budget planning/execution calculations in Budget Engine; Accounting Engine only supplies posted actuals and accounting context.
- [x] Implement bounded MIS Reporting composition for complete financial actuals plus explicitly sourced external operational KPIs; preserve separate budget, commitment, forecast and scenario series without calculating them.
- [ ] Implement a unified Reconciliation Framework for bank, AR/AP, inventory, fixed assets, payroll/tax integrations, intercompany, suspense/clearing, opening balances and financial statements as applicable.
- [ ] Preserve reconciliation variances, matched/unmatched records, evidence, exception resolution, approval history and exact source lineage; never silently force a balance.
- [ ] Add sample outputs, adversarial tests, source-lineage tests, mapping-completeness tests and qualified accounting-professional review for each supported statement/disclosure scope.

### One-way Budget Engine consumer contract (Milestone 15 dependency)

- [x] Define a stable Accounting Actuals read contract for posted actuals, account/chart versions, periods, dimensions, functional currency, Trial Balance stage and source/reversal lineage.
- [x] Require complete book/entity/basis/date scope, source-history/projection revision and reconciliation/completeness metadata for actuals snapshots.
- [x] Exclude draft, submitted, rejected and unposted journal records from posted actuals; preserve posted adjustment/reversal lineage.
- [x] Make filtered/partial actuals explicit and prevent them from being represented as complete entity/book snapshots.
- [ ] Ensure Budget Engine consumes Accounting Engine's public API and depends on the Accounting Engine package.
- [x] Prohibit Budget Engine imports, dependencies, callbacks, class hooks, adapters and plugin hosts in Accounting Engine; package/source architecture tests guard reverse dependencies and host symbols.
- [ ] Place any bridge in Budget Engine or the consuming application; test the package dependency graph for one-way direction.
- [x] Keep budgets, versions, proposals, approvals, commitments, transfers, forecasts and budget-versus-actual calculations outside Accounting Engine; only externally sourced series are composed.

## 7E. Wave F — Jurisdiction, framework packs and persistence/adapter architecture (Milestone 15)

- [x] Introduce an effective-dated jurisdiction registry with exact parent-version paths for global/supranational, country, subnational, territorial and local scopes.
- [x] Support multiple effective-dated jurisdiction relationships for entities, establishments, transactions, assets, tax events and reporting artifacts.
- [x] Preserve authority, codes, exact parent/child versions, source references, effective ranges and source-review dates.
- [x] Keep accounting-framework adoption, regulatory/prudential overlays, recordkeeping overlays, industry packs and reporting/export adapters distinct in pack metadata.
- [x] Define metadata-only pack manifests with exact API compatibility, authority, version, jurisdiction/entity/industry scope, effective/transition dates, declared topics, limitations, test evidence and optional professional-review evidence.
- [x] Retain exact historical pack versions; never select the latest pack implicitly.
- [x] Publish a stable Accounting Actuals read contract with explicit entity/book/basis/period/stage/account/chart/dimensions/currency and journal/reversal/source lineage.
- [x] Require complete journal and ledger history, stable source/projection revisions, one-to-one projection matching and explicit reconciliation/completeness metadata before returning a snapshot.
- [x] Exclude unposted journals; preserve posted reversal and adjustment lines in the read model without silently netting them away.
- [ ] Demonstrate the Accounting Actuals contract through a consumer-side Budget Engine adapter or application composition; keep all Budget Engine dependencies outside this package.
- [ ] Expand provider-neutral persistence contracts to every supported aggregate: foundations, charts, policies/framework selections, subledgers, cash/bank records, assets, inventory, schedules, reconciliations, disclosures, audit evidence and report artifacts.
- [x] Keep provider implementations external to the core package; optional SQLite, IndexedDB, PostgreSQL/Supabase, MongoDB and other adapters implement the provider-neutral contracts.
- [x] Cover in-memory adapter isolation, atomicity, concurrent idempotent posting, replay conflicts, versioning, cursor validation, recovery/rebuild and source lineage in core tests.
- [ ] Demonstrate durable-provider conformance and transaction guarantees; publish/reuse provider-package conformance tests across durable adapters.

## 7F. Wave G — Production and ecosystem finalization (Milestone 16)

- [x] Verify the complete package with typecheck, tests, build and packed-consumer root/subpath imports on the final revision.
- [x] Add repository-controlled Node-matrix CI, CodeQL, dependency-audit and Dependabot workflow definitions.
- [ ] Run required checks successfully in GitHub and configure protected-main required status checks and merge gates.
- [ ] Demonstrate at least one durable provider adapter with transactionality, concurrency, idempotency, recovery and migration evidence.
- [ ] Demonstrate one-way Budget Engine consumption using a consumer-side adapter or application composition without a reverse dependency.
- [x] Document tenant isolation, authorization, segregation-of-duties and access-audit requirements at consumer/provider boundaries.
- [ ] Demonstrate tenant isolation and authorization integration in a durable provider/application; security guidance is not runtime enforcement.
- [x] Document reproducible report-artifact, export, retention, backup and recovery requirements and current non-implementation.
- [ ] Implement and restore-test durable reproducible report artifacts, export and retention/recovery workflows.
- [ ] Record accounting, audit and regulatory professional review for every claimed supported scope.

## 8. Subledger and workflow acceptance

- [ ] Subledger balances reconcile to their general-ledger control accounts.
- [ ] External source identifiers and version/snapshot provenance are retained.
- [ ] Source document ingestion is idempotent.
- [ ] Allocation, settlement, write-off, adjustment, and exception paths are explicit.
- [ ] Bank, payment, invoice, order, asset, inventory, and employee systems remain authoritative for their own operational records.
- [ ] Forecasts, estimates, quotes, catalogues, and plans are never treated as actual accounting transactions without an authoritative transaction event.
- [ ] Approval, reconciliation, and close workflows preserve status and evidence history.

## 9. Accounting framework pack acceptance

- [ ] Framework identifier, family, authority, edition, and version are explicit.
- [ ] Publication, local adoption, effective-from/effective-to, early application, and transition dates are documented.
- [ ] Jurisdiction, entity class, industry scope, and regulator context are explicit.
- [ ] Applicability is supplied or resolved through a current, authoritative, effective-dated process—not inferred from locale or stale thresholds.
- [ ] Local amendments, interpretations, options, exemptions, reliefs, and exclusions are documented.
- [ ] Official source references and source review date are recorded.
- [ ] Tests cover edition selection, reporting-period boundaries, early application, and transition behavior.
- [ ] Framework versions are immutable; historical reports remain reproducible.
- [ ] Financial statements identify the book, reporting basis, framework edition, period, and material policy versions.
- [ ] Standards text is not reproduced beyond permitted licensing.
- [ ] Supported scope and non-supported cases are clear.
- [ ] Qualified accounting-professional review is recorded before making a compliance claim.

## 10. Philippine framework and overlay acceptance

### Financial reporting frameworks

- [ ] Full PFRS Accounting Standards profile uses locally adopted PAS/PFRS metadata and applicable effective dates.
- [ ] PFRS for SMEs is distinct from PFRS for SEs.
- [ ] PFRS for SMEs Third Edition includes its January 1, 2027 effective-period rule and early-application provisions.
- [ ] PFRS for SEs applicability is based on current SEC rules and verified entity facts.
- [ ] CDA amended cooperative reporting framework is distinct and its entity exclusions/scope are respected.
- [ ] IPSAS with Philippine Application Guidance is distinct from corporate PFRS and is tied to applicable COA guidance.

### Regulatory and recordkeeping overlays

- [ ] SEC filing and reporting requirements are a separately versioned overlay.
- [ ] BSP Financial Reporting Package and Manual of Accounts are separate prudential/reporting overlays.
- [ ] Insurance Commission requirements, including PFRS 17 where applicable, are scoped to current issuance and reporting period.
- [ ] COA report formats, account mappings, and government accounting requirements are versioned.
- [ ] BIR books-of-accounts and computerized accounting records are implemented as recordkeeping/export adapters, not as a general-purpose GAAP framework.
- [ ] BIR tax computation, tax returns, e-invoicing, and system registration are not implied by accounting report generation.
- [ ] CDA circulars and cooperative regulatory reporting requirements are checked for subsequent amendments.
- [ ] All Philippine sources are revalidated against official issuances before release.

## 11. Global framework compatibility

- [ ] IFRS/IAS and local jurisdictional adoptions are represented separately where their requirements or effective dates differ.
- [ ] US GAAP is an independent framework family, not a PFRS option.
- [ ] Additional local GAAP and public-sector framework packs can be added without modifying general-ledger invariants.
- [ ] Sector-specific and prudential overlays do not silently replace the base accounting framework.
- [ ] Multi-book or adjustment-layer mappings are explicit, traceable, and reversible.

## 12. Testing requirements

- [ ] Vitest unit tests cover deterministic domain behavior.
- [ ] Tests cover valid, invalid, boundary, and adversarial inputs.
- [ ] Monetary tests cover exactness, rounding, currency mismatch, and zero/negative values where allowed.
- [ ] Date tests cover period boundaries, leap years, timezone-independent date handling, and effective-date transitions as applicable.
- [ ] Idempotency and replay tests cover duplicate commands/events.
- [ ] Invariant tests prove finalized records cannot be mutated.
- [ ] Integration tests cover the documented QuantiFi and MajikMoney public APIs.
- [ ] Contract tests cover peer-engine ports and serialized boundaries.
- [ ] Architecture tests prevent circular dependencies and unsupported deep imports.
- [ ] Security tests cover resource bounds, malformed input, tenant scoping at adapter boundaries, and sensitive-data leakage where applicable.
- [ ] Tests fail before the fix and pass after implementation for bug fixes.

## 13. Documentation and release gates

- [x] Domain README explains purpose, ownership, industry fit, use cases, public APIs, non-goals, and agent routing.
- [x] API_REFERENCE.md reflects the actual public API.
- [ ] README examples compile or execute against the package.
- [ ] Framework documentation identifies versions, authorities, dates, coverage, and exclusions.
- [x] CHANGELOG/release notes identify current public API additions and boundaries; framework behavior changes remain unclaimed.
- [x] Package exports expose only supported entrypoints.
- [x] Package tarball contains required runtime files and intended documentation.
- [x] Consumer install/import smoke test passes.
- [x] `npm run typecheck` passes.
- [x] `npm test` passes.
- [x] `npm run build` passes.
- [x] `npm run check` passes.
- [ ] Release claims do not exceed implemented, tested, and reviewed scope.

## 14. Pull request completion

- [ ] PR summary states the domain and user-facing behavior.
- [ ] Scope, assumptions, ownership boundaries, and non-goals are explicit.
- [ ] Tests and verification commands are listed with actual results.
- [ ] Documentation, exports, and package metadata are updated together.
- [ ] Framework and regulatory source changes include authoritative references.
- [ ] Known limitations and deferred work are identified.
- [ ] No unrelated CI, workflow, dependency, or configuration changes are included without an explicit reason.
- [ ] PR is marked ready only when its acceptance criteria and verification evidence are satisfied.

# Phase 5 — Financial Accounting and Reporting Implementation Plan

> **Current state:** Phase 5 implementation and its authored tests, public exports, domain READMEs, API reference, roadmap, and architecture documentation were merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7). This plan records implementation delivery; it is not evidence that package verification or accounting-domain review passed. Keep those release gates open until their actual evidence is recorded.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Build immutable recognition/measurement policy references and a comparative four-statement reporting projection over complete Trial Balance snapshots.

**Architecture:** Keep the Financial Accounting policy-reference domain separate from Financial Reporting presentation and projection. Financial Reporting consumes complete Trial Balance snapshots, versioned chart mappings, explicit source-referenced cash-flow movements, selected policy references, and notes; it never mutates ledger facts or interprets a framework.

**Tech Stack:** TypeScript ESM, strict TypeScript, Vitest, MajikMoney, QuantiFi.

**Spec:** docs/superpowers/specs/2026-12-30-financial-accounting-reporting-design.md

## Global Constraints

- All runtime code stays under src/core.
- Keep runtime dependencies limited to MajikMoney and QuantiFi.
- Preserve strict TypeScript and exactOptionalPropertyTypes; do not use explicit or inferred any.
- Use ESM relative imports with .js extensions.
- All money is represented with MajikMoney. Aggregate signed values using BigInt minor units; never use JS number arithmetic for amounts.
- Signed statement outputs contain a non-negative MajikMoney magnitude, an explicit sign, and an exact signedMinorUnits string.
- Do not infer recognition, measurement, statement presentation, account sign, cash-flow classification, direct/indirect method, or framework compliance.
- Every postable chart account in a reporting period must be mapped or explicitly excluded.
- Reject Trial Balances with account or dimension filters. Grouped dimension rows may be aggregated back to account scope.
- Preserve posted journals and General Ledger records unchanged; Phase 5 is a pure policy-reference and reporting layer.
- Keep tests, JSDoc, package subpath exports, domain READMEs, roadmap, and checklist aligned with the implementation.

## Review Focus

- A chart version is supplied without mapping coverage for one or more postable accounts: projection must fail and identify each unmapped account.
- A Trial Balance was calculated with account or dimension filters: financial reporting must reject it rather than return a partial statement.
- One account appears in multiple grouped Trial Balance rows: projection must sum every row exactly once.
- A comparative column uses a different book, basis, currency, or stage: projection must reject the incompatible comparison.
- A cash-flow movement has a negative/zero amount, wrong currency, invalid source, or a non-activity line: projection must reject it; it must not silently skip the item.

---

### Task 1: Preserve Trial Balance query scope

**Files:**
- Modify: src/core/trial-balance/types.ts
- Modify: src/core/trial-balance/calculation.ts
- Test: tests/unit/trial-balance.test.ts

**Interfaces:**
- Produce:
  - TrialBalanceQueryScope { accountFilterApplied: boolean; dimensionFilterCount: number; groupByDimensionIds: readonly AccountingDimensionId[]; includeZeroBalances: boolean }.
  - TrialBalance.queryScope: TrialBalanceQueryScope.

- [x] Step 1: Add tests named "reports the complete unfiltered Trial Balance scope", "records account and dimension filters in query scope", and "retains grouping dimensions without marking them as filters".
- [ ] Step 2: Run the Trial Balance test file and confirm the new property assertions fail.
- [x] Step 3: Add TrialBalanceQueryScope and return an immutable queryScope object from calculateTrialBalance using the exact input options.
- [ ] Step 4: Run the Trial Balance test file; confirm all old and new tests pass.
- [x] Step 5: Commit feat: retain trial balance query scope metadata.

### Task 2: Implement Financial Accounting policy references

**Files:**
- Create: src/core/financial-accounting/types.ts
- Create: src/core/financial-accounting/errors.ts
- Create: src/core/financial-accounting/validation.ts
- Create: src/core/financial-accounting/factory.ts
- Create: src/core/financial-accounting/index.ts
- Modify: src/core/common/types.ts
- Test: tests/unit/financial-accounting.test.ts

**Interfaces:**
- Add AccountingIdentifierKind member accounting-policy.
- AccountingPolicyReferenceId = AccountingIdentifier<"accounting-policy">.
- AccountingPolicyKind = "recognition" | "measurement".
- AccountingPolicyStatus = "draft" | "approved" | "superseded".
- AccountingPolicyApproval { approvedAt: AccountingInstant; approvedBy: AccountingActorReference; reason: string }.
- AccountingPolicyReference { id; entityId; bookId; accountingBasisId; kind; subjectCode; title; description?; policySource: AccountingSourceReference; frameworkReferences; effectiveFrom; effectiveToExclusive?; status; version; approval?; audit; events }.
- AccountingPolicyReferenceInput contains id, scope, kind, subject, title/description, source references, effective dates, and audit; the factory supplies draft status, version 1, and the creation event.
- createAccountingPolicyReference(input): AccountingPolicyReference.
- approveAccountingPolicyReference(reference, approval): AccountingPolicyReference.
- supersedeAccountingPolicyReference(reference, approval): AccountingPolicyReference.
- validateAccountingPolicyReference(reference): readonly AccountingValidationIssue[].
- resolveAccountingPolicyReference(policies, query): AccountingPolicyReference; query contains entityId, bookId, accountingBasisId, subjectCode, kind, and asOfDate.

**Behaviors:**
- Validate the full entity/book/basis identity, stable identifier, bounded subject/title/source fields, valid inclusive/exclusive dates, positive version, audit metadata, and event chronology.
- Only draft references can be approved; only approved references can be superseded. Each transition increments version and appends an immutable event.
- Approval requires a valid actor, RFC 3339 time, and reason.
- Resolver selects exactly one approved exact-scope policy effective on asOfDate. Missing and ambiguous candidates throw distinct typed errors.
- Tests cover recognition and measurement, exact date boundaries, wrong entity/book/basis, draft/superseded exclusion, duplicate effective matches, chronology, immutable history, and approval requirements.

- [x] Step 1: Write the failing policy-reference tests, including the effective-from inclusive / effective-to exclusive boundary.
- [ ] Step 2: Run tests and confirm failures are due to the missing policy API.
- [x] Step 3: Implement types, typed errors, validation, immutable factory, transitions, and exact-scope resolver.
- [ ] Step 4: Run the Financial Accounting test file and confirm it passes.
- [x] Step 5: Commit feat: add effective-dated accounting policy references.

### Task 3: Implement financial statement mapping contracts and validation

**Files:**
- Create: src/core/financial-reporting/types.ts
- Create: src/core/financial-reporting/errors.ts
- Create: src/core/financial-reporting/validation.ts
- Create: src/core/financial-reporting/factory.ts
- Create: src/core/financial-reporting/index.ts
- Modify: src/core/common/types.ts
- Test: tests/unit/financial-reporting.test.ts

**Interfaces:**
- Add identifier kinds financial-statement-mapping, financial-statement-line, financial-statement-note, and financial-statement-movement.
- FinancialStatementType = statement-of-financial-position | income-statement | cash-flow-statement | statement-of-changes-in-equity.
- FinancialStatementLineKind = heading | detail | subtotal | total.
- FinancialStatementAmountBasis = opening-balance | period-movement | ending-balance.
- FinancialStatementPositiveSide = debit | credit.
- FinancialStatementCashFlowRole = opening-cash | operating | investing | financing | closing-cash.
- FinancialStatementLineDefinition { id; statementType; code; label; kind; displayOrder; parentLineId?; cashFlowRole? }.
- FinancialStatementAccountMapping { chartOfAccountsId; accountId; lineId; amountBasis; positiveSide }.
- FinancialStatementAccountExclusion { chartOfAccountsId; accountId; reason }.
- FinancialStatementReconciliationRule { id; name; statementType; leftLineIds; rightLineIds }.
- FinancialStatementMappingSet { id; bookId; accountingBasisId; name; version; frameworkReference?; lines; accountMappings; excludedAccounts; reconciliationRules; audit }.
- createFinancialStatementMappingSet(input): FinancialStatementMappingSet.
- validateFinancialStatementMappingSet(mappingSet): readonly AccountingValidationIssue[].

**Behaviors:**
- Validate unique line IDs and statement/code pairs, same-statement parent relationships, no cycles, a maximum 32-level hierarchy, and child-bearing subtotal/total lines.
- Only detail lines accept account mappings. Only cash-flow statement detail lines accept cashFlowRole.
- Statement of financial position accepts only ending-balance account mappings; income statement only period-movement; changes in equity accepts opening/period/ending; cash-flow opening/closing lines accept only the corresponding opening/ending balance mapping.
- Cash-flow activity lines (operating/investing/financing) receive movement inputs, not account postings.
- Validate unique mapping keys, valid IDs, explicit positive side, non-empty exclusion reason, bounded counts, and reconciliation references confined to one statement.
- Factory returns a detached, recursively frozen mapping set.
- Tests cover each statement type's allowed mapping bases, hierarchy cycles/mismatches, duplicate mappings, invalid cash-flow roles, and resource bounds.

- [ ] Step 1: Write failing mapping-validation tests for hierarchy, duplicate mapping, allowed measure, cash-flow roles, and reconciliation references.
- [ ] Step 2: Run the reporting test file and confirm the new mapping API is missing.
- [x] Step 3: Implement the mapping contracts, limits, validator, factory, and typed error.
- [ ] Step 4: Run mapping tests and confirm they pass.
- [x] Step 5: Commit feat: define financial statement mapping sets.

### Task 4: Implement comparative statement projection

**Files:**
- Create: src/core/financial-reporting/projection.ts
- Extend: src/core/financial-reporting/types.ts
- Extend: src/core/financial-reporting/validation.ts
- Test: tests/unit/financial-reporting.test.ts

**Interfaces:**
- FinancialStatementAmount { currencyCode; magnitude: MajikMoney; sign: "positive" | "negative" | "zero"; signedMinorUnits: string }.
- FinancialStatementNote { id; number; title; source: AccountingSourceReference; relatedLineIds; policyReferenceIds }.
- FinancialStatementCashFlowMovement { id; lineId; direction: "inflow" | "outflow"; amount: MajikMoney; source: AccountingSourceReference }.
- FinancialStatementPeriodInput { label; context: AccountingContext; chart: ChartOfAccountsDefinition; trialBalance: TrialBalance; cashFlowMovements; notes; policyReferences }.
- FinancialStatementProjectionInput { mappingSet; periods: readonly FinancialStatementPeriodInput[] }.
- projectFinancialStatements(input): FinancialStatementProjection.

**Behaviors:**
- Require 1–5 unique period labels/IDs and a common entity, book, basis, functional currency, and Trial Balance stage.
- Validate each Trial Balance against its context and chart; reject account/dimension filters; permit grouped rows and aggregate them by account.
- For every postable chart account, require an account mapping or explicit exclusion for that chart version. Reject missing chart versions or references to missing/header accounts.
- Require every policy reference to be approved, effective for the period date, and scoped to the selected entity/book/basis. Notes must link to valid statement lines and selected policies.
- Compute line amounts from exact opening, period, or ending signed minor units and the mapping's explicit debit/credit positive side.
- Cash-flow movements must be positive MajikMoney in the selected currency, have a valid source and ID, and target an operating/investing/financing line. Opening/closing cash is mapped from Trial Balance account balances.
- Aggregate subtotal/total lines from their descendant values deterministically; headings contain no amount.
- Evaluate every configured reconciliation rule using exact signed minor units and always evaluate opening cash + net cash movements = closing cash.
- Return comparative columns with Trial Balance provenance, per-line account/source lineage, applied policies, notes, and reconciliation outcomes.
- Tests cover filtered Trial Balance rejection, full chart coverage, grouped rows, exact amounts above Number.MAX_SAFE_INTEGER, comparative compatibility, source lineage, hierarchy subtotals, cash-flow reconciliation, equity reconciliation, and malformed notes/policies/movements.

- [x] Step 1: Write failing projection tests for one-period SFP/income/equity outputs, including explicit signs and subtotals.
- [ ] Step 2: Run tests and confirm projection API is missing.
- [x] Step 3: Implement validation and projection using BigInt minor-unit accumulators.
- [ ] Step 4: Add failing cash-flow and comparative tests; run to confirm expected failure.
- [x] Step 5: Implement explicit cash-flow input, account-derived opening/closing cash, comparative columns, policy/note lineage, and reconciliation results.
- [ ] Step 6: Run the full Financial Reporting test file and confirm it passes.
- [x] Step 7: Commit feat: project comparative financial statements.

### Task 5: Publish domains and update Phase 5 documentation

**Files:**
- Modify: src/core/index.ts
- Modify: package.json
- Modify: README.md, API_REFERENCE.md, INSTALLATION_GUIDE.md, AGENTS.md
- Modify: CHECKLIST.md, ROADMAP.md, MASTERPLAN.md
- Modify: docs/README.md and docs/architecture/IMPLEMENTATION_ROADMAP.md, ACCOUNTING_DOMAIN_MAP.md, ARCHITECTURE.md, DECISIONS.md
- Modify: src/core/README.md
- Create/update: src/core/financial-accounting/README.md
- Create/update: src/core/financial-reporting/README.md

**Behaviors:**
- Export Financial Accounting and Financial Reporting from the core/root facade and package subpaths.
- Update domain routing and agent guidance with exact ownership and boundaries.
- Document account mapping coverage, comparative constraints, query-scope enforcement, cash-flow inputs, signed amount representation, reconciliation, source lineage, and all non-goals.
- Mark Phases 0–4 merged and Phase 5 in the consolidated PR. Do not mark package checks as passed without output.

- [x] Step 1: Add root exports and the two package export-map entries.
- [x] Step 2: Update domain READMEs, API reference, installation guide, and agent routing.
- [x] Step 3: Update roadmap, checklist, architecture decisions, masterplan, and repo README.
- [ ] Step 4: Inspect all changed markdown links and export names.
- [x] Step 5: Commit docs: publish phase 5 financial accounting and reporting.

## Final verification

- Run the focused Phase 5 tests and full npm test.
- Run npm run check.
- Verify packed root, financial-accounting, and financial-reporting imports.
- Inspect all diffs for exactOptionalPropertyTypes, stable ordering, source lineage, account coverage, policy effective dates, comparative constraints, and signed amount arithmetic.
- Do not treat the milestone as release-verified until typecheck, full Vitest, build, packed-consumer checks, and the required accounting-domain review have recorded evidence.


## Milestone closeout

- [x] Phase 5 implementation merged to `main` in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7).
- [x] Financial Accounting and Financial Reporting public surfaces, tests, package exports, and domain documentation merged.
- [x] Roadmap, checklist, masterplan, README, architecture roadmap, documentation index, and core domain status synchronized in the follow-up documentation PR.
- [ ] Record focused and full regression test results for the merged `main` revision.
- [ ] Record `npm run check` output for the merged `main` revision.
- [ ] Verify packed root and Phase 5 subpath imports.
- [ ] Record accounting-domain review of statement signs and example output before framework-specific claims.

The implementation milestone is delivered. Package release verification and professional/domain review are intentionally tracked separately and are not implied by the merge of PR #7.

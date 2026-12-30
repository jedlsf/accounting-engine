# Phase 5 — Financial Accounting and Reporting Implementation Plan

Spec: docs/superpowers/specs/2026-12-30-financial-accounting-reporting-design.md

Goal: Implement the policy-reference and four-statement reporting foundation defined in the Phase 5 spec. Keep the two domain boundaries independent.

## Global constraints

- TypeScript ESM, strict mode, exactOptionalPropertyTypes, Vitest.
- All runtime code remains under src/core; no runtime dependencies beyond MajikMoney and QuantiFi.
- All money is represented with MajikMoney. Aggregate signed values using BigInt minor units; never use JS number arithmetic for amounts.
- Public APIs and every public type/function require useful JSDoc.
- Do not infer accounting-framework rules, statement mapping, account-side sign, cash-flow class, recognition, or measurement.
- Keep posted journal/ledger records unchanged. Phase 5 is a pure reporting/policy-reference layer.
- Every report must retain the source metadata needed to reproduce its projection.
- Tests are authored before implementation; run focused tests and the full suite wherever a development runtime is available. Do not claim verification without command output.

## Task 1 — Trial Balance query scope metadata

Files:
- Modify: src/core/trial-balance/types.ts
- Modify: src/core/trial-balance/calculation.ts
- Test: tests/unit/trial-balance.test.ts

Interface:
- Add TrialBalanceQueryScope: accountFilterApplied: boolean, dimensionFilterCount: number, groupByDimensionIds: readonly AccountingDimensionId[], includeZeroBalances: boolean.
- Add queryScope to TrialBalance.

Behaviors:
- Return immutable query-scope metadata from the exact calculation input.
- Tests assert full-scope, account-filtered, dimension-filtered, grouped, and zero-balance query metadata.

## Task 2 — Financial Accounting policy references

Files:
- Create: src/core/financial-accounting/types.ts
- Create: src/core/financial-accounting/errors.ts
- Create: src/core/financial-accounting/validation.ts
- Create: src/core/financial-accounting/factory.ts
- Create: src/core/financial-accounting/index.ts
- Test: tests/unit/financial-accounting.test.ts
- Modify: src/core/common/types.ts

Interfaces:
- Add identifier kind accounting-policy.
- AccountingPolicyReference, AccountingPolicyReferenceInput, AccountingPolicyKind, AccountingPolicyStatus, and AccountingPolicyApproval.
- createAccountingPolicyReference(input): AccountingPolicyReference.
- validateAccountingPolicyReference(reference).
- resolveAccountingPolicyReference(policies, { entityId, bookId, accountingBasisId, subjectCode, kind, asOfDate }).

Behaviors:
- Validate entity/book/basis scope, dates, subject/title, source references, version, and approval state.
- Approved/superseded references require explicit approval actor/time.
- Resolution selects exactly one approved reference matching full scope and inclusive-start/exclusive-end effectiveness; zero or multiple candidates throw typed errors.
- Return detached, immutable policy references.

## Task 3 — Financial Reporting types, mapping factory, and validation

Files:
- Create: src/core/financial-reporting/types.ts
- Create: src/core/financial-reporting/errors.ts
- Create: src/core/financial-reporting/validation.ts
- Create: src/core/financial-reporting/factory.ts
- Create: src/core/financial-reporting/index.ts
- Test: tests/unit/financial-reporting.test.ts
- Modify: src/core/common/types.ts

Interfaces:
- Add identifier kinds financial-statement-mapping, financial-statement-line, and financial-statement-note.
- Define statement, line-kind, amount-basis, cash-flow-role, framework metadata, account-mapping, account-exclusion, reconciliation-rule, mapping-set, period-input, note, movement, amount, line-value, reconciliation-result, column, statement, and projection contracts.
- createFinancialStatementMappingSet(input): FinancialStatementMappingSet.
- validateFinancialStatementMappingSet(mappingSet).

Behaviors:
- Validate unique IDs/codes, line hierarchy, same-statement parentage, cycles/depth, aggregate children, mapping targets, allowed measure per statement, unique account mappings, cash-flow roles, explicit exclusions, and reconciliation references.
- Every postable account in each chart used by a period must be mapped or explicitly excluded for that chart version.
- Bound all arrays and strings.

## Task 4 — Policy validation and statement input boundary

Files:
- Modify: src/core/financial-accounting/validation.ts
- Extend: src/core/financial-reporting/validation.ts
- Test: both Phase 5 test files.

Behaviors:
- Validate every applied policy is approved and effective for the period date and matches the entity/book/basis.
- Validate Trial Balance book/period/dates/as-of/stage/currency and chart version.
- Reject account/dimension-filtered Trial Balances; allow dimension-grouped rows that can be aggregated back to account level.
- Require 1–5 comparative columns with unique labels/periods and common book/entity/basis/currency/stage.
- Validate note line IDs/policy IDs and all source references.

## Task 5 — Financial statement projection engine

Files:
- Create: src/core/financial-reporting/projection.ts
- Extend: src/core/financial-reporting/types.ts
- Test: tests/unit/financial-reporting.test.ts

Behaviors:
- Convert Trial Balance row opening, period, and ending signed balances to exact BigInt minor units.
- Apply each account mapping's explicit positive side; aggregate every dimension-grouped row for that account.
- Build deterministic line values and subtotals/totals from the mapping hierarchy.
- Preserve source chart/account/basis mappings on each line.
- Build the statement of financial position, income statement, and changes-in-equity columns from Trial Balance values.
- Build the cash-flow statement only from explicit positive MajikMoney movements mapped to operating/investing/financing lines. Derive opening/closing cash from explicit account mappings.
- Evaluate caller-defined reconciliation rules; always evaluate opening cash + net supplied flows = closing cash.
- Return 1–5 comparative period columns with their Trial Balance provenance, approved policy references, notes, and source lineage.
- Return signed amounts as exact signed minor-unit strings plus non-negative MajikMoney magnitude and explicit sign.

## Task 6 — Public exports and package subpaths

Files:
- Modify: src/core/index.ts
- Modify: package.json
- Test: tests/unit/public-exports.test.ts (or extend the existing export contract test if present).

Behaviors:
- Export both domains from the core/root facade.
- Add ./financial-accounting and ./financial-reporting export-map entries.
- No persistence repository is required: policy references and statement projections are pure immutable inputs/outputs.

## Task 7 — Documentation and planning

Files:
- Modify: README.md
- Modify: API_REFERENCE.md
- Modify: INSTALLATION_GUIDE.md
- Modify: AGENTS.md
- Modify: CHECKLIST.md
- Modify: ROADMAP.md
- Modify: MASTERPLAN.md
- Modify: docs/README.md
- Modify: docs/architecture/IMPLEMENTATION_ROADMAP.md
- Modify: docs/architecture/ACCOUNTING_DOMAIN_MAP.md
- Modify: docs/architecture/ARCHITECTURE.md
- Modify: docs/architecture/DECISIONS.md
- Modify: src/core/README.md
- Create/update: src/core/financial-accounting/README.md
- Create/update: src/core/financial-reporting/README.md
- Create: this spec and implementation plan.

Behaviors:
- Mark Phases 0–4 merged and Phase 5 implementation in the current consolidated PR.
- Route policy-reference tasks to Financial Accounting and statement projection tasks to Financial Reporting.
- Document explicit cash-flow input requirements, signed amount representation, account mapping coverage, comparative consistency, reconciliation, source lineage, and all non-goals.
- Keep build/test/packed-consumer gates unchecked until actual evidence exists.

## Final verification and review

- Run npm run check in a network-enabled development environment.
- Verify packed root, financial-accounting, and financial-reporting consumer imports.
- Inspect all diffs for exactOptionalPropertyTypes, stable ordering, source lineage, account coverage, policy effective dates, comparative constraints, and signed amount arithmetic.
- Request a fresh code review where available; resolve Critical and Important findings with failing regression tests first.
- Keep the PR draft if verification cannot be executed; report precisely what has and has not been run.

# Notes and Disclosures Implementation Plan

> **For agentic workers:** Execute this plan task-by-task using the available repository workflow. Steps use checkbox syntax for tracking.

**Goal:** Add a focused public module that assembles structured, source-linked disclosure sections against one selected column of a complete Financial Reporting projection.

**Architecture:** `notes-and-disclosures` consumes a complete Financial Reporting projection, a selected column index, note metadata and policy snapshots. It derives mapping-set/common scope metadata from the projection, validates explicit content/evidence categories and returns an immutable assembly; it does not interpret standards or generate unsupported content.

**Tech Stack:** TypeScript (strict ESM), MajikMoney, existing Accounting Engine shared validation/immutability helpers, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-notes-and-disclosures-design.md`

## Global Constraints

- All runtime implementation lives under `src/core`; use ESM relative imports with `.js` extensions.
- Use MajikMoney for every currency-bearing measurement; never use native JavaScript number arithmetic for money.
- Do not introduce explicit or inferred `any`, runtime dependencies, implicit currency conversion, framework inference or a reverse peer-engine dependency.
- Reuse Financial Reporting's existing `FinancialStatementProjection`, selected `FinancialStatementProjectionColumn`, `FinancialStatementNote`, statement-line and policy snapshots.
- Keep public APIs behind curated core/root barrels and an explicit package subpath.
- Do not claim framework applicability, complete disclosure coverage, audit assurance, filing or regulatory compliance.
- Clone/freeze plain snapshots separately from MajikMoney class instances.

## Review Focus

1. A note references a statement line or policy that is absent from the selected report column — reject it.
2. A negative, zero or mismatched-currency money magnitude conflicts with its separate sign — reject it.
3. A professional-judgment section omits its evidence, preparer timestamp, or supplies only half of reviewer metadata — reject it.
4. Missing note metadata, duplicate note/section/measurement IDs, and empty sections — reject them deterministically.
5. An unsupported disclosure is marked required — preserve it and mark assembly incomplete; never silently omit it.

## File Map

- Create `tests/unit/notes-and-disclosures.test.ts`: focused consumer-facing contract tests.
- Create `src/core/notes-and-disclosures/types.ts`: public immutable input/output contracts and bounds.
- Create `src/core/notes-and-disclosures/errors.ts`: typed validation error.
- Create `src/core/notes-and-disclosures/validation.ts`: boundary, scope, evidence, sign, and bounds validation.
- Create `src/core/notes-and-disclosures/factory.ts`: immutable snapshot factory and state summary.
- Create `src/core/notes-and-disclosures/index.ts`: curated exports.
- Create `src/core/notes-and-disclosures/README.md`: ownership, public API, non-goals and routing.
- Modify `src/core/common/types.ts`: add branded disclosure ID kinds.
- Modify `src/core/index.ts` and `package.json`: deliberate public exports.
- Modify `API_REFERENCE.md`, `README.md`, `AGENTS.md`, `src/core/README.md`, `src/core/financial-reporting/README.md`, `docs/README.md`, `docs/architecture/ACCOUNTING_DOMAIN_MAP.md`, `docs/architecture/REPORTING_AND_ASSURANCE.md`, `docs/architecture/IMPLEMENTATION_ROADMAP.md`, `ROADMAP.md`, `CHECKLIST.md`, and `docs/architecture/DECISIONS.md`: update ownership, status and acceptance gates.
- Keep `MASTERPLAN.md` aligned only if its reporting scope/status language requires a corresponding change.

---

### Task 1: Specify the public disclosure contract in tests

**Interfaces:**
- Consumes: Existing Financial Reporting column, notes and policy types.
- Produces: Expected `createDisclosureAssembly` and `validateDisclosureAssemblyInput` behavior described in the spec.

- [x] Write tests for a supported disclosure assembly, all four section kinds, and immutable MajikMoney snapshot cloning.
- [x] Write tests for `assembled`, `requires-review` and `incomplete` states, including `coverageAssessment: "not-assessed"`.
- [x] Write rejection tests for invalid line/policy references, unmatched note IDs, duplicates, missing evidence, half-specified review metadata, invalid amounts/signs/currencies and bounds.
- [ ] Run `npm test -- tests/unit/notes-and-disclosures.test.ts` and confirm the tests fail because the new module/API is not implemented.

### Task 2: Implement the disclosure contracts and factory

**Files:**
- Create: `src/core/notes-and-disclosures/types.ts`
- Create: `src/core/notes-and-disclosures/errors.ts`
- Create: `src/core/notes-and-disclosures/validation.ts`
- Create: `src/core/notes-and-disclosures/factory.ts`
- Create: `src/core/notes-and-disclosures/index.ts`

**Interfaces:**
- Consumes: `FinancialStatementProjection`, selected column index, `FinancialStatementNote`, `AccountingPolicyReference`, shared audit/source/actor types, MajikMoney.
- Produces: `DisclosureAssembly`, `DisclosureSection`, `DisclosureMeasurement`, `createDisclosureAssembly(input)`, `validateDisclosureAssemblyInput(input)`.

- [x] Define branded assembly, section and measurement IDs; declare the four discriminated section kinds and measurement value variants.
- [x] Implement deterministic validation for report scope, exact note coverage, reference resolution, uniqueness, evidence, sign/currency consistency and configured limits.
- [x] Implement the validation error and immutable factory; clone MajikMoney separately from plain data.
- [x] Add JSDoc for every exported symbol and meaningful public field.
- [ ] Run the focused tests and verify all expected scenarios pass.

### Task 3: Publish the deliberate API surface

**Files:**
- Modify: `src/core/common/types.ts`
- Modify: `src/core/index.ts`
- Modify: `package.json`

- [x] Add `disclosure-assembly`, `disclosure-section` and `disclosure-measurement` identifier kinds.
- [x] Export the new barrel from `src/core/index.ts`.
- [x] Add the `./notes-and-disclosures` package export with matching JS and declaration paths.
- [ ] Verify every configured export path has a real source `index.ts`; do not add dependencies or change package version.

### Task 4: Align domain and product documentation

**Files:** Update the domain README, core map, Financial Reporting README, root README, API Reference, AGENTS, docs index, domain map, Reporting and Assurance architecture, Phase 14 roadmap, strategic roadmap, checklist, and decisions as listed in the file map.

- [x] State clearly that structured assembly exists, while pack-driven applicability and complete framework-aware disclosure generation remain planned.
- [x] Document all four section kinds, exact snapshot links, state semantics, bounds, immutable snapshot behavior and public imports.
- [x] Preserve audit, Budget Engine, framework and regulator ownership boundaries.
- [x] Add ADR-043 for explicit disclosure evidence and no implied framework completeness.
- [x] Mark only the delivered Notes and Disclosures foundation checklist items complete; leave audit, reconciliation, MIS and framework-pack requirements unchecked.

### Task 5: Review and verify the branch

- [x] Review the branch diff for export consistency, documentation accuracy, strict typing, unbounded input paths, and any reverse dependency.
- [ ] Run `npm run check` and packed-consumer root/subpath import verification when a local repository/dependency environment is available.
- [x] Inspect available GitHub checks and record actual results; no Actions workflows, combined status checks or workflow runs were configured for the branch commit.
- [x] Create a draft PR if full local verification cannot be executed; state the limitation explicitly.

## Execution Notes

The GitHub repository connector was used to edit the remote branch. This execution environment does not contain a repository checkout or installed project dependencies and outbound GitHub cloning is unavailable. Local Vitest/typecheck/build/packed-consumer commands therefore could not be run. The PR remains draft pending those checks. The test-first red run was not possible, but the full contract tests were committed before the source implementation.

## Final branch record

- Draft PR: https://github.com/jedlsf/accounting-engine/pull/13
- Branch: `feat/notes-and-disclosures`; base: `main`.
- The branch is maintained as a single consolidated commit. The final compare contains the source module, focused tests, public exports, domain documentation and roadmap updates.
- GitHub reports the PR is open, draft and mergeable. No Actions workflows or commit status checks are configured.
- Local test/typecheck/build/pack verification remains unexecuted. Keep the PR in draft until `npm run check` and package-consumer import checks pass in a project checkout.

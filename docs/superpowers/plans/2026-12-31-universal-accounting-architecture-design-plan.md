# Universal Accounting Architecture Design Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align Accounting Engine's strategic and technical documentation around a universal, extensible accounting core, complete reporting/assurance design, and a one-way Accounting Engine-to-Budget Engine integration boundary.

**Architecture:** Preserve the existing core and peer-engine separation. Document jurisdiction/framework/industry packs, provider-neutral persistence expansion, accounting actuals read contracts, reporting/assurance domains, and adapter conformance without creating runtime APIs. Budget Engine depends on Accounting Engine and consumes processed posted actuals; Accounting Engine does not call or import Budget Engine.

**Tech Stack:** Markdown documentation, existing TypeScript SDK contracts, GitHub PR workflow.

**Spec:** [Universal Accounting Architecture and Reporting Completeness Design](../specs/2026-12-31-universal-accounting-architecture-design.md)

## Global Constraints

- No runtime TypeScript behavior, package dependency, package export or version change in this documentation PR.
- Runtime dependencies remain `@thezelijah/majik-money` and `@thezelijah/quanti-fi`.
- Never add a Budget Engine dependency, import, type, callback or plugin host to Accounting Engine.
- Budget Engine owns budgets, versions, approvals, commitments, forecasts and budget-versus-actual calculations.
- Accounting actuals must come from committed posted journal/General Ledger facts and preserve exact scope, currency, reversal lineage and provenance.
- Do not claim planned or prototype domains are implemented.
- Do not call a report audited without external independent-auditor evidence.
- Preserve the current package API and existing public export map.
- Do not alter source issuances or effective dates without current source verification and qualified review.

## Review Focus

- A one-way budget integration must not introduce a callback or interface in Accounting Engine that reverses dependency direction.
- Budget actuals must exclude unposted/draft records and distinguish adjusted, unadjusted and post-closing stages.
- A filtered or incomplete Trial Balance must not become a full financial statement or complete actuals snapshot.
- Audit-ready evidence must not be represented as an auditor opinion or certification.
- Notes and MIS plans must distinguish structured accounting outputs from external disclosure text and operational KPIs.

---

### Task 1: Add approved architecture design and integration boundaries

**Files:**
- Create: `docs/superpowers/specs/2026-12-31-universal-accounting-architecture-design.md`
- Create: `docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md`
- Create: `docs/architecture/REPORTING_AND_ASSURANCE.md`
- Create: `docs/architecture/JURISDICTION_AND_FRAMEWORK_PACKS.md`

- [x] Include the three approaches considered and why the one-way pack/adapter model is selected.
- [x] Document that Accounting Engine exposes processed posted actuals and helpers, while Budget Engine imports/consumes Accounting Engine.
- [x] Document that any optional bridge/adapter is Budget-side or application-owned, never a callback hosted by Accounting Engine.
- [x] Document the ten report deliverables with current capability status and limits.
- [x] Document jurisdiction, persistence, framework-pack and adapter-conformance acceptance requirements.

### Task 2: Align strategic product documents

**Files:**
- Modify: `MASTERPLAN.md`
- Modify: `ROADMAP.md`

- [x] Correct the current Wave D status to reflect merged PR #11 and the intentionally internal/unpublished prototype boundary.
- [x] Add audit support, notes/disclosures, unified reconciliation, MIS and accounting actuals to the target scope.
- [x] Sequence new milestones for reporting/assurance, jurisdiction/framework-pack architecture and production/ecosystem composition.
- [x] Keep Budget Engine as a downstream consumer and outside Accounting Engine ownership.

### Task 3: Align technical roadmap and acceptance checklist

**Files:**
- Modify: `docs/architecture/IMPLEMENTATION_ROADMAP.md`
- Modify: `CHECKLIST.md`

- [x] Add detailed phases for reporting/assurance and reconciliation completeness.
- [x] Add hierarchical jurisdiction and independently versioned framework/industry-pack requirements.
- [x] Add provider persistence expansion and adapter conformance acceptance.
- [x] Add a downstream Budget Engine consumer contract and tests for actuals scope/provenance to the future implementation checklist.
- [x] Add report-specific acceptance criteria for the ten deliverables.
- [x] Keep new, unimplemented work unchecked.

### Task 4: Align public and agent-facing documentation

**Files:**
- Modify: `AGENTS.md`
- Modify: `README.md`
- Modify: `API_REFERENCE.md`
- Modify: `docs/README.md`
- Modify: `docs/architecture/ACCOUNTING_DOMAIN_MAP.md`
- Modify: `docs/architecture/DECISIONS.md`
- Modify: `docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md`
- Modify: `src/core/financial-reporting/README.md`
- Modify: `src/core/management-accounting/README.md`
- Modify: `src/core/persistence/README.md`

- [x] Make report coverage and implementation status consistent across API, README and domain docs.
- [x] Add domain routing for Audit Support, Notes and Disclosures, Reconciliation and MIS as planned capabilities.
- [x] Clarify accounting actuals versus budget/forecast ownership.
- [x] State that persistence expansion is a target and current repositories remain limited to existing exports.
- [x] Record architecture decisions for one-way Budget Engine consumption, jurisdiction hierarchy and reporting/assurance separation.

### Task 5: Documentation verification

**Files:** All changed Markdown documents.

- [x] Check internal relative links and anchors added by this change.
- [x] Search for contradictory statements that Wave D is unmerged or that the current branch still has missing prototype barrels that were already corrected by PR #11.
- [x] Search for any reverse Budget Engine dependency, callback, or ownership ambiguity.
- [x] Search for inaccurate "audited", "compliant", "implemented" and "complete" claims.
- [x] Confirm no source code, package exports, dependencies, package version or runtime APIs changed.
- [x] Record the exact changed file list and PR scope.

---

## Verification

Run Markdown/link and repository-specific checks available in the environment. If the repository's npm environment is unavailable, state that limitation; do not claim typecheck, tests or build passed. Since this plan changes documentation only, do not change runtime code to satisfy checks.

## PR completion

- [x] Create one consolidated PR from the documentation branch: PR #12.
- [x] Summarize architecture decisions and report coverage in the PR body.
- [x] Explicitly state that Budget Engine is a downstream consumer and remains out of this package's dependencies.
- [x] Leave PR #12 open for review; it has not been merged.


## Execution and verification record

- **Branch:** `docs/universal-accounting-architecture-plan`
- **Commit:** `ac40012dc710b91b2030a792c54363767ade5854b700876ceb461e7f41d90e28` (initial consolidated documentation commit; follow-up structural fixes are included in the PR branch).
- **Pull request:** [#12](https://github.com/jedlsf/accounting-engine/pull/12), open and not merged.
- **Scope:** 23 Markdown files changed in the initial compare; follow-up changes are limited to four Markdown README/module-map files. No TypeScript source, package exports, dependency declarations, package version, or runtime API changed.
- **Link review:** Relative documentation links added or referenced by the changes were checked against the branch tree; the new architecture/spec/plan targets exist.
- **Architecture review:** The Budget Engine dependency is one-way (`Budget Engine -> Accounting Engine`). No Accounting Engine callback/class/function adapter is designed. Budget Engine consumes processed posted actuals and accounting context through its own adapter/application composition.
- **Status review:** Wave D PR #11 is recorded as merged, while prototypes remain internal/unexported and unverified. Current persistence scope is accurately limited to journal, General Ledger and period-control repositories. Planned work remains unchecked in the development checklist.
- **Runtime verification:** `npm run check`, typecheck, tests and build were not run because this session used the remote GitHub editing interface without a local repository checkout. No passing result is claimed.
- **Final review:** Author self-review against the approved design and changed-file diff; no independent reviewer/subagent tool was available. Heading-order issues found in module READMEs were corrected. PR is left open for the repository owner's review.

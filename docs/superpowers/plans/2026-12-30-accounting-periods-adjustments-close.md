# Phase 4 — Accounting Periods, Adjustments, and Close Implementation Plan

> **For agentic workers:** Use the Superpowers test-driven-development workflow. Each behavior begins with a failing real-behavior test, then the minimum implementation, then full-suite verification.

**Goal:** Deliver the entire Phase 4 milestone described in \`docs/superpowers/specs/2026-12-30-accounting-periods-adjustments-close-design.md\`.

**Architecture:** Accounting Foundations remains the owner of immutable period references; Phase 4 adds versioned period-control snapshots and related close/adjustment records. The journal repository enforces period posting permission inside its atomic commit boundary. General Ledger and Trial Balance remain derived from committed journal history.

**Tech stack:** TypeScript ESM, MajikMoney, QuantiFi, Vitest.

## Global constraints

- All runtime code stays under \`src/core\`.
- Keep runtime dependencies limited to MajikMoney and QuantiFi.
- Preserve strict TypeScript and \`exactOptionalPropertyTypes\`; no explicit or inferred \`any\`.
- Use ESM relative imports with \`.js\` extensions.
- Use MajikMoney for all monetary values; do not perform monetary calculations in this phase.
- Never mutate/delete posted journals or ledger postings.
- Keep adapters provider-neutral and all operations bounded.
- Do not silently infer framework rules, cutoffs, period boundaries, accounting dates, or authorization.
- Preserve the ungoverned-period compatibility rule until a control is registered.

## Implementation tasks

### Task 1 — Period control and close contracts

**Files**
- Create: \`src/core/accounting-periods-and-close/types.ts\`
- Create: \`src/core/accounting-periods-and-close/errors.ts\`
- Create: \`src/core/accounting-periods-and-close/validation.ts\`
- Create: \`src/core/accounting-periods-and-close/factory.ts\`
- Create: \`src/core/accounting-periods-and-close/lifecycle.ts\`
- Create: \`src/core/accounting-periods-and-close/index.ts\`
- Test: \`tests/unit/accounting-periods-and-close.test.ts\`

**Behaviors**
- Create period controls only from a matching, valid foundation period and audit metadata.
- Implement open → soft-closed → closed and explicitly authorized reopen → open transitions.
- Reject invalid transitions, cross-book/period references, non-monotonic timestamps, stale versions, and closed-period posting.
- Write tests first and observe the expected failures before implementation.

### Task 2 — Close checklist and approvals

**Files**
- Extend: \`src/core/accounting-periods-and-close/types.ts\`
- Extend: \`src/core/accounting-periods-and-close/factory.ts\`
- Extend: \`src/core/accounting-periods-and-close/lifecycle.ts\`
- Extend: \`tests/unit/accounting-periods-and-close.test.ts\`

**Behaviors**
- Create bounded checklists and required tasks.
- Complete tasks with evidence references; allow explicit reasoned waivers.
- Submit only when every required task is complete or waived.
- Record approvals with actor/time/reason and enforce the configured approval count.
- Permit period hard close only with an approved matching checklist.

### Task 3 — Period adjustments, authorization, and late entries

**Files**
- Create: \`src/core/accounting-periods-and-close/adjustments.ts\`
- Create: \`src/core/accounting-periods-and-close/posting-policy.ts\`
- Modify: \`src/core/journal-accounting/types.ts\`
- Modify: \`src/core/journal-accounting/posting.ts\`
- Modify: \`src/core/common/types.ts\`
- Test: \`tests/unit/accounting-periods-and-close.test.ts\`

**Behaviors**
- Model accrual, deferral, correction, late-entry, recurring, closing, manual-adjustment, and reversal authorizations.
- Link authorizations to one or more explicit journal IDs; approve/reject with immutable events.
- Preserve source/original accounting dates separately from the target journal accounting date.
- Add optional authorization/checklist identifiers to journal posting items and include them in the canonical request fingerprint.
- Enforce open/soft-close/hard-close and cutoff policy by journal type and evidence at the commit boundary.
- Prove that a period-close/posting race is prevented by adapter-level atomic validation, not only by an application preflight.

### Task 4 — Recurring journal schedules

**Files**
- Create: \`src/core/accounting-periods-and-close/recurrence.ts\`
- Extend: \`src/core/accounting-periods-and-close/types.ts\`
- Extend: \`tests/unit/accounting-periods-and-close.test.ts\`

**Behaviors**
- Define immutable reusable templates with explicit MajikMoney line values.
- Generate bounded daily/weekly/monthly/quarterly/annual occurrence descriptors.
- Make month-end behavior explicit and deterministic across leap years.
- Derive stable occurrence keys from schedule ID and occurrence date.
- Implement pause/resume/complete lifecycle. Do not create journal IDs or auto-post.

### Task 5 — Provider-neutral persistence and store integration

**Files**
- Modify: \`src/core/persistence/types.ts\`
- Modify: \`src/core/persistence/in-memory.ts\`
- Modify: \`src/core/persistence/factory.ts\`
- Modify: \`src/core/persistence/index.ts\`
- Modify: \`tests/unit/persistence.test.ts\`
- Modify: \`tests/unit/accounting-periods-and-close.test.ts\`

**Behaviors**
- Add period-control, checklist, authorization, and schedule repositories with optimistic expected-version appends.
- Keep all records isolated per in-memory adapter instance.
- Enforce journal period policies inside the same synchronous mutation boundary as journal commit.
- Add store-level period-aware posting orchestration and keep existing General Ledger projection flow intact.
- Ensure rejected commands leave journals, period snapshots, and ledger projection state unchanged.

### Task 6 — Public exports, documentation, and repository planning

**Files**
- Modify: \`src/core/index.ts\`
- Modify: \`package.json\`
- Modify: \`README.md\`
- Modify: \`API_REFERENCE.md\`
- Modify: \`INSTALLATION_GUIDE.md\`
- Modify: \`AGENTS.md\`
- Modify: \`CHECKLIST.md\`
- Modify: \`ROADMAP.md\`
- Modify: \`MASTERPLAN.md\`
- Modify: \`docs/README.md\`
- Modify: \`docs/architecture/ACCOUNTING_DOMAIN_MAP.md\`
- Modify: \`docs/architecture/ARCHITECTURE.md\`
- Modify: \`docs/architecture/DECISIONS.md\`
- Modify: \`docs/architecture/IMPLEMENTATION_ROADMAP.md\`
- Modify: \`src/core/README.md\`
- Modify: \`src/core/accounting-periods-and-close/README.md\`
- Modify: \`src/core/journal-accounting/README.md\`
- Modify: \`src/core/persistence/README.md\`
- Create: this specification and implementation plan.

**Behaviors**
- Publish only the implemented period domain subpath and curated root exports.
- Update roadmap/checklist to show Phases 0–3 merged and Phase 4 progress accurately.
- Update every stale "Phase 3 draft/current PR" statement.
- Document posting enforcement, custom adapter atomicity, recurring occurrence rules, close checklist behavior, reopen controls, and all non-goals.
- Do not mark build/test/packed consumer gates complete without actual evidence.

## Final review

Review state transitions, cutoff instants, authorization matching, close checklist evidence, approval thresholds, optimistic versions, recurrence dates/keys, adapter atomicity, and compatibility with Phases 1–3. Run the full \`npm run check\` and packed-tarball consumer verification in a network-enabled development environment. Keep the PR in draft while those checks remain outstanding.

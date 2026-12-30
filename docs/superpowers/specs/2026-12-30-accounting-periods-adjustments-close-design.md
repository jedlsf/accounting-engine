# Phase 4 — Accounting Periods, Adjustments, and Close

## Intent

Implement the complete period-control vertical slice on top of the merged Accounting Foundations, Journal Accounting, General Ledger, Trial Balance, and Persistence work. A configured period must have an explicit, immutable lifecycle; posting cutoffs must be enforced at the persistence boundary; adjustments and late entries must retain authorization and source lineage; recurring journals must produce deterministic, idempotency-keyed occurrence dates; and closing must preserve checklist, approval, evidence, and reopen history.

## Scope and ownership

Accounting Foundations continues to own the immutable fiscal calendar and date-range reference. Phase 4 does not replace or mutate \`AccountingPeriodReference\`; it adds an accounting-period control aggregate keyed by the existing \`(bookId, periodId)\` identity.

Journal Accounting continues to own journal content, approval, posting, and reversals. Phase 4 adds period-aware authorization references to posting items and a posting policy that the persistence adapter must enforce inside its atomic commit boundary.

General Ledger remains a projection of committed journal history. Trial Balance remains a projection over the General Ledger. Period controls and close checklists are workflow metadata; they never rewrite posted journal or ledger facts.

## Goals

- Add versioned \`open\`, \`soft-closed\`, and \`closed\` period-control states with append-only lifecycle events.
- Define explicit, timezone-aware normal-posting and adjustment cutoffs. Cutoff instants are policy inputs; the engine does not silently change a period's status when wall-clock time passes.
- Enforce posting permissions inside the same persistence transaction that commits posted journals and reversal snapshots.
- Allow normal posting only while the period is open and before its configured normal cutoff.
- Allow soft-closed-period adjusting/reversal entries only when an approved, period-scoped authorization explicitly names the journal.
- Allow closing journals only while a period is soft-closed and its close checklist is approved.
- Block every posting into a closed period. Correction requires an explicit reopen event or a separately configured later adjustment period.
- Model accrual, deferral, correction, late-entry, recurring, closing, and reversal authorizations without inventing recognition, measurement, tax, or allocation rules.
- Preserve original/effective dates and source references for late entries; the journal's actual accounting date remains inside the target posting period.
- Add close checklists with required tasks, evidence references, reasoned waivers, submission, approval thresholds, and immutable event history.
- Require an explicit authorization reference and reason to reopen a soft-closed or closed period.
- Add recurring journal templates and deterministic bounded occurrence generation for daily/weekly/monthly/quarterly/annual schedules. Generation returns occurrence descriptors; the consumer still creates, approves, and posts each journal.
- Add provider-neutral period repositories and isolated in-memory implementations with optimistic version checks.
- Preserve backward compatibility for books/periods that have not yet registered a period-control record: they remain ungoverned/open, and no close guarantee is implied until a control is created.

## Approved lifecycle model

### Period control

\`AccountingPeriodControl\` snapshots reference the immutable foundation period and contain status, cutoff policy, version, audit metadata, and append-only events.

- \`open\`: standard, adjusting, opening, system, and reversal journals may be posted subject to the normal cutoff; closing journals are not yet permitted.
- \`soft-closed\`: ordinary posting is locked. Adjusting/reversal journals require a currently approved \`PeriodAdjustmentAuthorization\`; closing journals require an approved close checklist.
- \`closed\`: all new postings to the period are rejected. No authorization bypasses a hard close.
- Reopen is an explicit transition back to \`open\`, with reason and authorization source reference retained in the event history.
- A period must pass through \`soft-closed\` before it can become \`closed\`.

### Cutoff policy

Cutoff policy contains explicit RFC 3339 instants:
- \`normalPostingCutoffAt\`: after this instant ordinary journals are no longer accepted.
- \`adjustmentCutoffAt\`: after this instant no adjustment authorization may be newly approved for that period.
Missing cutoffs mean that the corresponding time-based cutoff is not configured. The period status is still authoritative.

### Adjustment authorization

An authorization is versioned and append-only. It names the target book/period, one or more journal IDs, adjustment purpose, reason, requesting actor, optional original/source period and accounting date, evidence references, and approval/rejection history. The authorization does not create journal lines or calculate amounts. Accrual and deferral amounts, schedules, account mappings, and measurement decisions remain explicit inputs supplied by the consuming accounting workflow.

### Close checklist

A checklist is keyed to one book and period. Each task has a stable ID, required flag, state, and source evidence references. A required task can only be completed with evidence or explicitly waived with a reason. Submission is rejected while required tasks remain pending. Approval records actor/time/reason and supports an explicit approval threshold. Closing a period requires an approved checklist for that same book and period.

### Recurring journals

A recurring schedule contains an immutable journal template, frequency/interval, date range, and month-end policy. Occurrence generation is pure, stable, bounded, and timezone-independent. Every occurrence includes its date and a stable key derived from the schedule ID and date. It does not infer an accounting period, generate a global journal ID, make accounting-policy judgments, or post automatically.

## Persistence and atomicity

The provider-neutral adapter gains an \`AccountingPeriodRepository\` for period controls, close checklists, adjustment authorizations, and recurring schedules. Records are stored as immutable versioned snapshots; appends require an expected version.

The journal repository's \`commitBatch\` implementation must validate each journal against the current period-control snapshot and referenced authorization/checklist inside the provider's transaction boundary before writing any journal or reversal snapshot. A closed-period check performed only before calling \`commitBatch\` is insufficient because a concurrent close could otherwise race the posting request. The in-memory adapter performs all validation synchronously before its first map mutation. Durable custom adapters must enforce an equivalent serializable transaction/locking contract.

For an unregistered period, the adapter preserves the pre-Phase-4 behavior and treats the period as ungoverned. Consumers should create period-control records before relying on cutoff or close enforcement.

## Non-goals

- Defining fiscal calendars or mutating foundation period dates.
- Automatic IFRS/PFRS recognition or measurement decisions for accruals/deferrals.
- Automatic depreciation, impairment, lease measurement, tax computation, inventory costing, allocations, or foreign-currency remeasurement.
- Creating actual journal IDs, numbering schemes, approvals in an identity provider, role-based access control, or approval UI.
- Automatically posting recurring journals or synthesizing closing/retained-earnings entries.
- Provider-specific databases, migrations, network services, or durable infrastructure.
- Rewriting, deleting, or changing posted journal and General Ledger history.
- Financial statement projections, which remain Phase 5.

## Public API outline

- Period controls: \`createAccountingPeriodControl\`, \`softCloseAccountingPeriod\`, \`closeAccountingPeriod\`, \`reopenAccountingPeriod\`.
- Close workflow: \`createPeriodCloseChecklist\`, \`completePeriodCloseChecklistItem\`, \`waivePeriodCloseChecklistItem\`, \`submitPeriodCloseChecklist\`, \`approvePeriodCloseChecklist\`.
- Adjustments: \`createPeriodAdjustmentAuthorization\`, \`approvePeriodAdjustmentAuthorization\`, \`rejectPeriodAdjustmentAuthorization\`, \`assertJournalPostingAllowed\`.
- Recurrence: \`createRecurringJournalSchedule\`, \`listRecurringJournalOccurrences\`, and explicit pause/resume/complete transitions.
- Persistence: \`AccountingPeriodRepository\`, \`AccountingPersistenceAdapter.periods\`, and corresponding store conveniences.
- Posting: journal posting items may identify an approved period-adjustment authorization and/or an approved close checklist; the adapter validates references at commit time.

## Validation, limits, and error behavior

- All IDs use the shared 1–128 character accounting identifier rules.
- All instants require RFC 3339 seconds and an explicit timezone.
- Event times must be monotonic within each aggregate.
- Versions are positive safe integers and each transition increments exactly once.
- Period, book, authorization, checklist, and journal identities must match at every boundary.
- Duplicate checklist IDs, duplicate approvals, duplicate journal IDs, invalid state transitions, missing evidence, unapproved authorizations, stale versions, and cutoff violations are rejected with typed errors.
- Recurrence generation is bounded to 500 occurrences per request; close checklists, approvals, evidence lists, and authorized journal lists have documented limits.
- Monetary values remain MajikMoney instances. Phase 4 performs no floating-point amount arithmetic.

## Test strategy

Use behavior-first Vitest tests for lifecycle transitions, monotonic events, close readiness, evidence/waiver handling, approval thresholds, explicit reopen authorization, cutoff boundaries, authorized soft-close adjustments, hard-close rejection, one-to-one authorization linkage, atomic no-partial-commit behavior, recurrence month ends/leap years/timezone independence, deterministic occurrence keys, and resource limits. Preserve and run all Phase 1–3 tests. Package typecheck, full Vitest, build, and packed-consumer checks remain release gates.

## Compatibility notes

- Existing foundation period references remain unchanged.
- Existing journal behavior remains unchanged when no period control is registered.
- The period-aware journal fields are optional; their values participate in the canonical posting fingerprint.
- The composite persistence adapter gains a period repository. Custom adapter implementers must add that repository and enforce period state within journal commit transactions.
- No existing package export is removed.

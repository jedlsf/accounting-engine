# Accounting Periods and Close

> Status: Period controls, adjustment approvals, close checklists, and recurring schedule foundations are implemented. Final-main and provider verification are tracked in the [Verification and Support Matrix](../../../../docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md).

## Ownership

This domain owns period-control status, cutoffs, close tasks, approvals, period adjustment permissions, and recurring journal schedules. It does not own fiscal period dates or journal facts.

- Accounting Foundations owns the immutable `AccountingPeriodReference`.
- Journal Accounting owns journal content, workflow, posting, and reversal.
- General Ledger remains derived from committed journal history.
- Trial Balance remains a derived reporting projection.

## Period-control lifecycle

A period control is registered for a book/period pair and begins in `open`. It may transition to `soft-closed`, then `closed`, or be explicitly reopened with a reason and source authorization reference. Status changes append immutable events and increment the aggregate version.

A period can define a normal posting cutoff and a later adjustment cutoff. These are explicit RFC 3339 instants. The engine does not silently change period state as wall-clock time advances.

A period with no registered control preserves legacy posting behavior. Consumers must register the control before relying on cutoff or close enforcement.

## Adjustments and late entries

An adjustment authorization names the exact journal IDs and target book/period. Approval is immutable and must occur before the adjustment cutoff. Soft-closed periods accept only approved adjusting/reversal journals named by an authorization. Late entries preserve the original/source accounting date and source period separately from the target journal date; the actual journal date must remain in the target period.

The engine does not calculate accrual/deferral amounts or infer recognition and measurement policies. Applications supply validated journal lines and supporting evidence.

## Close checklist

A checklist contains bounded required tasks, evidence references, explicit reasoned waivers, submission, and a configurable distinct-approver threshold. A hard close requires an approved checklist for the exact book and period. Closing journals may be posted only during soft close and with an approved checklist reference.

## Recurring journals

A recurring schedule references an application-owned journal template. Pure occurrence generation supports daily, weekly, monthly, quarterly, and annual frequencies with an explicit month-end policy. Generated occurrences have deterministic keys. Generation does not create journal IDs, post journals, or infer period/accounting policy.

## Persistence contract

The provider-neutral `AccountingPeriodRepository` stores immutable versioned controls, checklists, authorizations, and schedules. Snapshot append operations require the expected version. The in-memory adapter validates current period state and authorization references inside the same synchronous commit boundary that writes posted journals and reversal snapshots. Durable adapters must provide equivalent transactional isolation.

## Public API

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported. Main contracts include `AccountingPeriodControl`, `PeriodAdjustmentAuthorization`, `PeriodCloseChecklist`, `RecurringJournalSchedule`, lifecycle/approval functions, recurrence generation, and `assertJournalPostingAllowed`.

## Limits and non-goals

- Up to 100 journal IDs per adjustment authorization.
- Up to 100 close checklist tasks and 10 required approvals.
- Up to 20 evidence references per adjustment authorization.
- Up to 500 recurring occurrences per generation request.
- No database-specific implementation, automatic journal creation/posting, account allocation, tax, impairment, depreciation, FX remeasurement, or financial-statement reporting.

## Agent routing

Use this domain for period opening/closing controls, posting cutoffs, evidence and approval workflows, adjustment permissions, late-entry provenance, and recurring schedules. Use Accounting Foundations for period dates and Journal Accounting for journal construction and posting.

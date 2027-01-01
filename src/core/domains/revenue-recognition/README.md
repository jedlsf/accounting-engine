# Revenue Recognition

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side recognition schedules for externally sourced contract/obligation facts, deferred-revenue references, explicit policy versions, and posted recognition events.

## Public API

- `createRevenueRecognitionSchedule` creates a bounded immutable plan from caller-supplied period amounts whose exact sum equals the supplied transaction price.
- `recordRevenueRecognition` records recognized amounts only with a posted journal link matching the selected accounting context and source event.

## Boundaries

Contracts, performance obligations, billing, customer/subscription lifecycle, transaction-price allocation, and recognition policy interpretation remain external or in a separately reviewed framework/policy layer. Optional MajikProduct, MajikService, and MajikSubscription composition uses source references; no peer engine dependency is added.

## Integrity and non-goals

Policy ID/version, framework metadata, period dates, source references, and journal provenance remain explicit. Recognized amounts cannot exceed the planned amount for a schedule line. The engine does not determine whether or when revenue is earned and does not claim PFRS/IFRS compliance.

## Related domains

Financial Accounting, Framework Support, General Ledger, Journal Accounting, Accounts Receivable, and external contract/billing systems.

# Lease Accounting

> **Status:** Wave K subsequent-lifecycle implementation drafted in `feat/wave-k-advanced-accounting-lifecycle`. Final typecheck, tests, build, packed-consumer verification and qualified PFRS 16 / IFRS 16 review remain pending. The APIs do not certify standards compliance.

## Purpose and public entrypoints

Lease Accounting owns accounting-side lease payment evidence, commencement measurement, right-of-use asset cost composition, subsequent liability and depreciation schedules, event-based remeasurement, impairment, termination and disclosure snapshots. It uses QuantiFi for time-value calculations and MajikMoney for exact monetary amounts.

The domain is exported through the consolidated `@thezelijah/accounting-engine/domains` entrypoint and package root facade. Source lives in `src/core/domains/lease-accounting/`.

## Commencement measurement

`calculateLeaseInitialMeasurement` calculates the present value of caller-selected future payments using the approved lease measurement policy, explicit discount-rate evidence, a day-count convention and QuantiFi's `CashFlowSeries` / `TimeValueOfMoney.xnpv` APIs. It composes ROU asset cost from the measured liability, prepayments, initial direct costs, restoration-cost present value and lease incentives.

`createLeaseInitialRecognitionProposal` prepares a balanced, unposted commencement journal using caller-selected accounts and the stored measurement. It does not post the entry.

## Subsequent lifecycle APIs

- `generateLeaseEffectiveInterestSchedule(input)` rolls the liability from an explicitly supplied opening carrying amount (or commencement measurement), using caller-provided per-period effective-rate fractions, exact source payment IDs, cash totals, rounding and provenance. Every period returns the opening liability, interest accretion, cash payment, principal reduction and closing liability; any journal is a balanced proposal.
- `generateLeaseDepreciationSchedule(input)` produces straight-line or units-of-production ROU depreciation using caller-selected residual value/useful-life/expected units and an exact final-period remainder.
- `remeasureLeaseLiability(input)` handles a caller-selected modification, reassessment or index/rate reset using explicit future payments, effective discount-rate evidence, current carrying liability, a signed ROU adjustment and the caller's `remeasure-existing-lease`, `separate-lease` or `no-remeasurement` decision.
- `recordLeaseImpairment(input)` compares caller-supplied carrying and recoverable amounts; it does not estimate recoverable amount.
- `terminateLease(input)` derecognizes caller-supplied liability and ROU amounts against caller-supplied consideration and proposes a balanced gain/loss entry.
- `createLeaseDisclosureSnapshot(input)` creates a source-backed maturity and carrying-value data snapshot with a caller-maintained disclosure assessment; it is not a completed statutory note.
- `recordLeaseJournalLineage(proposal, links)` checks exact proposed effects, source event and scope, and requires the lines to belong to one posted journal/batch.

## Invariants and ownership

The caller retains decisions about lease identification, components, lease term/options, payment eligibility, implicit or incremental borrowing rate, rate source, discount convention, residual values, depreciation method/useful life, modifications, separate-lease classification, reassessment scope, recoverable amount, impairment assumptions, termination consideration and disclosure requirements.

The SDK validates supplied evidence, computes exact schedule amounts, generates balanced unposted proposals and validates posted journal lineage. The consumer remains responsible for authorization, journal posting, durable storage, period controls and linking each event to the latest subledger/GL carrying amounts.

The `separate-lease` result preserves the caller's decision and measurement result; the caller must create and approve the separate lease record and its initial-recognition workflow where required. The module does not silently rewrite the existing lease.

## Standards boundary

This is not a complete PFRS 16 / IFRS 16 implementation or statutory disclosure generator. It does not independently determine lease term, options, payment eligibility, rate suitability, impairment recoverable amount, or accounting for sale-and-leaseback and other specialist transactions. Obtain qualified accounting review of policy, assumptions, event classification, calculations and presentation before production treatment or standards-compliance claims.

## Related architecture

- [Foreign Currency Accounting](../foreign-currency-accounting/README.md)
- [Intercompany Accounting](../intercompany-accounting/README.md)
- [Consolidation Accounting](../consolidation-accounting/README.md)
- [Implementation roadmap](../../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Wave K plan](../../../../docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md)
- [Progress checklist](../../../../CHECKLIST.md)

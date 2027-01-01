# Lease Accounting

> **Status:** First bounded lease-measurement and subsequent-recognition domain proposed in PR #32. Typecheck, tests, build, packed-consumer verification, and qualified PFRS 16 / IFRS 16 review remain separate gates.

## Purpose and public entrypoints

Lease Accounting owns accounting-side lease payment evidence, commencement measurement, right-of-use asset cost composition, payment-allocation schedule snapshots, and validation of posted subsequent-recognition journal links.

- Package subpath: `@thezelijah/accounting-engine/lease-accounting`
- Root facade: curated exports from `@thezelijah/accounting-engine`

## Commencement measurement

`calculateLeaseInitialMeasurement`:

1. Requires a specific legal entity, ledger book, accounting basis, and functional currency.
2. Requires an approved, effective-dated measurement policy for subject `lease-accounting`.
3. Accepts only caller-selected future payments strictly after commencement that the consuming accounting process has determined belong in the lease-liability measurement. Payments due at commencement are represented separately as prepaid lease payments. Each payment retains a category, date, amount, and source provenance.
4. Requires a caller-selected discount-rate method (`implicit-rate` or `incremental-borrowing-rate`), decimal annual effective rate, explicit day-count convention, effective window, and provenance.
5. Uses QuantiFi's public `CashFlowSeries` and `TimeValueOfMoney.xnpv` APIs to calculate the present value of irregularly dated lease payments at commencement.
6. Composes right-of-use asset cost from the measured lease liability, prepaid lease payments, initial direct costs, restoration-cost present value, and lease incentives received.

The calculation uses MajikMoney and QuantiFi's decimal engine; it does not use native JavaScript floating-point arithmetic. Payment selection, discount-rate selection, rate-source suitability, and the amounts of direct/restoration costs are caller responsibilities.

## Schedule and journal-link controls

`createLeaseAccountingRecord` stores the initial measurement inputs and result with a complete caller-valued subsequent schedule. It enforces:
- Each selected payment is assigned exactly once to a schedule line on the same accounting date.
- Cash payment equals the sum of its selected payments and equals principal reduction plus signed interest expense.
- Cumulative principal reductions amortize exactly the initial lease liability without exceeding it.
- Cumulative right-of-use depreciation does not exceed initial asset cost.
- Account assignments, dates, currencies, policy scope, provenance, and identifiers are valid and bounded.

`recordLeaseScheduleRecognition` accepts a schedule line only when posted journal links match every non-zero effect in the configured accounts, entity/book/basis, functional currency, and source event. It is replay-resistant by event ID and returns a detached immutable versioned snapshot.

The schedule's interest and depreciation allocations remain caller-supplied; this module does not generate a periodic effective-interest or depreciation schedule. Initial-recognition journal preparation/posting is also performed by the consuming accounting workflow.

## Ownership and non-goals

QuantiFi owns shared time-value calculations; MajikMoney owns monetary representation; Accounting Engine owns accounting context, policy references, lease evidence, the initial measurement result, and posted-link validation.

This module is not a complete PFRS 16 / IFRS 16 implementation. It does not:
- Determine whether a contract contains a lease or identify lease/non-lease components.
- Decide whether an optional payment, variable payment, purchase option, residual guarantee, or termination penalty is included. The caller supplies the selected payment set and classifications.
- Select the implicit rate or incremental borrowing rate, determine the appropriate term/discount rate, or produce rate evidence.
- Generate periodic amortization, effective-interest unwind, or right-of-use depreciation schedules.
- Implement initial-recognition posting, modifications, reassessments, index/rate resets, impairment, termination, sale-and-leaseback, or disclosure requirements.
- Interpret standards, provide professional assurance, or claim standards compliance.

Before enabling a production accounting treatment, obtain qualified review of the selected scope and test the complete recognition, subsequent measurement, modification/reassessment, termination, and disclosure workflows for the applicable reporting framework.

## Related architecture

- [Implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Accounting domain map](../../../docs/architecture/ACCOUNTING_DOMAIN_MAP.md)
- [Framework support](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Progress checklist](../../../CHECKLIST.md)

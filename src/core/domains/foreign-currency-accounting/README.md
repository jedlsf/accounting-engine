# Foreign Currency Accounting

> **Status:** Wave K lifecycle implementation drafted in `feat/wave-k-advanced-accounting-lifecycle`. The APIs are implemented in the source branch, but final typecheck, tests, build, packed-consumer verification and qualified PAS 21 / IAS 21 review remain pending. No standards-compliance claim is made.

## Purpose and public entrypoints

Foreign Currency Accounting owns source-backed exchange-rate evidence, monetary-position measurement, open-item roll-forward, settlement and foreign-operation translation proposals. It uses exact `MajikMoney` minor units, explicit quote direction/convention, caller-selected rounding and effective-dated accounting policy.

The domain is exported through the consolidated `@thezelijah/accounting-engine/domains` entrypoint and the package root facade. Its implementation and public barrel are under `src/core/domains/foreign-currency-accounting/`.

## Core contracts

- `ForeignCurrencyExchangeRateQuote` — immutable rational quote, source/target direction, quote kind, observation/effective dates, policy and source evidence.
- `ForeignCurrencyPosition` — recognized foreign amount, functional carrying amount, asset/liability classification, entity/book/basis and source reference.
- `ForeignCurrencyJournalProposal` — balanced, exact, unposted effects using caller-selected account mappings.
- `ForeignCurrencyOpenItemSnapshot` — outstanding foreign and functional amounts, last measurement date, append-only settlements and remeasurements.
- `ForeignCurrencyOperationTranslation` — component translations using supplied closing/average/historical quotes, explicit source and presentation books, CTA worksheet residual and separate policy evidence.
- `ForeignCurrencyPostedJournalLineage` — exact posted journal links matched to a proposal.

## Lifecycle APIs

- `createForeignCurrencyInitialRecognition(input)` creates a position and balanced initial-recognition proposal from the supplied transaction-date spot quote, recognition policy, accounts and provenance.
- `createForeignCurrencyOpenItemSnapshot(recognition)` starts the open-item roll-forward.
- `recordForeignCurrencyRemeasurement(snapshot, input)` applies a caller-selected closing quote dated exactly at the remeasurement cut-off to the remaining balance and updates the carrying amount used by subsequent settlements.
- `recordForeignCurrencySettlement(snapshot, input)` records partial or full settlement, allocates the current carrying amount with explicit rounding, classifies the realized difference as P&L or OCI according to the caller's decision, and returns a balanced proposal. A partial settlement does not advance the remaining balance's measurement date; a later remeasurement is required to do so.
- `calculateForeignCurrencyRemeasurementProposal(input)` creates a standalone remeasurement result and journal proposal.
- `translateForeignOperation(input)` translates caller-attested trial-balance components using explicit rate evidence and produces a presentation-book proposal.
- `recordForeignCurrencyJournalLineage(proposal, links)` verifies exact posted line, date, account, amount, currency, source event, book/basis and single-journal/batch identity.

## Invariants and ownership

The caller selects functional and presentation currencies, recognition and measurement policy, quote source and rate, component translation basis, rounding, account mappings, exchange-difference destination, reporting date and source completeness. The SDK validates the supplied evidence and exact scope; it does not retrieve rates or choose accounting policy.

Generated journals are proposals only. The consuming application remains responsible for authorization, posting, period controls, durable persistence and source reconciliation. Posted-lineage validation requires the proposed effects to belong to one posted journal and posting batch.

## CTA and standards boundary

The translation reserve amount is the balancing residual of the complete caller-supplied translation worksheet. It is not independently proof that the worksheet contains every opening balance, income/expense item, equity movement, dividend, consolidation adjustment or qualifying net-investment item. It must not be presented as a complete IAS 21 CTA calculation until source completeness, rate-basis application, ownership and accounting treatment have been reviewed by a qualified accountant.

This module does not determine functional currency, authenticate rate providers, select rates, decide monetary/non-monetary classifications, assess net-investment treatment, determine OCI recycling, generate statutory disclosures or certify PAS 21 / IAS 21 compliance. Obtain qualified accounting review for applicable PFRS/IFRS treatment before production use.

## Related architecture

- [Lease Accounting](../lease-accounting/README.md)
- [Intercompany Accounting](../intercompany-accounting/README.md)
- [Consolidation Accounting](../consolidation-accounting/README.md)
- [Implementation roadmap](../../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Wave K plan](../../../../docs/superpowers/plans/2027-01-01-wave-k-advanced-accounting-lifecycle.md)
- [Progress checklist](../../../../CHECKLIST.md)

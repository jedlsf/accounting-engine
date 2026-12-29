# Foreign Currency Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 10.

## Purpose and ownership

Foreign-currency transaction references, remeasurement/translation records, exchange-difference workflows, and reporting-currency projections.

## Intended workflows

Import/export businesses, multinational groups, foreign operations, and non-functional-currency transactions.

## Explicit non-goals

Exchange-rate selection, market data retrieval, or implicit conversion.

## Related modules and integrations

MajikMoney, QuantiFi, Accounting Foundations, General Ledger, Framework Support.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
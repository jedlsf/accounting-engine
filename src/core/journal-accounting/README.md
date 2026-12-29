# Journal Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 2.

## Purpose and ownership

Journal definitions, journal lines, review/approval metadata, and posting command contracts.

## Intended workflows

Accountant journals and validated accounting instructions from source systems.

## Explicit non-goals

Invoices, orders, payments, tax calculation, payroll runs, or operational source transactions.

## Related modules and integrations

Accounting Foundations, Chart of Accounts, General Ledger, Period Close.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
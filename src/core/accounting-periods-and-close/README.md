# Accounting Periods and Close

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 4.

## Purpose and ownership

Period lifecycle controls, cutoff rules, adjustment windows, close evidence, and carry-forward workflows.

## Intended workflows

Monthly, quarterly, annual, and statutory period close.

## Explicit non-goals

Fiscal-calendar definition, immutable ledger entries, or silent reopening of closed periods.

## Related modules and integrations

Accounting Foundations, Journal Accounting, General Ledger, Trial Balance.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
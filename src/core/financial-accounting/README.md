# Financial Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 5.

## Purpose and ownership

Accruals, deferrals, estimates, provisions, and accounting schedules under explicitly selected policies.

## Intended workflows

General-purpose accounting close and financial-accounting schedules.

## Explicit non-goals

Implicit framework selection, tax treatment, actuarial assumptions, and legal recognition policy.

## Related modules and integrations

QuantiFi, Accounting Foundations, Journal Accounting, Financial Reporting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
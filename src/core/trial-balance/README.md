# Trial Balance

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 3.

## Purpose and ownership

Account-level debit/credit aggregation and unadjusted, adjusted, and post-closing trial-balance projections.

## Intended workflows

Close review, audit preparation, ledger validation, and statement preparation.

## Explicit non-goals

Posting entries, changing journals, or selecting recognition policies.

## Related modules and integrations

General Ledger, Period Close, Financial Reporting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
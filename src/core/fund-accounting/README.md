# Fund Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 13.

## Purpose and ownership

Fund restrictions, separately accountable balances, source/use tracking, release-condition records, and fund statement projections.

## Intended workflows

Charities, foundations, educational bodies, grants, and public organizations.

## Explicit non-goals

Donor/beneficiary master data, cash custody, grant administration, or legal eligibility.

## Related modules and integrations

Accounting Foundations, General Ledger, Financial Reporting, Nonprofit Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
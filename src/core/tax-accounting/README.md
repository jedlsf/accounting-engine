# Tax Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 10.

## Purpose and ownership

Caller-supplied current/deferred tax results, tax reconciliations, tax-related journals, and financial-statement presentation.

## Intended workflows

Corporate financial statements, tax provision support, and audit reconciliation.

## Explicit non-goals

Tax law, tax computation, filing obligations, returns, or replacement of Tax Engine.

## Related modules and integrations

Tax Engine ports, Journal Accounting, Financial Reporting, Framework Support.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
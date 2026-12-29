# Accounts Receivable

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 7.

## Purpose and ownership

Accounting receivable balances, control-account reconciliation, aging projections, receipt allocation, and write-off accounting.

## Intended workflows

Commerce, wholesale, B2B services, SaaS, property, and professional services.

## Explicit non-goals

Customer master data, invoices lifecycle, credit underwriting, collections, or settlement execution.

## Related modules and integrations

General Ledger, Journal Accounting, Cash and Bank Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
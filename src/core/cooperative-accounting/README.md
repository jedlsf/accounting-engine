# Cooperative Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 12.

## Purpose and ownership

Member capital/equity dimensions, patronage/surplus distribution accounting references, cooperative funds, and cooperative statement mappings.

## Intended workflows

Philippine and international cooperatives under an explicit cooperative framework.

## Explicit non-goals

Cooperative legal eligibility, membership status, or CDA regulatory compliance decisions.

## Related modules and integrations

General Ledger, Fund Accounting, Framework Support, Regulatory Overlays.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
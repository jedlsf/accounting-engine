# Revenue Recognition

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 8.

## Purpose and ownership

Contract/obligation references, deferred revenue balances, recognition schedules, and revenue journals under explicit policy/framework.

## Intended workflows

SaaS, subscriptions, licensing, services, construction, and long-term contracts.

## Explicit non-goals

Customer contracts, order/subscription lifecycle, invoicing, billing, or implicit framework selection.

## Related modules and integrations

Accounting Foundations, Journal Accounting, Financial Accounting, MajikProduct/MajikService/MajikSubscription composition.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# Management Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 9.

## Purpose and ownership

Responsibility dimensions, cost/profit-center views, internal performance classifications, and reports from accounting facts.

## Intended workflows

Management reporting for SMEs, SaaS, services, retail, manufacturing, and groups.

## Explicit non-goals

Approved budgets, forecasts, enterprise cost pools, or operational KPIs.

## Related modules and integrations

Accounting Foundations, General Ledger, Cost Accounting, Budget Management Engine.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
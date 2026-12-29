# Project Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 9.

## Purpose and ownership

Project accounting dimensions, project ledger balances, project cost/revenue posting references, WIP/capitalization accounting, and profitability views.

## Intended workflows

Construction, consulting, engineering, grants, and long-running product development.

## Explicit non-goals

Work execution, project plans, resource schedules, budgets, or enterprise cost pools.

## Related modules and integrations

General Ledger, Management Accounting, Cost Accounting, Budget Management and Costing Engine ports.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
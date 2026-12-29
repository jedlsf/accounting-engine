# Cost Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 9.

## Purpose and ownership

Accounting-side cost classifications, WIP/finished-goods ledger treatment, standard/actual variance records, and COGS.

## Intended workflows

Manufacturing, distribution, project delivery, and inventory businesses.

## Explicit non-goals

Enterprise cost objects, allocation drivers, activity models, and complete costing methodologies (Costing Engine).

## Related modules and integrations

General Ledger, Inventory Accounting, Management Accounting, Costing Engine ports.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
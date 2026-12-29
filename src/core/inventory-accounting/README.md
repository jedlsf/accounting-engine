# Inventory Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 8.

## Purpose and ownership

Accounting-side inventory valuation references, cost layers/snapshots, count adjustments, inventory issue postings, shrinkage, and COGS accounting.

## Intended workflows

Retail, distribution, manufacturing, food, and trading entities.

## Explicit non-goals

Item master data, quantities, warehouse operations, purchasing, or enterprise cost models.

## Related modules and integrations

General Ledger, Cost Accounting, Accounts Payable, Costing Engine ports.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
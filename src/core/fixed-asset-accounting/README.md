# Fixed Asset Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 8.

## Purpose and ownership

Accounting asset references, capitalization, depreciation schedules, disposal/impairment postings, and roll-forward records.

## Intended workflows

Asset-intensive businesses, property, manufacturing, utilities, public-sector entities, and equipment-heavy operations.

## Explicit non-goals

Physical asset custody, maintenance, asset discovery, or depreciation formulas already supplied by QuantiFi.

## Related modules and integrations

Accounting Foundations, General Ledger, Financial Accounting, QuantiFi Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
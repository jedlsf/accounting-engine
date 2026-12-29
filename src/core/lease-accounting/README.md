# Lease Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 10.

## Purpose and ownership

Lease schedules, right-of-use asset/liability references, modification records, interest/depreciation schedules, and disclosure metadata.

## Intended workflows

Property, transport, retail, office, and equipment-heavy organizations.

## Explicit non-goals

Source contract records, legal interpretation, or framework selection.

## Related modules and integrations

QuantiFi, Accounting Foundations, Financial Accounting, Journal Accounting, Framework Support.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# Specialized Industry Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 13.

## Purpose and ownership

Bounded accounting extensions for financial instruments, insurance, biological assets, extractives, utilities, and other specialized sectors.

## Intended workflows

Regulated or sector-specific organizations with a verified accounting treatment requirement.

## Explicit non-goals

A generic dumping ground; each extension needs an owner, source authority, framework version, and review evidence.

## Related modules and integrations

Framework Support, Financial Accounting, Financial Reporting, General Ledger, peer engines.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
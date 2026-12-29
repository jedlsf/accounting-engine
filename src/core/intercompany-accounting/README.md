# Intercompany Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 11.

## Purpose and ownership

Due-to/due-from classifications, intercompany transaction references, confirmations, settlement matching, and elimination-preparation records.

## Intended workflows

Groups with subsidiaries, related parties, shared service centers, or cross-entity transactions.

## Explicit non-goals

Legal group structure as source of truth or settlement execution.

## Related modules and integrations

Accounting Foundations, General Ledger, Consolidation Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
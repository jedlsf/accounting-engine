# Consolidation Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 11.

## Purpose and ownership

Consolidation-scope snapshots, translation/adjustment entries, elimination journals, NCI metadata, and consolidated statement projections.

## Intended workflows

Holding companies, corporate groups, multinational and multi-entity organizations.

## Explicit non-goals

Legal entity hierarchy as source of truth or mutation of subsidiary ledgers.

## Related modules and integrations

Intercompany Accounting, General Ledger, Financial Reporting, Foreign Currency Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# General Ledger

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 3.

## Purpose and ownership

Append-only posted accounting facts, account activity, and reproducible ledger balance projections.

## Intended workflows

Account activity, ledger inquiries, and posted accounting history.

## Explicit non-goals

Source transaction records, journal approvals, bank-provider data, or financial-statement presentation.

## Related modules and integrations

Journal Accounting, Chart of Accounts, Accounting Foundations, Trial Balance.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
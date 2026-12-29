# Cash and Bank Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 7.

## Purpose and ownership

Cash books, bank control-account references, statement import contracts, matching/reconciliation results, and unreconciled-item workflows.

## Intended workflows

Organizations maintaining bank, cash, and settlement records.

## Explicit non-goals

Bank credentials, transfer execution, payment processing, or custody of funds.

## Related modules and integrations

General Ledger, Accounts Receivable, Accounts Payable, banks/payment systems via adapters.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# Expense Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 8.

## Purpose and ownership

Expense classifications, prepaid balances, accrual/deferral schedules, amortization records, and adjustment journals.

## Intended workflows

All organizations with periodic operating costs and prepayments.

## Explicit non-goals

Procurement, employee expense claims, payroll calculation, tax rules, or payment execution.

## Related modules and integrations

Accounts Payable, Journal Accounting, Financial Accounting, General Ledger.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
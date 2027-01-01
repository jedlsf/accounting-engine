# Nonprofit Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 13.

## Purpose and ownership

Donation/grant accounting classifications, restricted/unrestricted fund presentation, program/function dimensions, and nonprofit statement metadata.

## Intended workflows

Foundations, NGOs, charities, associations, and social enterprises.

## Explicit non-goals

Fundraising CRM, donor management, grant application workflow, or charity registration.

## Related modules and integrations

Fund Accounting, General Ledger, Financial Reporting, Framework Support.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# Government Accounting

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phase 12.

## Purpose and ownership

Supported public-sector fund, appropriation/allotment/obligation/disbursement accounting records and government account/report mappings.

## Intended workflows

National agencies, local government units, and public institutions under an explicit public-sector basis.

## Explicit non-goals

COA issuance, treasury systems, budget authority, procurement, or government compliance approval.

## Related modules and integrations

IPSAS/PAG, COA overlays, Budget Management Engine, General Ledger.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
# Regulatory Overlays

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phases 6 and 12.

## Purpose and ownership

Versioned reporting/recordkeeping metadata, mapping sets, output requirements, official source references, and effective dates.

## Intended workflows

SEC, BSP, Insurance Commission, COA, CDA, and BIR reporting or recordkeeping where applicable.

## Explicit non-goals

Treating overlays as accounting frameworks; BIR recordkeeping does not imply tax computation, filing, or accreditation.

## Related modules and integrations

Framework Support, Financial Reporting, Government Accounting, Cooperative Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
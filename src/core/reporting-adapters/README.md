# Reporting Adapters

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phases 12 and 14.

## Purpose and ownership

Optional boundary contracts translating accounting projections into external reporting, filing, bookkeeping, and export formats.

## Intended workflows

Applications integrating with regulator portals, ERP exports, or recordkeeping platforms.

## Explicit non-goals

Credentials or filing submission in the domain core; generated files are not proof of regulator acceptance.

## Related modules and integrations

Regulatory Overlays, Financial Reporting, persistence and transport adapters.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
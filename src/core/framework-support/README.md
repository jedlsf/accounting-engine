# Framework Support

> Status: Planned — this module currently has no runtime types, interfaces, functions, errors, or public exports.
> Roadmap: Phases 5, 6, 12, and 13.

## Purpose and ownership

Effective-dated profiles for accounting bases, editions, local adoption, transition metadata, policy provenance, and reporting mappings.

## Intended workflows

PFRS, PFRS for SMEs, PFRS for SEs, cooperative frameworks, IPSAS/PAG, IFRS/IAS, US GAAP, and other standards.

## Explicit non-goals

Copyrighted standards text, locale-based eligibility, or unsupported compliance claims.

## Related modules and integrations

Accounting Foundations, Financial Reporting, Specialized Industry Accounting.

## Agent routing guidance

Use this module only when the workflow matches its accounting ownership. Reuse Accounting Foundations for context and Chart of Accounts for account definitions. QuantiFi remains the calculation layer and MajikMoney the currency layer. Route operational facts to their source-of-truth owner.

## Implementation gate

Before exposing APIs, read the architecture, domain map, ADRs, matching roadmap phase, and adjacent READMEs. Define context, policy inputs, bounds, failure behavior, provenance, immutability, tests, JSDoc, and non-goals. Add types, interfaces, errors, validation, factories, and curated exports only when this milestone is implemented.
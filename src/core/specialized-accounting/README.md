# Specialized Accounting Foundations

> **Status:** Internal experimental prototypes. This directory and its barrel are not a supported public API and are not exported from the package root or export map.

## Purpose

This directory retains small shared foundations for specialist accounting domains that have not yet earned their own public module. It must not become a catch-all home for sector-specific accounting rules.

## Prototype capabilities still owned here

- Metadata-only specialized framework and regulatory-overlay catalogues with exact-ID lookup.
- Report-artifact evidence manifest creation; consumer-submitted status is not regulator acceptance.
- Tax-assessment journal recorder for an externally determined tax result with balanced posted-journal evidence.
- Caller-valued sector measurement aggregation by entity, sector, fact category and currency.

These are metadata and evidence helpers only. The tax recorder does not calculate tax, and the sector helper does not implement any sector accounting treatment.

## Extracted public domains

- Foreign Currency Accounting moved to ../foreign-currency-accounting in PR #31.
- Lease Accounting moved to ../lease-accounting in PR #32.
- Intercompany Accounting moved to ../intercompany-accounting in PR #33.
- Consolidation Accounting moved to ../consolidation-accounting in PR #34.
- Fund Accounting moved to ../fund-accounting in PR #35.
- Government Accounting is being extracted to ../government-accounting in proposed PR #36.

The shared specialized file no longer owns the contracts or factories for those domains.

## Outstanding integration work

- Keep the tax recorder separate from Tax Engine: it consumes an externally determined assessment and validates accounting journal evidence only.
- Extract the remaining tax recorder into a domain-owned accounting-side contract only after its authority, effective-date, policy, source and journal boundaries are explicitly scoped.
- Replace caller-valued sector measurements only when a specific industry treatment has authoritative sources, exact-version policy inputs, representative adversarial fixtures and qualified review.
- Revalidate framework and regulatory metadata against current primary sources; metadata does not imply implementation or compliance.
- Keep root/package exports limited to implemented, documented and verified domain modules.

## Ownership and non-goals

QuantiFi owns matching mathematical and financial calculations; MajikMoney owns monetary representation. Accounting Engine owns accounting records, policy references, provenance and posted-journal evidence. Tax calculation, legal interpretation, government budget authority, regulator portal submission, market/rate sources, valuation/risk models and operational source systems remain external.

Framework and overlay metadata must retain exact authority, edition, publication/issue date, effective date, jurisdiction/entity scope, supersession, source URL, source-review date and limitations. A metadata record does not imply implementation or compliance.

## Related documentation

- [Wave D implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Framework support and source contract](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Philippine accounting source landscape](../../../docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md)
- [Wave D development checklist](../../../CHECKLIST.md)

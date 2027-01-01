# Specialized Accounting Foundations

> **Status:** Internal shared evidence foundations only. This directory and its barrel are not a supported public API and are not exported from the package root or export map.

## Purpose

This directory retains shared, cross-domain metadata and report-artifact evidence helpers that do not belong to one accounting workflow. It must not become a catch-all home for unfinished specialist accounting contracts or sector-specific rules.

## Capabilities still owned here

- Metadata-only specialized framework and regulatory-overlay catalogues with exact-ID lookup.
- Report-artifact evidence manifest creation; consumer-submitted status is not regulator acceptance.
- Shared source-register metadata for the specialized framework/overlay catalogue.

The module does not own tax assessment recording or industry measurement contracts. Those runtime prototypes have been moved into separately owned public domains.

## Extracted public domains

- Foreign Currency Accounting — `../foreign-currency-accounting` (PR #31).
- Lease Accounting — `../lease-accounting` (PR #32).
- Intercompany Accounting — `../intercompany-accounting` (PR #33).
- Consolidation Accounting — `../consolidation-accounting` (PR #34).
- Fund Accounting — `../fund-accounting` (PR #35).
- Government Accounting — `../government-accounting` (merged PR #36).
- Tax Accounting — `../tax-accounting` (PR #37); externally determined assessment facts and balanced posted-journal evidence only.
- Specialized Industry Accounting — `../specialized-industry-accounting` (PR #37); caller-valued source-linked measurements and exact grouping only.

## Outstanding work

- Revalidate framework/regulatory metadata against current primary authority instruments, amendments, entity scope and effective dates; metadata does not imply implementation or compliance.
- Keep tax law, calculation, assessment decisions, returns and filing with Tax Engine or an authorized source owner.
- Add sector-specific behavior only when one sector has a bounded public contract, authoritative source versions, representative adversarial fixtures and qualified professional review.
- Keep root/package exports limited to implemented and documented domain APIs; keep shared metadata/report-manifest helpers internal.

## Ownership and non-goals

QuantiFi owns matching mathematical and financial calculations; MajikMoney owns monetary representation. Accounting Engine owns accounting records, policy references, provenance and posted-journal evidence. Tax calculation and legal interpretation, government budget authority, regulator portal submission, market/rate sources, valuation/risk models and operational source systems remain externally owned.

The shared catalogue must retain exact authority, edition, publication/issue date, effective date, jurisdiction/entity scope, supersession, source URL, source-review date and limitations. A metadata record does not imply implementation or compliance.

## Related documentation

- [Wave D implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Framework support and source contract](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Philippine accounting source landscape](../../../docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md)
- [Wave D development checklist](../../../CHECKLIST.md)

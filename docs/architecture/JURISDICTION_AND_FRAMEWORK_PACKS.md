# Jurisdiction and Framework-Pack Architecture

> **Status:** Approved architecture. The current main tree implements effective-dated jurisdiction definitions/relationships and exact-version metadata pack manifests/selection. Framework Support and pack metadata do not implement accounting rules or determine legal applicability.

## Design objective

Support businesses and organizations that operate, transact, hold assets, employ people or report across multiple jurisdictions without forcing the universal accounting core to encode one country's rules.

Jurisdiction, accounting-framework adoption and regulatory obligations are related but distinct concepts.

## Jurisdiction model

The future jurisdiction registry should support hierarchical, versioned definitions for:

- Global and supranational authorities or regimes.
- Sovereign countries.
- States, provinces, constituent countries and autonomous regions.
- Territories and dependencies.
- Municipal, local and special economic jurisdictions.
- Other authority-defined geographic or regulatory scopes where a standard code does not exist.

Each record should preserve stable ID, jurisdiction kind, parent reference, official code system/value, official name, aliases, issuing authority, effective-from/to dates, source references, version, supersession and review metadata.

Do not overload a legal entity's single registered-country field to represent every applicable jurisdiction. An entity, establishment, transaction, asset, tax event or reporting artifact may have multiple jurisdiction relationships, each with its own scope, basis and effective range.

Applicability must be explicitly supplied or resolved by an authoritative, reviewable applicability process. It must not be inferred from currency, locale, address or legal form alone.

## Distinct extension types

| Extension | Purpose | Examples |
|---|---|---|
| Accounting framework | Recognition, measurement, presentation and disclosure requirements | IFRS, locally adopted PFRS, US GAAP, IPSAS, national GAAP |
| Local adoption profile | Jurisdictional adoption, endorsement, effective dates, amendments and transition | Philippine adoption of IFRS-derived standards |
| Regulatory overlay | Separate statutory, prudential, reportorial or supervisory schedules | SEC, BSP, Insurance Commission, COA, CDA |
| Recordkeeping overlay | Books, source-record retention, formats and electronic record obligations | BIR books/CAS, e-invoicing record requirements |
| Industry pack | Specialized accounting policies and sector disclosures | Insurance, banking, agriculture, extractives, utilities |
| Reporting/export adapter | Serialize supported accounting/report models for an external system | XBRL, authority-specific schedules, statutory export |

A registry catalogue or profile selection does not itself implement the rules listed by the profile.

## Framework-pack manifest requirements

A future pack manifest should declare:

- Stable pack ID and semantic version.
- Supported Accounting Engine API compatibility range.
- Framework family, edition, local-adoption relationship and version.
- Issuing authority and authoritative source references.
- Jurisdiction and entity/industry scope.
- Effective dates, transition rules, early-application options and supersession.
- Accounting topics and report outputs actually implemented.
- Required inputs, upstream facts and dependencies.
- Unsupported topics, exclusions and limitations.
- Deterministic fixtures and conformance test results.
- Professional-review authority, date and approved scope.

No implicit latest-version fallback is permitted. Historical reports retain the exact pack version that was selected.

## Regulatory overlay rules

Regulatory and recordkeeping overlays must remain separate from accounting-framework packs. Tax, statutory filing, prudential reporting, registration, electronic invoicing, books-of-accounts and supervisory obligations are not interchangeable with GAAP/IFRS/IPSAS accounting requirements.

External portal submission, accreditation, regulator acceptance and legal compliance must never be inferred from successful report generation.

## Core invariants that packs cannot override

Packs may supply reviewed policy and presentation behavior, but cannot weaken universal invariants such as exact monetary representation, balanced posting, append-only posted history, explicit accounting context, provenance, idempotency, deterministic replay, and bounded validation.

Pack-specific behavior must be explicit, versioned and testable. Any exception or alternative posting invariant requires a separate documented architecture decision and professional review.

## Adapter and package boundaries

The mandatory Accounting Engine core must not eagerly import country, regulator, database, ERP, or industry provider SDKs. First-party adapters are delivered inside this repository and npm package as opt-in modules under their owning domain or focused integration/provider subpaths. Do not create separate official first-party adapter repositories or npm packages by default.

Optional provider/source SDKs are isolated behind optional peer dependencies and opt-in subpath imports. The package root must remain usable without those optional SDKs. Framework/industry packs remain exact-versioned extensions; a pack may be represented as an in-package module or reviewed data bundle, but its rules must never be claimed merely because a manifest can be selected.

Consumer-owned custom adapters remain supported through the public ports. The in-package rule applies to first-party adapters maintained as part of Accounting Engine, not to adapters written independently by consuming applications.

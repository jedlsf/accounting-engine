# Jurisdiction and Framework-Pack Architecture

> **Status:** Approved target architecture. The current Framework Support catalogue remains metadata-only; this document does not add runtime APIs.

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

The universal core must not import specific country, regulator, database, ERP or industry provider SDKs. Framework/industry logic belongs in independently versioned pack packages. Persistence, source-system and reporting adapters belong in optional provider/integration packages.

A consumer should be able to use the universal core with no packs and attach only the reviewed packs/adapters required for its books and reporting obligations.

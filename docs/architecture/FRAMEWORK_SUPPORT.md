# Accounting Framework Support Strategy

## 1. Purpose

Define a global architecture for multiple accounting frameworks without hardcoding one country's standards into the accounting core. Philippine applicability is first-class, but the same architecture must support international reporting and future jurisdiction packs.

Framework support is implemented as explicit, versioned, effective-dated packs. It is not a global Boolean setting and is not inferred from the user's locale.

## 2. Framework families and overlays

Keep these concepts separate:

- **Accounting framework:** the standard family governing recognition, measurement, presentation, and disclosure.
- **Framework edition/version:** a specific released set of requirements and amendments.
- **Jurisdictional adoption profile:** a local authority's adoption, effective dates, modifications, interpretations, transition reliefs, or deferrals.
- **Entity applicability profile:** the explicit basis selected for the entity after its eligibility is verified.
- **Regulatory reporting overlay:** additional schedules, account mappings, prudential formats, submission rules, or regulator-specific reliefs.
- **Recordkeeping/compliance adapter:** operational books, retention, system-registration, audit-trail, or export requirements.
- **Industry module:** additional accounting behavior for sectors such as insurance or banking where supported.

A regulatory overlay does not silently replace the underlying accounting framework. A jurisdiction pack may compose an accounting framework with one or more reporting overlays.

## 3. Initial framework targets

### Philippine profiles

- Full PFRS Accounting Standards, with PAS/PFRS numbering and local adoption metadata.
- PFRS for SMEs, including the Third Edition effective for annual reporting periods beginning on or after January 1, 2027, with early application permitted.
- PFRS for Small Entities (PFRS for SEs), using an explicit selected edition and current SEC applicability rules.
- Philippine Financial Reporting Framework for Cooperatives as amended under CDA Memorandum Circular 2022-25, subject to its scope and current amendments.
- International Public Sector Accounting Standards (IPSAS) with Philippine Application Guidance, plus applicable COA accounting manuals and government chart/report mappings.

### International profiles

- IFRS Accounting Standards / IAS as a global reference family with jurisdictional adoption metadata.
- US GAAP as a planned independent framework pack.
- The architecture must support additional local GAAP, regulator-specific adoption profiles, and standard editions without changing the general-ledger contract.

PFRS and IFRS may share significant standard content, but must not be treated as identical in every jurisdiction and reporting period. Local adoption dates, approved amendments, deferrals, options, interpretations, reliefs, and industry rules must remain explicit.

## 4. Framework pack contract

A future framework pack must identify at least:

- Stable framework identifier and display name.
- Standard setter or competent authority.
- Jurisdiction and applicable regulator.
- Framework family and edition/version.
- Published/adopted date, effective-from date, effective-to date, and early-application status.
- Transition and first-time adoption provisions.
- Entity classes or industry scopes supported.
- Local modifications, interpretations, exclusions, reliefs, or deferrals.
- Required source references and source retrieval/review date.
- Supported capabilities and known implementation limitations.
- Compatibility requirements and migration guidance.

Framework packs must be immutable by version. A published version is not mutated to reflect later changes; a new version or amendment profile is added.

## 5. Framework registry and selection

The future registry resolves an explicitly requested framework profile for a reporting period. It must not infer selection solely from country, currency, company size, or legal form.

Selection context may include:
- Jurisdiction.
- Legal/entity type.
- Regulator and license type.
- Group or parent reporting basis.
- Size/eligibility classification supplied by an authoritative process.
- Reporting period.
- Functional currency and foreign operations.
- Framework edition and early-adoption decision.
- Applicable sector and regulator overlays.

Eligibility rules are effective-dated and sourced. Thresholds and exclusions must not be copied from an old summary page and treated as universal constants.

## 6. Multi-book and multiple-basis reporting

Support separate ledger books or controlled framework-specific adjustment layers. Each book is bound to a legal entity, accounting basis, currency context, fiscal calendar, and framework profile.

A source transaction may generate postings to more than one book only when a documented mapping and explicit posting instruction are provided. Differences are recorded as traceable adjustment journals, not hidden transformations.

Reports must state the book, basis, framework profile, edition, reporting period, and material policy/version metadata.

No automatic conversion is implied between:
- Full PFRS and PFRS for SMEs.
- PFRS for SMEs editions.
- PFRS for SEs and any other framework.
- PFRS and US GAAP.
- Corporate accounting frameworks and public-sector IPSAS.
- Financial reporting and tax records.

## 7. Reporting and disclosure outputs

Framework-specific reporting modules may provide:
- Statement line mappings and presentation.
- Comparative period requirements.
- Measurement and reconciliation schedules.
- Disclosure checklist metadata and note structures.
- Transition/reconciliation reports.
- Supported validation rules.
- Source provenance and basis-of-preparation metadata.

Do not claim a complete statutory set until the relevant framework edition, all applicable interpretations, local adoption requirements, required disclosures, and regulator-specific overlays have been independently reviewed and implemented.

## 8. Philippine regulator overlays

Keep the following outside the universal framework core:
- SEC report formats, filing requirements, and financial reporting bulletins.
- BSP Financial Reporting Package, Manual of Accounts, validation rules, and prudential schedules.
- Insurance Commission reporting schedules and sector-specific requirements, including PFRS 17 implementation guidance.
- COA Government Accounting Manual and applicable government account/report mappings.
- CDA cooperative reporting requirements.
- BIR books-of-accounts, recordkeeping, system registration, and output/retention requirements.

Each overlay has its own source authority, version, effective period, implementation status, and exclusions.

## 9. Copyright and provenance

Do not bundle full copyrighted accounting standards text or substitute a public code implementation for an authoritative standard. Store minimal metadata, original code, concise implementation notes, and authorized source links. Maintain references to official pronouncements and record the version used for each result.

## 10. Acceptance criteria for a framework pack

A framework pack is releasable only when:
- Scope and entity applicability are explicit.
- Edition and effective dates are tested.
- Source references are authoritative and current.
- Supported requirements and exclusions are documented.
- Changes and transitions do not mutate historical postings or reports.
- Test cases cover representative transactions and boundary conditions.
- Reports carry framework/basis/version metadata.
- Independent accounting-professional review has been completed for the claimed scope.
- No compliance claim exceeds the implemented and reviewed scope.

# Accounting Framework Support Strategy

## 1. Purpose

Support multiple accounting frameworks without hardcoding a jurisdiction into the accounting core. Philippine applicability is first-class alongside an extensible global architecture. Framework selection is explicit, immutable by version, effective-dated, and never inferred from locale.

The initial runtime capability is a metadata-only profile registry and selection snapshot. It is not yet a standards rules engine.

## 2. Framework families and overlays

Keep these concepts separate:

- **Accounting framework:** the standard family governing recognition, measurement, presentation, and disclosure.
- **Framework edition/version:** a specific released set of requirements and amendments.
- **Jurisdictional adoption profile:** a local authority's adoption, effective dates, modifications, interpretations, transition reliefs, or deferrals.
- **Entity applicability profile:** the explicit basis selected for the entity after eligibility is verified by an authoritative process.
- **Regulatory reporting overlay:** additional schedules, account mappings, prudential formats, submission rules, or regulator-specific reliefs.
- **Recordkeeping/compliance adapter:** operational books, retention, system-registration, audit-trail, or export requirements.
- **Industry module:** additional accounting behavior for sectors such as insurance or banking where supported.

A regulatory overlay does not silently replace the underlying accounting framework. A jurisdiction pack may compose an accounting framework with one or more reporting overlays.

## 3. Framework profile model

Each immutable profile version identifies a stable profile ID, family, authority, jurisdiction, edition, version, adoption status, date model, supported scope, source references, source-review date, and explicit limitations.

Initial effective-date models are:

- **Profile window:** an explicit inclusive effective-from and optional exclusive effective-to date. The PFRS for SMEs Third Edition is ordinarily effective for annual reporting periods beginning on or after 2027-01-01. Earlier application requires both profile permission and an explicit caller election.
- **Standard-specific:** no universal profile effective date is claimed. The resolver requires source-backed review evidence for the reporting period. This is used for Full PFRS and the global IFRS issued-standards reference because individual pronouncements and local adoptions have distinct dates.

All dates use ISO date-only values and inclusive-start/exclusive-end boundaries. The profile-window resolver evaluates the reporting-period start. No registry lookup silently falls forward to a later version.

## 4. Initial profile catalogue

| Code | Family | Jurisdiction | Adoption posture | Effective-date posture |
|---|---|---|---|---|
| PH-PFRS-AS | PFRS Accounting Standards | PH | Locally adopted | Standard-specific, source-attested review |
| PH-PFRS-SMES-3E | PFRS for SMEs Third Edition | PH | Locally adopted | From 2027-01-01; early application permitted |
| PH-PFRS-SE | PFRS for Small Entities | PH | Locally adopted | Initial adoption window from 2019-01-01; entity eligibility attestation required |
| GLOBAL-IFRS-AS-2026 | IFRS Accounting Standards issued at 2026-01-01 | GLOBAL | International reference | Standard-specific; local adoption is separate |

PFRS for SMEs is distinct from PFRS for SEs. Philippine PFRS is not interchangeable with the global IFRS reference: local adoption dates, amendments, reliefs, regulator options, and interpretations may differ.

Future profiles include CDA's amended cooperative framework, IPSAS with Philippine Application Guidance, US GAAP, additional local GAAP families, and jurisdiction-specific adoptions. They are not implied by the initial catalogue.

## 5. Framework selection and attestation

Resolution requires an exact profile ID/version, a resolved Accounting Basis definition, entity jurisdiction, and reporting-period start/end. There is no inferred selection based on country, currency, company size, or legal form.

Additional explicit requirements:

- PFRS profiles must use a PFRS Accounting Basis; the global IFRS profile must use an IFRS Accounting Basis.
- A Philippine local profile must match the legal entity's jurisdiction.
- PFRS for SMEs and PFRS for SEs require a source-backed eligibility attestation from the consuming application's reviewed applicability process. The engine does not calculate eligibility thresholds.
- PFRS for SMEs Third Edition requires an explicit early-application election when the annual reporting period begins before its ordinary effective date.
- Full PFRS and global IFRS require source-backed standard-specific date review for the reporting period.

The selection snapshot retains the complete selected profile metadata/version, an accounting-basis ID/code/family/authority/version snapshot, entity jurisdiction, reporting-period range, application mode, and supplied attestations. New profile versions are separate immutable records.

## 6. Financial Reporting integration and reproducibility

Every FinancialStatementPeriodInput carries a required AccountingFrameworkSelection. Financial Reporting validates that the snapshot's accounting-basis identity/version, jurisdiction, and period boundaries match the resolved accounting context. Each comparative output column preserves that exact selection.

This lets consumers reproduce a historical report using the originally selected framework and accounting-basis versions even after a newer profile or basis version is registered. The projection does not re-resolve an old report against the current catalogue.

The former freeform optional framework label on the statement mapping set is removed. Framework identity now comes from a typed, validated selection bound to each reporting period.

## 7. Multi-book and multiple-basis reporting

Each ledger book remains bound to one accounting basis. Separate books or controlled adjustment layers are required for different accounting bases. A source transaction may produce postings to more than one book only when a documented mapping and explicit posting instruction are supplied. Differences must be traceable adjustment journals, not hidden transformations.

This Wave B milestone identifies and preserves the basis/profile used by each report column. It does not implement dual-book posting, automatic conversion, transition adjustments, or a multi-basis consolidation report.

## 8. Reporting and disclosure outputs

Future framework-specific modules may provide statement mappings and presentation, measurement and reconciliation schedules, disclosure checklist metadata, transition reports, and supported validation rules. A framework profile's metadata is not evidence that any such requirement has been implemented.

Do not claim a complete statutory set until the relevant framework edition, applicable interpretations, local adoption requirements, required disclosures, and regulator-specific overlays have been independently reviewed and implemented.

## 9. Philippine regulator overlays

Keep the following outside the universal framework core:

- SEC report formats, filing requirements, and financial reporting bulletins.
- BSP Financial Reporting Package, Manual of Accounts, validation rules, and prudential schedules.
- Insurance Commission reporting schedules and sector-specific requirements, including PFRS 17 implementation guidance.
- COA Government Accounting Manual and applicable government account/report mappings.
- CDA cooperative reporting requirements.
- BIR books-of-accounts, recordkeeping, system registration, and output/retention requirements.

Each overlay has its own source authority, version, effective period, implementation status, and exclusions.

## 10. Copyright and provenance

Do not bundle full copyrighted accounting standards text. Store minimal metadata, original implementation logic, concise implementation notes, and authorized source links. Record the profile version and sources used for each result.

## 11. Acceptance criteria

The metadata-selection foundation is accepted only when:

- Initial Philippine and global profiles are distinct, versioned, and linked to authoritative sources.
- Edition and effective-date posture is tested, including early application and standard-specific review requirements.
- Eligibility and date attestations are explicit where the engine cannot determine them.
- Financial statements retain framework profile/version and accounting-basis identity/version per reporting period.
- Historical report snapshots remain immutable when the registry gains a newer version.
- No compliance claim exceeds the implemented and independently reviewed scope.

Full standards implementation, transition calculations, dual-book posting, and statutory reporting require separate implementation and professional review.

## Wave D — specialized framework source catalogue

Wave D adds a separate metadata-only specialized source catalogue for CDA MC 2022-25, IPSAS with Philippine Application Guidance (COA Circular 2021-004), the IPSASB 2026 Handbook, FASB ASC, IASB-issued IFRS standards and SEC MC 22-2026 local adoption metadata. These records extend source discovery and future implementation planning; they do not execute recognition, measurement, transition or disclosure rules.

The regulator/recordkeeping catalogue is separate. It currently references IC CL 2025-04, BSP CL 2026-002, SEC MC 22-2026, BIR RMO 9-2021, BIR RMC 65-2025 and BIR RMC 123-2026. The latter catalogue does not replace the selected financial reporting framework.

### Date rules

Keep issue date, publication date, publication/filing-dependent effectivity, standard-specific effective date, early-application start, source-as-of date, filing deadline and commencement date as separate fields. Do not infer a universal effective date from the date of a circular or handbook.

All Wave D catalogue entries are marked metadata-only. An implementation claiming a specific framework/regulator output must have current authority sources, applicable entity scope, effective-date logic, executable tests, dedicated documentation and qualified professional review. A catalogue lookup or manifest is not a compliance assertion.

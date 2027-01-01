# Framework Support

> Status: Framework selection and metadata profile foundations are implemented. Initial profiles are metadata-only; they do not implement or certify recognition, measurement, presentation, disclosure, or filing requirements.

## Ownership

Framework Support owns immutable, versioned framework-profile metadata and explicit period selection. It preserves exact profile and Accounting Basis versions in each financial-reporting comparative column. Framework-family identifiers are extensible; new families declare their required Accounting Basis family explicitly. Country catalogues can contribute profiles through [Accounting Overlays](../accounting-overlays/README.md).

## Initial profile catalogue

The exported ACCOUNTING_FRAMEWORK_PROFILE_CATALOG includes:

| Code | Profile | Jurisdiction | Version / effective-date posture |
|---|---|---|---|
| PH-PFRS-AS | PFRS Accounting Standards | PH | Standard-specific local adoption dates; requires source-backed date review for the reporting period |
| PH-PFRS-SMES-3E | PFRS for SMEs, Third Edition | PH | Effective for annual periods beginning on or after 2027-01-01; early application is explicitly permitted |
| PH-PFRS-SE | PFRS for Small Entities | PH | Initial adoption profile effective for annual periods beginning on or after 2019-01-01; requires current entity-eligibility evidence |
| GLOBAL-IFRS-AS-2026 | IFRS Accounting Standards issued at 2026-01-01 | GLOBAL | International reference edition; local adoption is separate |
| GLOBAL-IFRS-AS-2027 | IFRS Accounting Standards required at 2027-01-01 | GLOBAL | International reference edition; IFRS 18/19 effective dates do not establish Philippine adoption |
| PH-IPSAS-PAG | IPSAS with Philippine Application Guidance | PH | COA/PAG version and public-sector scope require exact review |
| PH-CDA-COOP-FRF-2022 | CDA cooperative financial reporting framework | PH | MC 2022-25 as supplemented by MC 2023-13; cooperative class must be reviewed |

The PFRS for SMEs and PFRS for SEs profiles are separate families. The global IFRS reference is not interchangeable with the Philippine locally adopted PFRS profile.

## Public API

Import from the package root or the framework-support subpath.

- AccountingFrameworkProfile, AccountingFrameworkProfileInput, and AccountingFrameworkProfileId
- AccountingFrameworkFamily, AccountingFrameworkAdoptionStatus, AccountingFrameworkEffectiveDateModel, and AccountingFrameworkSelection
- AccountingFrameworkResolutionQuery and AccountingFrameworkBasisSnapshot
- ACCOUNTING_FRAMEWORK_PROFILE_CATALOG and ACCOUNTING_FRAMEWORK_PROFILE_CATALOG_REVIEWED_AT
- ACCOUNTING_FRAMEWORK_LIMITS
- createAccountingFrameworkProfile(input)
- resolveAccountingFrameworkProfile(profiles, query)
- validateAccountingFrameworkProfile(profile)
- validateAccountingFrameworkSelection(selection)
- AccountingFrameworkValidationError and AccountingFrameworkResolutionError

## Selection rules

Selection requires an exact profile ID and version, a resolved Accounting Basis definition, legal-entity jurisdiction, and inclusive-start/exclusive-end reporting-period boundaries. There is no implicit latest-version fallback.

- A profile using a profile-level effective window is selected by the reporting-period start date. A period beginning before the ordinary effective date requires both profile permission and an explicit early-application election.
- Full PFRS and global IFRS use a standard-specific date model. Because individual pronouncements may have different effective and local-adoption dates, selection requires a source reference attesting that the date posture was reviewed for the reporting period.
- PFRS for SMEs and PFRS for SEs require source-backed entity-eligibility evidence. The engine does not determine eligibility from size, revenue, legal form, currency, or locale.
- PFRS profiles require a PFRS Accounting Basis. The global IFRS profile requires an IFRS Accounting Basis. A local profile must match the entity jurisdiction.
- The selection snapshot retains the profile metadata, accounting-basis identity/version, jurisdiction, reporting-period dates, application mode, and any supplied attestations.

Financial Reporting requires this selection for every comparative period and validates that its basis version, jurisdiction, and date range match that period's resolved context. Each output column retains its own selection snapshot. A later profile update therefore does not rewrite the original report basis.

## Boundaries and non-goals

This milestone is a metadata and selection foundation only. It does not interpret standards, decide entity eligibility, calculate transition adjustments, convert between frameworks, create dual-book journals, determine statement mappings, generate disclosures, publish statutory reports, or implement SEC/BSP/Insurance Commission/COA/CDA/BIR overlays.

The catalogue now identifies cooperative reporting and IPSAS/PAG as separate metadata profiles. US GAAP and additional local frameworks remain future profiles; regulator/industry schedules remain separate overlays. The shared overlay layer does not implement underlying accounting treatments. Official source metadata is linked rather than copied; copyrighted standards text is not bundled. Any accounting or compliance claim requires current source validation and qualified professional review.

## Source references

- FSRSC, [Our Standards](https://www.pfsrsc.org/government-organization-our-standards).
- FSRSC, locally adopted naming and standards updates, linked from the FSRSC official standards register.
- PRC/BOA, [PFRS for SMEs Accounting Standard — Third Edition Preface](https://prc.gov.ph/sites/default/files/Reso%2051%20attachement%20PFRS%20for%20SMEs%20Accounting%20Standard%20-%20Third%20Edition_Preface.pdf).
- IFRS Foundation, [Issued Standards at 1 January 2026](https://www.ifrs.org/content/dam/ifrs/shop/main/2026/epub-issued-a4-one-pager.pdf).
- IFRS Foundation, [Philippines jurisdiction profile](https://www.ifrs.org/use-around-the-world/use-of-ifrs-standards-by-jurisdiction/view-jurisdiction/philippines/).

## Agent routing

Use Framework Support to locate or resolve a framework profile and retain the exact selection for reporting. Use Financial Reporting for statement mapping and projections; it requires an explicit selection for each comparative period. Use Financial Accounting for approved effective-dated policy references. Route regulator-specific schedules and recordkeeping to separate overlays/adapters.

## Phase L profile refresh

The framework catalogue is refreshed through 1 January 2027. The 2027 IFRS edition is an international reference; it is not a Philippine adoption profile. The IPSAS/PAG and CDA cooperative profiles identify separate Philippine frameworks but remain metadata-only. No recognition, measurement, presentation, disclosure, eligibility or regulator-schedule rule is activated by adding a profile. The authority-source registry and rule-set governance gates are documented in [Jurisdiction and Accounting Packs](../jurisdiction-and-packs/README.md).

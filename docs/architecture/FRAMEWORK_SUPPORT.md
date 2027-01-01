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

The catalogue now includes metadata-only CDA cooperative and IPSAS/PAG profiles and a 2027 international IFRS reference. US GAAP, additional local GAAP families and jurisdiction-specific adoptions remain future profiles. None of the entries is an executable standards interpretation.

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

This Phase B milestone identifies and preserves the basis/profile used by each report column. It does not implement dual-book posting, automatic conversion, transition adjustments, or a multi-basis consolidation report.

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

## 10. Phase D source and pack composition contract

Phase D specialized framework profiles and regulator overlays are source records, not executable accounting treatments. A catalogue entry documents the authority/source and limitations; it does not mean that the rules, schedules, mappings, or filing behavior are implemented.

Every source-backed profile/overlay must retain:
- Issuing authority and instrument/standard identifier.
- Edition/version, issue/publication date, and effective-from/effective-to dates where stated by the authority.
- Jurisdiction, entity class, supervised/taxpayer/industry scope and reporting-period applicability.
- Transition, early-application, amendment and supersession posture.
- Official source URL, retrieval/review date, and the exact capability/field the source supports.
- Supported output, explicit exclusions and professional-review status.

Do not substitute a circular's publication date for an accounting standard's effective date. SEC MC No. 22, s. 2026 is dated 22 July 2026 and adopts named PFRS pronouncements/PIC Q&As; each pronouncement needs its own effective-date and transition record. BSP CL-2026-002 (23 January 2026) identifies the bank FRP-MoA as of 31 December 2025, which is a source-as-of date rather than a universal effective-from date. Insurance Commission CL 2025-04 (11 March 2025) and CL 2025-05 (document dated 17 March 2025; Commission listing dated 18 March 2025) address different institution classes. The CDA currently marks MC 2022-25 as amended, so inspect the current amendment before encoding cooperative rules.

BIR books-of-accounts, ORUS, computerized accounting records, electronic invoicing and PTI are separate taxpayer/process requirements. RMC 123-2026 extends the specified covered-taxpayer e-invoice compliance date to 30 April 2027 and requires covered taxpayers to begin issuance on 1 May 2027; pilot taxpayers already under RR 8-2022 remain subject to that separate requirement. RMO 34-2026 prescribes PTI policies and is dated 9 December 2026. These are not general accounting-framework effective dates.

A pack must fail closed where authority, applicable edition, entity scope, effective date, required evidence or policy approval is missing/ambiguous. New source versions create immutable records and do not rewrite report history. Historical reports retain the profile, overlay, policy and mapping versions selected when generated. Do not reproduce copyrighted standards text.

Professional review is scoped to the claim: metadata-catalogue review is not equivalent to review of an accounting recognition/measurement treatment, statutory statement, prudential schedule or regulator submission.

## 11. Phase F source-backed applicability and conformance

Phase F adds reusable contracts around the existing jurisdiction registry and exact-version pack manifests:

- The authority-source registry stores exact source record IDs/versions, authority/instrument identity, official HTTPS URL and expected host, issue/publication/effective/source-as-of date posture, instrument-specific key dates, amendments/supersession/clarification relationships, currentness assertions, review level, reviewer evidence, and explicit limitations.
- The applicability rule-set binds one exact pack ID/version, jurisdiction ID/version, entity class and effective window to a declarative set of typed fact requirements and predicates. It does not rely on legal form, locale, address, currency, or entity labels as inferred facts.
- Case facts retain source reference, effective window, observed timestamp, verification status, verifying actor/time and verification evidence. Decimal comparisons use canonical decimal-string values and exact integer arithmetic, not binary floating point.
- A definitive applicability outcome requires a professionally-reviewed rule-set, exact authority source versions explicitly marked reviewed-current, verified required facts covering the full reporting period, no contradictory rule matches, and an approved case-specific review. Missing, unverified, stale, conflicting, or out-of-scope evidence fails closed.
- A conformance suite retains exact expected input/result fingerprints and source versions. The assessment compares observations produced by an external test runner; it does not execute test code. Passing applies only to that declared fixture set and is not regulator accreditation or proof of complete standards coverage.

### Philippine discovery catalogue

The bundled Philippine source registry and pack blueprints are a research/discovery starting point reviewed on 31 December 2026. The records intentionally remain `revalidation-required`; the associated pack blueprints are `metadata-only` and are not selectable accounting-pack manifests. No bundled rule set claims qualified legal/accounting approval.

Keep the categories separate: SEC reporting/audit and adoption; BSP bank prudential FRP/MoA; Insurance Commission insurer/reinsurer PFRS 17 and HMO PFRS 17; CDA cooperative framework and chart; COA IPSAS/PAG, national-government and LGU manuals; and BIR books/CAS/CBA/e-invoice/PTI recordkeeping. BIR tax computations/returns remain outside this accounting framework resolver.

Date semantics are retained rather than normalized into a false universal window. BSP CL-2026-002 references an FRP/MoA as of 31 December 2025; that is a source-as-of date. SEC MC 04-2026 states a fiscal-year-ending threshold, not a continuous effective-from date. IC CL 2025-04 and RMO 34-2026 preserve source publication/document-date discrepancies. CDA MC 2023-13 is retained as a clarification to MC 2022-25, so the original cooperative circular must not be interpreted in isolation.

Before an application activates a pack, the source owner must revalidate the signed instrument and all amendments, source currentness, effective/transition dates, entity class and explicit exclusions. A qualified reviewer must approve the actual executable rule set and its version. A URL, registry record, successful unit test, or metadata-only blueprint is not legal evidence by itself.

Phase F persistence adds process-local repositories for jurisdiction snapshots, pack manifests, authority registries, applicability rule sets/assessments, and conformance suites/assessments. Durable provider transactionality, isolation, replay, migrations, backup and recovery remain separate Phase G acceptance work.

## 12. Copyright and provenance


Do not bundle full copyrighted accounting standards text. Store minimal metadata, original implementation logic, concise implementation notes, and authorized source links. Record the profile version and sources used for each result.

## 13. Acceptance criteria

The metadata-selection foundation is accepted only when:

- Initial Philippine and global profiles are distinct, versioned, and linked to authoritative sources.
- Edition and effective-date posture is tested, including early application and standard-specific review requirements.
- Eligibility and date attestations are explicit where the engine cannot determine them.
- Financial statements retain framework profile/version and accounting-basis identity/version per reporting period.
- Historical report snapshots remain immutable when the registry gains a newer version.
- No compliance claim exceeds the implemented and independently reviewed scope.

Full standards implementation, transition calculations, dual-book posting, and statutory reporting require separate implementation and professional review.

Phase F evidence lineage is explicit. A source marked `reviewed-current` requires a separate professional-review record and evidence reference. Applicability assessments retain the authority registry snapshot ID/version/review date and the exact source record versions used to decide currentness. The selected pack manifest itself must declare the assessed jurisdiction and entity class, and its effective window must cover the full reporting period. Conformance suites pin an authority registry snapshot ID/version; observed fixture timestamps and evidence survive into the result. These checks validate supplied records and do not authenticate the reviewer or certify legal compliance.


## 8. Phase L source governance and activation boundary

The bundled authority source registry snapshot is refreshed to 1 January 2027. Existing and newly added entries remain `revalidation-required` until a source owner or qualified reviewer records an exact-version review event. The new source-governance API appends a source record version and registry snapshot; it does not overwrite historical source versions. A source can be marked `reviewed-current` only with a separately recorded professional-review level and qualification evidence.

The Phase F applicability evaluator remains the executable, declarative applicability layer. It requires exact pack/source versions, verified effective-dated facts, a professionally reviewed rule set, and an approved case-specific decision review. Phase L does not bundle professionally approved Philippine eligibility or accounting-treatment rules. Profile presence remains metadata, not compliance implementation.

# Wave L — Philippine frameworks and accounting-pack activation

> **Status:** In progress on `feat/wave-l-philippine-framework-activation`. This plan separates source-governance work from professionally approved accounting and regulatory rules. The current implementation is a source-governance/profile foundation, not a Philippine compliance release.

## Objective

Turn the existing Wave F authority-source registry, exact-version framework metadata, applicability evaluator, and disclosure coverage assessor into a reviewable activation path for Philippine accounting frameworks and regulatory reporting. The SDK may execute deterministic rules only when the exact source, rule-set version, applicability facts, and professional-review evidence are present.

The priority framework families are:

- Philippine PFRS Accounting Standards (Full PFRS), PFRS for SMEs, and PFRS for SEs.
- International IFRS Accounting Standards, kept distinct from Philippine local adoption.
- IPSAS with Philippine Application Guidance (PAG), kept distinct from corporate PFRS.
- CDA's amended Philippine Financial Reporting Framework for Cooperatives, kept distinct from SME/small-entity frameworks.
- SEC, BSP, Insurance Commission, COA, CDA and BIR recordkeeping/reporting overlays, each independently versioned.

No copyrighted standards text or copied regulator form artwork is included.

## Consolidated PR workstreams

### #49 — Authority-source registry revalidation and source governance

**Implemented foundation in this branch**

- Add `AuthoritySourceReview` and `createAuthoritySourceReview`.
- Require an exact source ID/version from a supplied registry snapshot.
- Produce a new source record version and a new registry snapshot; retain the previous record unchanged.
- Record the review disposition, reviewer, evidence, optional successor/amending source, findings and audit metadata.
- A source may be marked `reviewed-current` only when a separate professional-review record and qualification evidence are supplied.
- Keep the bundled catalogue's currentness at `revalidation-required`; a source-register refresh is not a legal-currentness determination.

**Remaining gate**

A source owner or qualified reviewer must review the signed instrument, subsequent amendments, scope, effective dates, exclusions and supersession chain. The SDK validates the supplied review record but cannot authenticate a regulator, source owner, reviewer or professional qualification.

### #50 — Executable, versioned applicability and framework rules

**Existing executable foundation**

Wave F already provides `PackApplicabilityRuleSet`, exact pack/jurisdiction/source versions, effective-dated verified facts, deterministic predicates, case-specific decision review and fail-closed assessment. The framework resolver also requires exact profile and Accounting Basis versions.

**Profile additions in this branch**

- Add the international `GLOBAL-IFRS-AS-2027` reference profile.
- Add `PH-IPSAS-PAG` for IPSAS with Philippine Application Guidance.
- Add `PH-CDA-COOP-FRF-2022` for the CDA cooperative reporting framework.
- Refresh the source references supporting the Full PFRS, SMEs and small-entity catalogue context.

**Remaining gate**

No bundled Philippine eligibility or accounting-treatment rule set is marked professionally reviewed. Do not convert a summary threshold, company label, legal form, or catalogue metadata into a definitive applicability decision. Recognition and measurement rules require topic-by-topic research, transition analysis, golden fixtures, independent implementation review and qualified sign-off. A rule-set being executable does not make its legal interpretation authoritative.

### #51 — Philippine regulatory schedules and disclosure requirements

Use the existing exact-version disclosure requirements and coverage assessor as the common reporting-evidence layer. Regulatory schedules must be separately identified from the underlying accounting framework and should declare:

- regulator, instrument and exact source versions;
- covered entity class, industry, jurisdiction and reporting period;
- schedule/field identifiers and required evidence;
- effective dates, transition provisions, amendments and supersession;
- calculation inputs versus externally supplied facts and professional judgments;
- supported, unsupported and out-of-scope items; and
- source-owner review, qualified reviewer, fixtures and explicit limitations.

**Remaining gate**

Do not author SEC, BSP, IC, COA or CDA schedule fields from a secondary summary or an unofficial form implementation. Obtain the signed authoritative schedule/manual and review the current regulator page for the target period. A passing coverage assessment is completeness against the caller-maintained requirement set only; it is not a statement that the set is legally complete or that a report is accepted by a regulator.

### #52 — Specialist nonprofit, cooperative and government accounting extensions

- Government Accounting remains a bounded existing domain for caller-supplied budget-control snapshots and posted accounting effects. It does not implement the complete COA Government Accounting Manual, agency budget system, or all government financial statements.
- Cooperative Accounting remains planned until the CDA framework, chart, member capital, patronage and fund workflows have separate source-backed contracts and tests.
- Nonprofit Accounting remains planned until restriction classifications, grants/donations, fund presentation and release workflows have clearly defined accounting ownership and reviewed source requirements.
- Shared fund-accounting primitives may be reused only when their semantics match; do not assert that nonprofit and cooperative frameworks are interchangeable.

No sector is covered merely because generic monetary schedules can be aggregated.

## Research snapshot and authoritative source references

The source register was refreshed on **1 January 2027**. The refresh retains currentness as `revalidation-required`; it does not certify that the listed instruments remain current.

- FSRSC, [Our Standards](https://www.pfsrsc.org/government-organization-our-standards): local framework register and 2027 effective-date information. The page identifies the PFRS for SMEs Third Edition, the listed PAS 21 amendment, PFRS 19 and the PFRS 17 initial-application amendment as effective for annual periods beginning on 1 January 2027.
- IFRS Foundation, [IFRS 18](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-18-presentation-and-disclosure-in-financial-statements/) and [IFRS 19](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-19-subsidiaries-without-public-accountability-disclosures/): international effective dates from 1 January 2027. Those dates do not by themselves prove Philippine adoption.
- SEC, [SEC MC No. 4, series of 2026](https://www.sec.gov.ph/wp-content/uploads/2026/01/2026MC_SEC-MC-No.-4-S-of-2026-Amendments-to-the-Application-and-Definition-of-Terms-under-the-Revised-SRC-Rule-68.pdf) and [updated Financial Reporting Bulletin No. 4](https://www.sec.gov.ph/wp-content/uploads/2026/01/2026NOTICE_FRB-Audit-Threshold.pdf): the revised ₱3 million threshold has specified entity-group exclusions and cannot be applied as a universal audit exemption.
- CDA, [MC No. 2022-25](https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf) and [MC No. 2023-13](https://cda.gov.ph/wp-content/uploads/2023/06/MC-2023-13-NPO.pdf): the amended cooperative financial reporting framework and its later scope clarification must be read together.
- COA, [Circular No. 2021-004](https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/) and [Circular No. 2023-007](https://www.coa.gov.ph/wpfd_file/coa-circular-no-2023-007-august-9-2023/): IPSAS with Philippine Application Guidance, including standard-specific PAG issuances.
- IPSASB, [2026 Handbook of Pronouncements](https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements): international material stated to be published as of 31 January 2026; later pronouncements and Philippine PAG remain separate review items.
- BSP, [FRP Report Formats and Schedules](https://www.bsp.gov.ph/Pages/Regulations/GuidelinesOnTheEstablishmentOfBanks/FRPReportFormatsAndSchedules.aspx) and [Circular Letter No. 2026-002](https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf): the bank FRP Manual of Accounts is identified as updated through 31 December 2025; the page lists distinct bank, simplified rural/cooperative bank, trust institution and trust corporation packages.
- Insurance Commission, [Circular Letter No. 2025-04](https://site.insurance.gov.ph/circular-letter-no-2025-04-application-of-philippine-financial-reporting-standard-17-insurance-contracts-pfrs-17-in-the-audited-financial-statements-afs-and-preparation-of-ic-reportorial-requir/): the signed circular governs the specified insurers and professional reinsurers; HMO requirements remain separate.
- BIR source references remain in the authority register only for recordkeeping/electronic-invoicing provenance. **Tax preparation is explicitly excluded from this PR**: no eBIRForms dependency, tax-return schemas, tax calculations, return-generation, filing or portal submission workflows are part of Accounting Engine.

## Required test and review gates

- [ ] Unit tests for source review versioning, predecessor immutability, successor linkage, professional-currentness requirements and malformed/replayed review inputs.
- [ ] Golden applicability fixtures for each exact reviewed framework/profile and entity class.
- [ ] Effective-date boundary tests, transition and early-application tests, source amendment/supersession tests, and missing/unverified-fact fail-closed tests.
- [ ] Source-by-source schedule coverage fixtures for SEC, BSP, IC, COA and CDA.
- [ ] Cooperative and nonprofit source-backed accounting workflows, with exact journal lineage where a workflow claims a posted effect.
- [ ] Qualified accounting/legal source review for the exact standards, regulator instruments and entity classes implemented.
- [ ] Final-head `npm run check`, packed-consumer check, and any relevant provider-specific tests. These have not been executed by authoring this plan.

## Engineering and assurance boundaries

- No latest-version fallback, locale inference, implicit framework choice, or automatic legal-eligibility determination.
- No copied standard text, BIR forms, or eBIRForms code/assets.
- No tax preparation or filing domain inside Accounting Engine.
- Accounting calculations remain deterministic and use QuantiFi and MajikMoney where their public semantics match.
- SDK output remains a proposal/evidence record until application authorization and posting. It never proves regulator registration, portal submission, filing acceptance, statutory completeness or audit assurance.
- No hosted build/test CI, CodeQL, Dependabot or other workflow changes are included.

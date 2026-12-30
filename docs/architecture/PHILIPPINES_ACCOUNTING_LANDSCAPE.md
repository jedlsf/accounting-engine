# Philippine Accounting and Regulatory Landscape

> Source review date: December 30, 2026.
> Scope: architecture planning and source discovery, not legal or accounting advice.
> Rule: all regulator and standard-setter content must be revalidated before an implementation or release.

## 1. Design objective

Philippine support must be a first-class capability of Accounting Engine while retaining global framework compatibility. It should not become a Philippine-only fork or a fixed set of assumptions embedded in the general-ledger core.

The package distinguishes:
1. Philippine financial reporting frameworks.
2. Public-sector accounting.
3. Cooperative accounting.
4. Sector/regulator reporting overlays.
5. Tax administration and books-of-accounts requirements.

These are separate profiles and integration layers, not one generic “Philippines GAAP” switch.

## 2. Philippine financial reporting framework families

### Full PFRS Accounting Standards

The Philippines adopts IFRS Accounting Standards as Philippine Financial Reporting Standards, subject to local adoption, effective dates, interpretations, and any regulator-specific reliefs or modifications. In April 2025 the SEC issued a notice adopting the terminology PFRS Accounting Standards for locally adopted standards previously called IFRS Accounting Standards.

Architecture implications:
- Maintain PAS/PFRS identifiers and the locally adopted version history.
- Capture FSRSC adoption, BOA/PRC approval, SEC or regulator applicability, and effective dates where relevant.
- Do not assume every IFRS amendment is effective in the Philippines on the IASB's publication or global effective date.
- Model regulator-specific options and temporary reliefs as separate overlays rather than mutating the base PFRS framework.

### PFRS for SMEs

The FSRSC adopted the third edition of the PFRS for SMEs Accounting Standard on May 16, 2025. It applies to annual reporting periods beginning on or after January 1, 2027, with earlier application permitted, subject to the authoritative transition provisions.

Architecture implications:
- Version the earlier edition and the third edition separately.
- Capture the reporting-period start date and early-adoption election.
- Add explicit transition/reconciliation support.
- Do not silently move an entity's historical reports to the new edition.
- Do not hardcode entity-size eligibility based on an old summary; use current effective-dated SEC rules and reviewed applicability logic.

### PFRS for Small Entities (PFRS for SEs)

The PFRS for SEs is a separate framework family adopted for Philippine small entities. Its applicability depends on the current SEC rules, entity facts, and any exemptions or exceptions.

Architecture implications:
- Keep it separate from PFRS for SMEs.
- Version the selected edition and source metadata.
- Resolve entity eligibility through a separately reviewed rule/authority layer.
- Avoid hardcoded asset/liability thresholds in the accounting core.

## 3. Cooperatives

The CDA's Memorandum Circular 2022-25 adopts the amended Philippine Financial Reporting Framework for Cooperatives. The circular's scope excludes cooperative banks, insurance cooperatives, and electric cooperatives, which use PFRS.

Architecture implications:
- Provide a separate cooperative framework pack.
- Support cooperative-specific equity/member capital, funds, patronage/surplus, and presentation needs where applicable.
- Capture CDA scope, entity class, circular edition, amendments, and effective periods.
- Verify subsequent CDA issuances before shipping a claimed compliant pack.
- Do not use the older CDA 2015-06 framework where the amended 2022-25 framework applies.

## 4. Public-sector accounting

COA Circular 2021-004 implements the renaming of Philippine Public Sector Accounting Standards (PPSAS) to International Public Sector Accounting Standards (IPSAS) with corresponding Philippine Application Guidance (PAG). COA Circular 2015-007 prescribed the Government Accounting Manual for use of all National Government Agencies, including accounting policies and procedures, accounting books and reports, and the revised chart of accounts.

Architecture implications:
- Public-sector accounting is a separate framework/profile family, not an extension of corporate PFRS.
- Support IPSAS with Philippine Application Guidance and applicable COA manuals.
- Model national agency, local government, and other public-sector applicability separately when authoritative rules differ.
- Account code and report mappings must be versioned and effective-dated.
- Appropriation, allotment, obligation, disbursement, and fund-control workflows need dedicated government accounting modules.
- Never claim COA compliance from a generic financial statement export.

## 5. Banking and BSP reporting

The BSP Financial Reporting Package is a prudential reporting package aligned with PFRS/PAS and Basel requirements, and also supports BSP statistical needs. BSP Circular Letter 2026-002, dated January 23, 2026, references the updated bank FRP Manual of Accounts as of December 31, 2025 and consolidates applicable updates through that date.

Architecture implications:
- Treat the bank FRP and its Manual of Accounts as a sector/regulator reporting overlay.
- Keep the institution's underlying accounting basis and prudential reporting output distinct.
- Version the manual of accounts, report formats, schedule definitions, and validation rules.
- Support solo and consolidated reporting contexts where required.
- Do not assume the FRP is a separate general-purpose accounting framework or that all banks have the same permitted reliefs.

## 6. Insurance Commission reporting

Insurance Commission Circular Letter 2025-04 addresses PFRS 17 application in audited financial statements and IC reportorial requirements. It sets January 1, 2027 as the application date for the specified audited financial statements and permits earlier application from January 1, 2025. Separate insurance and HMO circulars and schedules may apply.

Architecture implications:
- Insurance-specific accounting must be an optional industry/framework extension.
- PFRS 17 implementation must be versioned and tied to the entity's reporting period and regulator context.
- IC reportorial schedules and supplemental requirements are regulatory overlays.
- Do not equate PFRS 17 with a complete insurance compliance implementation.
- Capture supported scope, actuarial inputs, valuation provenance, and excluded requirements.

## 7. BIR books of accounts and accounting-system requirements

BIR books-of-accounts and computerized-system requirements are recordkeeping and tax-administration matters. They are not an alternative general-purpose accounting framework.

BIR RMC 65-2025 describes manual, loose-leaf, and computerized books-of-accounts options for new business registrants and related pre-use documentation. Other BIR issuances govern registration, system standards, records, invoices, and reporting. The applicable rules can change and must be verified for the taxpayer and reporting date.

Architecture implications:
- Build an optional BIR records/export adapter rather than embedding BIR system registration logic in the general-ledger core.
- Support traceable books, journals, ledgers, source documents, audit trails, and reproducible exports as configurable capabilities.
- Keep BIR tax calculations and returns within a Tax Engine or dedicated integration.
- Keep electronic invoicing and withholding tax functionality with the invoicing/tax integration layer.
- Do not claim BIR accreditation, system registration, permit status, or compliance merely because the SDK emits a report.
- Maintain an effective-dated source register for the BIR rules and system requirements being implemented.

## 8. Global compatibility

The framework registry must support IFRS/IAS, locally adopted PFRS, US GAAP, IPSAS, other local GAAP families, and future industry profiles without changing the universal journal and ledger invariants.

A global standard family and the Philippine adoption of that family are not interchangeable records. For each jurisdiction, store adoption status, local terminology, endorsement/effective dates, modifications, interpretations, and regulator reliefs.

## 9. Initial Philippine framework and overlay inventory

| Profile | Category | Authority/source | Initial architecture treatment |
|---|---|---|---|
| Full PFRS Accounting Standards | Financial reporting framework | FSRSC/BOA/PRC and SEC/regulators | First-class framework profile |
| PFRS for SMEs | Financial reporting framework | FSRSC/BOA/PRC and SEC | Versioned profile; Third Edition effective 2027 |
| PFRS for SEs | Financial reporting framework | FSRSC and SEC Rule 68 | Separate versioned profile; applicability must be resolved |
| Amended Cooperative Financial Reporting Framework | Specialized framework | CDA MC 2022-25 | Separate cooperative pack |
| IPSAS with Philippine Application Guidance | Public-sector framework | COA | Separate public-sector pack |
| BSP Financial Reporting Package | Regulatory reporting overlay | BSP | Optional bank reporting adapter |
| Insurance Commission/PFRS 17 requirements | Industry/regulatory overlay | Insurance Commission | Optional insurance pack and reporting adapter |
| BIR books-of-accounts/CAS/CBA requirements | Recordkeeping/compliance adapter | BIR | Optional records/export adapter; not GAAP |

## 10. Official source register

The following source references informed this architecture. They are starting points for implementation research and must be checked for amendments, supersession, effective date, and entity scope before release.

1. FSRSC — Our Standards and Philippine framework families: https://www.pfsrsc.org/government-organization-our-standards
2. SEC — Notice on terminology for PFRS Accounting Standards and PFRS Sustainability Disclosure Standards, April 14, 2025: https://www.sec.gov.ph/wp-content/uploads/2025/04/2025Notice_pfrs-accounting-standards.pdf
3. PRC/BOA — FSRSC Preface to PFRS for SMEs Accounting Standard (Third Edition): https://prc.gov.ph/sites/default/files/Reso%2051%20attachement%20PFRS%20for%20SMEs%20Accounting%20Standard%20-%20Third%20Edition_Preface.pdf
4. CDA — Memorandum Circular 2022-25, Amended Philippine Financial Reporting Framework for Cooperatives: https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf
5. COA — Circular 2021-004, IPSAS with Philippine Application Guidance: https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/
6. COA — Circular 2015-007, Government Accounting Manual for National Government Agencies: https://www.coa.gov.ph/wpfd_file/coa-circular-no-2015-007-october-22-2015/
7. BSP — Circular Letter 2026-002, updated Financial Reporting Package Manual of Accounts as of December 31, 2025: https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf
8. BSP — Financial Reporting Package Manual of Accounts: https://www.bsp.gov.ph/Regulations/FRPReportFormatsAndSchedules/FRP_MoA.pdf
9. Insurance Commission — Circular Letter 2025-04, PFRS 17 application and IC reportorial requirements: https://www.insurance.gov.ph/wp-content/uploads/2025/03/IC-Circular-Letter-No.-2025-04_Application-of-Philippine-Financial-Reporting-Standard-17-Insurance-Contracts-in-the-AFS-and-Preparation-of-IC-Reportorial-Requirements.pdf
10. BIR — Revenue Memorandum Circular 65-2025 digest on books-of-accounts options: https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%2065-2025%20Digest.pdf
11. BIR — Revenue Memorandum Circular 5-2021 on registration policies for computerized accounting/book systems: https://bir-cdn.bir.gov.ph/local/pdf/RMC%20No.%205-2021.pdf
12. IFRS Foundation — Philippines jurisdiction profile: https://www.ifrs.org/use-around-the-world/use-of-ifrs-standards-by-jurisdiction/view-jurisdiction/philippines/

## 11. Release guardrails

Before enabling a Philippine profile:
- Confirm the current official issuance and any subsequent amendment.
- Confirm entity type, regulator, and reporting period.
- Confirm the framework edition, adoption/effective date, permitted early application, and transition requirements.
- Separate financial statement framework requirements from prudential, tax, filing, and recordkeeping requirements.
- Document limitations and exclusions.
- Obtain review by a qualified Philippine accounting professional for the claimed scope.


## Wave D source updates checked on December 30, 2026

The Wave D source catalogue records the following official materials. They are source metadata, not executable accounting or regulator rules.

### Insurance Commission — PFRS 17 AFS

IC Circular Letter 2025-04 was issued March 10, 2025. For in-scope insurance and professional reinsurance companies it sets January 1, 2027 as the mandatory AFS application date and permits earlier application from January 1, 2025 subject to its conditions. It supersedes IC CL 2020-62 and IC CL 2024-04. HMO reporting is addressed separately by IC CL 2025-05.

Official source: https://www.insurance.gov.ph/wp-content/uploads/2025/03/IC-Circular-Letter-No.-2025-04_Application-of-Philippine-Financial-Reporting-Standard-17-Insurance-Contracts-in-the-AFS-and-Preparation-of-IC-Reportorial-Requirements.pdf

### BSP — FRP Manual of Accounts

BSP Circular Letter CL-2026-002 was issued January 23, 2026 and refers to the updated Bank Financial Reporting Package Manual of Accounts as of December 31, 2025. December 31, 2025 is the manual's source-as-of date, not a universal effective-from date. FRP is a prudential/reportorial overlay for institutions within BSP scope.

Official sources:
- https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf
- https://www.bsp.gov.ph/Regulations/FRPReportFormatsAndSchedules/FRP_MoA.pdf

### SEC — 2026 PFRS/PIC adoption circular

SEC MC No. 22, Series of 2026 was issued July 15, 2026 and published July 23, 2026. It adopts multiple pronouncements, including PFRS 18, PFRS 19 and amendments to PFRS 9/PFRS 7; those pronouncements have individual effective dates and scope. The circular date is not a universal effective date.

Official source: https://www.sec.gov.ph/wp-content/uploads/2026/07/2026MC_SEC-MC-No.-22-S.-of-2026-Adoption-of-PFRSs-and-PIC-QAs.pdf

### Cooperative framework — CDA MC 2022-25

CDA MC 2022-25 was issued September 5, 2022 and adopts the Amended Philippine Financial Reporting Framework for Cooperatives. The circular's effectivity depends on Official Gazette publication and filing with ONAR; the catalogue does not invent or assert the completion date. Cooperative banks, insurance cooperatives and electric cooperatives are excluded from this framework and use PFRS.

Official source: https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf

### COA — IPSAS with Philippine Application Guidance

COA Circular 2021-004 concerns renaming PPSAS to IPSAS with corresponding Philippine Application Guidance. It is not, by itself, an executable implementation of every government accounting standard, transition, account mapping or reporting format.

Official source: https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/

### BIR — computerized books and e-invoicing

BIR RMO 9-2021 and RMC 65-2025 are recordkeeping/system requirements, not financial reporting framework sources. BIR RMC 123-2026 extends e-invoice deadlines for taxpayers within its cited coverage; the catalogue records the compliance deadline of April 30, 2027 and commencement from May 1, 2027. Applicability and exceptions must be checked per taxpayer.

Official sources:
- https://bir-cdn.bir.gov.ph/local/pdf/RMO%20No.%209-2021.pdf
- https://www.bir.gov.ph/2025-Revenue-Memorandum-Circulars
- https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%20123-2026-redacted.pdf

### Global sources

Wave D adds metadata references for the IPSASB 2026 Handbook, FASB Accounting Standards Codification, and IASB-issued IFRS including IFRS 9, IFRS 10, IFRS 16, IFRS 17, IAS 12 and IAS 21. Handbook/standard publication dates do not replace the standard-specific effective dates or local adoption rules.

Official sources:
- https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements
- https://fasb.org/Page/PageContent?PageId=%2Fstaticpages%2Fstandards.html
- https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/
- https://www.ifrs.org/issued-standards/list-of-standards/ifrs-10-consolidated-financial-statements/
- https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/
- https://www.ifrs.org/issued-standards/list-of-standards/ifrs-17-insurance-contracts/
- https://www.ifrs.org/issued-standards/list-of-standards/ias-12-income-taxes/
- https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/

All entries are metadata-only; current source, supersession, scope and effective-date review plus qualified professional approval are required before an output claims framework or regulator coverage.

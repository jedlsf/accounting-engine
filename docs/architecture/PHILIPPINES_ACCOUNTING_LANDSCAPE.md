# Philippine Accounting and Regulatory Landscape

> Source discovery refresh date: January 1, 2027. Bundled source currentness remains revalidation-required.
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

## 2A. 2027 standards and adoption-date separation

The FSRSC official standards page viewed on 1 January 2027 lists selected pronouncements with annual periods beginning on or after 1 January 2027, including the PAS 21 hyperinflationary-presentation-currency amendment, PFRS 19, the PFRS for SMEs Third Edition, and the PFRS 17 date-of-initial-application amendment. The exact signed adoption documents and transition provisions must be retained and reviewed individually; the web register is source-discovery metadata, not a complete executable rule set.

The international IFRS 2027 reference is separate. IFRS 18 and IFRS 19 have international effective dates beginning 1 January 2027. Those dates must not be copied into a Philippine PFRS adoption profile without a distinct FSRSC/BOA/SEC adoption source and the relevant regulator scope.

SEC Memorandum Circular No. 4, series of 2026, and the updated Financial Reporting Bulletin No. 4 concern the revised SRC Rule 68 application and audit threshold. The ₱3 million threshold has specified entity-group exclusions; it is not a universal audit exemption and must not be converted into a generic entity-size rule.

## 3. Cooperatives

The CDA's Memorandum Circular 2022-25 adopts the amended Philippine Financial Reporting Framework for Cooperatives. The circular's scope excludes cooperative banks, insurance cooperatives, and electric cooperatives, which use PFRS.

Architecture implications:
- Provide a separate cooperative framework pack.
- Support cooperative-specific equity/member capital, funds, patronage/surplus, and presentation needs where applicable.
- Capture CDA scope, entity class, circular edition, amendments, and effective periods.
- Verify subsequent CDA issuances before shipping a claimed compliant pack.
- Do not use the older CDA 2015-06 framework where the amended 2022-25 framework applies.

## 4. Public-sector accounting

COA Circular 2021-004 implements the renaming of Philippine Public Sector Accounting Standards (PPSAS) to International Public Sector Accounting Standards (IPSAS) with corresponding Philippine Application Guidance (PAG). COA Circular 2015-007 prescribed the Government Accounting Manual for use of all National Government Agencies, including accounting policies and procedures, accounting books and reports, and the revised chart of accounts. COA Circular 2023-007 separately implements IPSAS 18 Segment Reporting and its corresponding Philippine Application Guidance. The IPSASB 2026 Handbook is an international standards source stated to contain pronouncements published as of 31 January 2026; it is not a substitute for Philippine PAG or later COA issuances.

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
- Keep BIR tax calculations and returns within a Tax Engine or dedicated integration.
- Keep electronic invoicing and withholding tax functionality with the invoicing/tax integration layer.
- Do not claim BIR accreditation, system registration, permit status, or compliance merely because the SDK emits a report.
- Maintain an effective-dated source register for the BIR rules and system requirements being implemented.

Budget integration is separate from Philippine accounting treatment: Budget Engine is a downstream consumer of Accounting Engine's posted actuals and accounting context. Budget versions, approvals, commitments, forecasts and budget-versus-actual calculations remain external. The dependency direction is Budget Engine -> Accounting Engine.

## 8. Global compatibility

The framework registry must support IFRS/IAS, locally adopted PFRS, US GAAP, IPSAS, other local GAAP families, and future industry profiles without changing the universal journal and ledger invariants.

A global standard family and the Philippine adoption of that family are not interchangeable records. For each jurisdiction, store adoption status, local terminology, endorsement/effective dates, modifications, interpretations, and regulator reliefs.

The broader jurisdiction model is hierarchical and effective-dated; it must not collapse an entity's registered country, a transaction's tax jurisdiction, a regulator's supervision scope and a reporting jurisdiction into one field. Multiple explicit jurisdiction relationships may apply to one entity or reporting artifact. Philippine framework adoption, SEC/BSP/IC/COA/CDA overlays and BIR recordkeeping requirements remain distinct extension types.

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

## 9A. Phase D source updates reviewed on 30 December 2026

The following sources are a starting register for implementation research, not legal advice or a complete compliance inventory. Recheck amendments, current versions, entity scope and effective dates before each release.

### Financial-reporting adoption and sector frameworks

- **SEC MC No. 22, s. 2026:** the SEC lists the circular with a date of 22 July 2026. It adopts specified PFRS pronouncements and PIC Q&As. Store the circular as the local adoption event, then separately record each pronouncement's effective date, transition and entity scope. Official source: https://www.sec.gov.ph/mc-2026/sec-mc-no-22-series-of-2026adoption-of-philippine-financial-reporting-standards-pfrss-and-philippine-interpretations-committee-questions-and-answers-pic-qas/
- **CDA MC 2022-25:** the CDA's current circular page marks the Amended Philippine Financial Reporting Framework for Cooperatives as amended. Do not encode eligibility/reporting rules from the original text alone; inspect the current amendment and all relevant effectivity/filing provisions. Official source: https://cda.gov.ph/memorandum-circulars/mc-2022-25-amended-philippines-financial-reporting-framework-for-cooperatives/
- **COA Circular 2021-004:** source for IPSAS with Philippine Application Guidance. Compose with applicable COA manuals and subsequent circulars; it is not a PFRS profile. Official source: https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/

### Prudential and insurance reporting

- **BSP CL-2026-002 (23 January 2026):** the letter identifies the Bank FRP-Manual of Accounts as of 31 December 2025 and describes its consolidation of account-title/classification updates, including PFRS 9. It is a bank prudential/reporting source, not a universal accounting-framework profile. Official PDF: https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf
- **Insurance Commission CL 2025-04 (11 March 2025):** insurers and professional reinsurers are required to adopt PFRS 17 in audited financial statements effective 1 January 2027, with early application from 1 January 2025. The circular also carries IC reportorial schedules. Official listing: https://site.insurance.gov.ph/circular-letter-no-2025-04-application-of-philippine-financial-reporting-standard-17-insurance-contracts-pfrs-17-in-the-audited-financial-statements-afs-and-preparation-of-ic-reportorial-requir/
- **Insurance Commission CL 2025-05:** the HMO-specific circular is listed on 18 March 2025; the document itself is dated 17 March 2025 and supersedes CL 2022-12 and CL 2024-20 for its stated scope. Keep HMO source/annex requirements separate from insurer/reinsurer CL 2025-04. Official listing: https://site.insurance.gov.ph/circular-letter-no-2025-05-application-of-philippine-financial-reporting-standard-17-insurance-contracts-pfrs-17-in-the-audited-financial-statements-afs-and-preparation-of-ic-reportorial-requir/

### BIR books, electronic invoicing, and PTI

- **RMC 65-2025:** initial source for manual, loose-leaf and computerized books of accounts. Compose it with later BIR issuances applicable to the taxpayer and book type.
- **RMC 123-2026 (18 December 2026):** for taxpayers covered by RR 11-2025 as amended by RR 26-2025, it extends the specified e-invoice compliance date from 31 December 2026 to 30 April 2027 and requires covered taxpayers to begin issuing electronic invoices for covered transactions on 1 May 2027. Pilot taxpayers already required under RR 8-2022 remain subject to that distinct requirement. Official PDF: https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%20123-2026-redacted.pdf
- **RMO 34-2026 (9 December 2026):** prescribes policies for issuance and administration of the Permit to Issue Electronic Invoice. PTI must be modeled separately from books-of-accounts and e-invoice data-format rules. Official PDF: https://bir-cdn.bir.gov.ph/BIR/pdf/RMO%20No.%2034-2026_redacted_compressed_compressed.pdf

These dates apply only to the respective instrument and entity/taxpayer scope. The accounting SDK must not infer BIR applicability, PTI issuance, registration, e-invoice readiness, or filing status from generation of a books export or accounting report.

## 10. Phase F source-backed discovery catalogue

The Accounting Engine includes a versioned Philippine authority-source registry and a separate metadata-only pack blueprint catalogue, snapshot reviewed on 31 December 2026. They are intended to seed source-owner revalidation and implementation planning, not to establish a current legal position.

The authority records preserve exact instrument identity, official-domain URL, date posture, source key dates, review level, currentness assertion, source relationships and limitations. The bundled records are deliberately marked `revalidation-required`. All 17 pack blueprints remain `metadata-only`; none is automatically converted into a selectable executable `AccountingPackManifest`, and no Philippine applicability rule set is shipped as professionally approved.

The catalogue keeps the following overlays distinct:

- **PFRS and local adoption:** FSRSC standards register and SEC adoption events; individual pronouncements still require their own exact edition, transition and effective dates.
- **SEC entity/reporting:** audit-scope threshold, AFS/GIS filing, OPC compliance and other corporation obligations are separate packs.
- **BSP prudential reporting:** general bank FRP/MoA and simplified rural/cooperative-bank FRP are separate. A cooperative bank does not qualify for simplified FRP solely because of its legal name or cooperative status; relevant FCDU/derivatives and other criteria must be checked.
- **Insurance Commission:** insurer/professional-reinsurer PFRS 17 and HMO PFRS 17 are separate scope records and must not be collapsed into one insurance overlay.
- **CDA:** MC 2023-13 is retained as a clarification of MC 2022-25. Electric and insurance cooperative scope must not be evaluated from the original circular in isolation.
- **COA/public sector:** IPSAS with Philippine Application Guidance, the national-government agency manual/chart and the local-government unit manual are distinct.
- **BIR:** books/recordkeeping, CAS/CBA process, and electronic invoicing/PTI are separate taxpayer/process overlays; tax calculation and tax return filing remain Tax Engine responsibilities.

The source register retains instrument-specific date meaning. In particular:
- BSP CL-2026-002 references an FRP/MoA source state as of 31 December 2025; this is not a universal effective-from date.
- SEC MC 04-2026's ₱3 million audit-threshold statement is scoped to fiscal years ending on or after 31 December 2025 and has exclusions. The catalogue records that fiscal-year threshold as an instrument-specific key date, not as a continuous pack effective-from date or a universal audit exemption.
- IC CL 2025-04 has a one-day listing/document date discrepancy and distinguishes early PFRS 17 application from the ordinary 1 January 2027 application date.
- BIR RMO 34-2026 preserves the discrepancy between the PDF document stamp (9 December 2026) and the BIR index date (21 December 2026).
- BIR RMC 123-2026 applies only to its specified covered-taxpayer group and the referenced regulations; RR 8-2022 pilot taxpayers remain a separate population.

An adopting application must refresh official sources, resolve amendments and signed-instrument dates, collect entity-specific facts, and obtain qualified review before creating a professionally-reviewed rule set. The runtime evaluator fails closed for source records that are not explicitly marked reviewed-current, required facts that are missing/unverified/out of period, conflicting rules, or absent/rejected decision review. The catalogue's source-reviewed timestamp is not a legal-currentness certification.

## 11. Official source register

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

## 12. Release guardrails

Before enabling a Philippine profile:
- Confirm the current official issuance and any subsequent amendment.
- Confirm entity type, regulator, and reporting period.
- Confirm the framework edition, adoption/effective date, permitted early application, and transition requirements.
- Separate financial statement framework requirements from prudential, tax, filing, and recordkeeping requirements.
- Document limitations and exclusions.
- Obtain review by a qualified Philippine accounting professional for the claimed scope.


## 8. Source governance and Accounting Engine boundary

The Phase L source register refresh dated 1 January 2027 is a discovery update only. Bundled source records deliberately remain `revalidation-required`; the SDK does not fetch source URLs at runtime or authenticate source owners and professional reviewers. Source revalidation produces a new exact source record and registry version while retaining the earlier record. A `reviewed-current` assertion requires separately recorded professional-review and qualification evidence.

BIR is represented only as an authority/recordkeeping source category in this SDK. Tax preparation, tax-return schemas, eBIRForms interoperability, tax computations, tax classification, tax filing and portal submission are explicitly outside Accounting Engine and belong to a separately scoped Tax Engine or application.

The unofficial [betterebirforms/ebirforms](https://github.com/betterebirforms/ebirforms) project is not a runtime dependency or source of copied BIR form assets. Its own notice distinguishes MIT-licensed project code from BIR-derived forms and other materials; no such materials are adopted here.

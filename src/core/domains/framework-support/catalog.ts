import { createAccountingIdentifier } from "../common/identifiers.js";
import { parseAccountingDate } from "../common/dates.js";
import { createAccountingFrameworkProfile } from "./factory.js";
import type { AccountingFrameworkProfile } from "./types.js";

const reviewedAt = parseAccountingDate("2026-12-30");
const waveLReviewedAt = parseAccountingDate("2027-01-01");
const officialSource = (type: string, identifier: string) => ({
  system: "official-publication",
  type,
  identifier,
});

/**
 * Initial metadata-only catalogue for the Wave B framework-selection foundation.
 *
 * These records identify editions and their source/effective-date posture. They do
 * not contain recognition, measurement, presentation, disclosure, or eligibility rules.
 */
export const ACCOUNTING_FRAMEWORK_PROFILE_CATALOG: readonly AccountingFrameworkProfile[] = Object.freeze([
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:PH-PFRS-AS"),
    code: "PH-PFRS-AS",
    name: "Philippine Financial Reporting Standards Accounting Standards",
    family: "pfrs-accounting-standards",
    requiredAccountingBasisFamily: "PFRS",
    jurisdictionCode: "PH",
    authority: "Financial and Sustainability Reporting Standards Council (FSRSC), with BOA/PRC approval and relevant regulator adoption",
    edition: "Locally adopted PFRS Accounting Standards register",
    version: 1,
    adoptionStatus: "locally-adopted",
    implementationStatus: "metadata-only",
    effectiveDateModel: "standard-specific",
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: false,
    sourceReferences: [
      officialSource("2027-pronouncements-and-effective-dates", "https://www.pfsrsc.org/government-organization-our-standards"),
      officialSource("framework-register", "https://www.pfsrsc.org/government-organization-our-standards"),
      officialSource("terminology-and-adoption-notice", "https://www.pfsrsc.org/fsrsc-updates-its-reference-to-locally-adopted-standards-as-pfrs-accounting-standards-and-pfrs-sustainability-disclosure-standards"),
    ],
    sourceReviewedAt: waveLReviewedAt,
    limitations: [
      "PFRS and PAS pronouncements have individual local adoption and effective dates; selection requires a recorded standard-by-standard date review.",
      "This metadata profile does not interpret standards, determine entity applicability, implement accounting treatments, or establish statutory-statement completeness.",
      "Regulator options, temporary reliefs, and industry-specific compliance frameworks remain separate overlays.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:PH-PFRS-SMES-3E"),
    code: "PH-PFRS-SMES-3E",
    name: "Philippine Financial Reporting Standard for SMEs Accounting Standard",
    family: "pfrs-for-smes",
    requiredAccountingBasisFamily: "PFRS",
    jurisdictionCode: "PH",
    authority: "Financial and Sustainability Reporting Standards Council (FSRSC), with BOA/PRC approval and SEC applicability rules",
    edition: "Third Edition",
    version: 3,
    adoptionStatus: "locally-adopted",
    implementationStatus: "metadata-only",
    effectiveDateModel: "profile-window",
    effectiveFrom: parseAccountingDate("2027-01-01"),
    earlyApplicationPermitted: true,
    requiresEligibilityAttestation: true,
    adoptedOrPublishedDate: parseAccountingDate("2025-05-16"),
    sourceReferences: [
      officialSource("adoption-preface", "https://prc.gov.ph/sites/default/files/Reso%2051%20attachement%20PFRS%20for%20SMEs%20Accounting%20Standard%20-%20Third%20Edition_Preface.pdf"),
      officialSource("framework-register", "https://www.pfsrsc.org/government-organization-our-standards"),
    ],
    sourceReviewedAt: reviewedAt,
    limitations: [
      "Eligibility is not inferred from asset size, revenue, legal form, or jurisdiction; the caller must attach its current applicability determination.",
      "Early application must be explicitly elected and disclosed by the consuming reporting workflow.",
      "Transition and retrospective-application reliefs are not calculated by this metadata-only profile.",
      "Prior editions must be separately registered when producing historical reports for periods before the Third Edition.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:PH-PFRS-SE"),
    code: "PH-PFRS-SE",
    name: "Philippine Financial Reporting Standard for Small Entities Accounting Standard",
    family: "pfrs-for-small-entities",
    requiredAccountingBasisFamily: "PFRS",
    jurisdictionCode: "PH",
    authority: "Financial and Sustainability Reporting Standards Council (FSRSC) and applicable SEC rules",
    edition: "FSRSC-adopted edition effective for annual periods beginning on or after 2019-01-01",
    version: 1,
    adoptionStatus: "locally-adopted",
    implementationStatus: "metadata-only",
    effectiveDateModel: "profile-window",
    effectiveFrom: parseAccountingDate("2019-01-01"),
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: true,
    adoptedOrPublishedDate: parseAccountingDate("2017-12-13"),
    sourceReferences: [
      officialSource("framework-register", "https://www.pfsrsc.org/government-organization-our-standards"),
    ],
    sourceReviewedAt: reviewedAt,
    limitations: [
      "Entity eligibility and exclusions must be determined from current SEC rules and recorded in the caller's attestation.",
      "This profile identifies an adoption edition only; it does not implement recognition, measurement, presentation, or disclosure requirements.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:GLOBAL-IFRS-AS-2026"),
    code: "GLOBAL-IFRS-AS-2026",
    name: "IFRS Accounting Standards",
    family: "ifrs-accounting-standards",
    requiredAccountingBasisFamily: "IFRS",
    jurisdictionCode: "GLOBAL",
    authority: "International Accounting Standards Board (IASB)",
    edition: "Issued at 2026-01-01",
    version: 2026,
    adoptionStatus: "international-reference",
    implementationStatus: "metadata-only",
    effectiveDateModel: "standard-specific",
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: false,
    adoptedOrPublishedDate: parseAccountingDate("2026-01-01"),
    sourceReferences: [
      officialSource("issued-edition", "https://www.ifrs.org/content/dam/ifrs/shop/main/2026/epub-issued-a4-one-pager.pdf"),
      officialSource("philippines-jurisdiction-profile", "https://www.ifrs.org/use-around-the-world/use-of-ifrs-standards-by-jurisdiction/view-jurisdiction/philippines/"),
    ],
    sourceReviewedAt: reviewedAt,
    limitations: [
      "This is an international issued-standards reference, not a Philippine local-adoption profile and not a universal statement that every issued standard is effective for every reporting period.",
      "Individual standard effective dates, transition provisions, and local adoption status require source-backed review for each reporting period.",
      "The profile does not implement or attest IFRS compliance.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:GLOBAL-IFRS-AS-2027"),
    code: "GLOBAL-IFRS-AS-2027",
    name: "IFRS Accounting Standards",
    family: "ifrs-accounting-standards",
    requiredAccountingBasisFamily: "IFRS",
    jurisdictionCode: "GLOBAL",
    authority: "International Accounting Standards Board (IASB)",
    edition: "Required 1 January 2027 edition",
    version: 2027,
    adoptionStatus: "international-reference",
    implementationStatus: "metadata-only",
    effectiveDateModel: "standard-specific",
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: false,
    sourceReferences: [
      officialSource("required-issued-edition", "https://www.ifrs.org/issued-standards/list-of-standards/"),
      officialSource("ifrs-18-effective-date", "https://www.ifrs.org/issued-standards/list-of-standards/ifrs-18-presentation-and-disclosure-in-financial-statements/"),
      officialSource("ifrs-19-effective-date", "https://www.ifrs.org/issued-standards/list-of-standards/ifrs-19-subsidiaries-without-public-accountability-disclosures/"),
    ],
    sourceReviewedAt: waveLReviewedAt,
    limitations: [
      "This is an international reference edition, not a Philippine adoption profile. Individual standards, local adoption, transition provisions and effective dates must be resolved separately.",
      "IFRS 18 and IFRS 19 have 1 January 2027 effective dates at the international level; this profile does not establish Philippine adoption or entity eligibility.",
      "No recognition, measurement, presentation, disclosure or eligibility rules are implemented by this metadata profile.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:PH-IPSAS-PAG"),
    code: "PH-IPSAS-PAG",
    name: "IPSAS with Philippine Application Guidance",
    family: "ipsas-with-philippine-application-guidance",
    requiredAccountingBasisFamily: "IPSAS",
    jurisdictionCode: "PH",
    authority: "Commission on Audit (COA), with IPSASB as the international standard setter",
    edition: "IPSAS with applicable Philippine Application Guidance; exact COA/PAG issuance versions required",
    version: 1,
    adoptionStatus: "locally-adopted",
    implementationStatus: "metadata-only",
    effectiveDateModel: "standard-specific",
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: true,
    sourceReferences: [
      officialSource("philippine-adoption-guidance", "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/"),
      officialSource("philippine-ipsas-pag-pronouncement", "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2023-007-august-9-2023/"),
      officialSource("international-ipsas-handbook", "https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements"),
    ],
    sourceReviewedAt: waveLReviewedAt,
    limitations: [
      "IPSAS with Philippine Application Guidance is a public-sector framework and is not interchangeable with corporate PFRS or IFRS.",
      "COA entity class, NGA/LGU or other public-sector scope, each IPSAS/PAG effective date and subsequent COA instructions require source-specific review.",
      "This profile does not implement government accounting treatments, COA account mappings, statutory schedules or compliance assurance.",
    ],
  }),
  createAccountingFrameworkProfile({
    id: createAccountingIdentifier("framework-profile", "framework-profile:PH-CDA-COOP-FRF-2022"),
    code: "PH-CDA-COOP-FRF-2022",
    name: "Philippine Financial Reporting Framework for Cooperatives",
    family: "philippine-cooperative-reporting-framework",
    requiredAccountingBasisFamily: "LOCAL_GAAP",
    jurisdictionCode: "PH",
    authority: "Cooperative Development Authority (CDA)",
    edition: "CDA Memorandum Circular No. 2022-25, as supplemented by MC No. 2023-13",
    version: 1,
    adoptionStatus: "directly-issued",
    implementationStatus: "metadata-only",
    effectiveDateModel: "standard-specific",
    earlyApplicationPermitted: false,
    requiresEligibilityAttestation: true,
    sourceReferences: [
      officialSource("cooperative-reporting-framework", "https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf"),
      officialSource("cooperative-scope-supplement", "https://cda.gov.ph/wp-content/uploads/2023/06/MC-2023-13-NPO.pdf"),
      officialSource("cooperative-chart-of-accounts", "https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-24-NPO.pdf"),
    ],
    sourceReviewedAt: waveLReviewedAt,
    limitations: [
      "The CDA framework is separate from PFRS for SMEs and PFRS for SEs. Cooperative-bank, insurance-cooperative and electric-cooperative scope must be checked against the signed circulars and subsequent CDA/sector instructions.",
      "Member capital, patronage, cooperative funds, presentation and chart mapping are not implemented by this profile.",
      "The catalogue does not determine cooperative registration, legal status or regulatory eligibility.",
    ],
  }),
]);

/** Registry snapshot date for the bundled framework profile catalogue. */
export const ACCOUNTING_FRAMEWORK_PROFILE_CATALOG_REVIEWED_AT = waveLReviewedAt;

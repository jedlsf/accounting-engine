import { createAccountingIdentifier } from "../common/identifiers.js";
import { parseAccountingDate } from "../common/dates.js";
import { createAccountingFrameworkProfile } from "./factory.js";
import type { AccountingFrameworkProfile } from "./types.js";

const reviewedAt = parseAccountingDate("2026-12-30");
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
      officialSource("framework-register", "https://www.pfsrsc.org/government-organization-our-standards"),
      officialSource("terminology-and-adoption-notice", "https://www.pfsrsc.org/fsrsc-updates-its-reference-to-locally-adopted-standards-as-pfrs-accounting-standards-and-pfrs-sustainability-disclosure-standards"),
    ],
    sourceReviewedAt: reviewedAt,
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
]);

/** Registry snapshot date for the bundled Wave B profile catalogue. */
export const ACCOUNTING_FRAMEWORK_PROFILE_CATALOG_REVIEWED_AT = reviewedAt;

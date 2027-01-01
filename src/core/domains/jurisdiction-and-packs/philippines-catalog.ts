import { createAccountingIdentifier } from "../common/identifiers.js";
import { parseAccountingDate } from "../common/dates.js";
import { parseAccountingInstant } from "../common/audit.js";
import { createAuthoritySourceRegistry } from "./authority-sources.js";
import type {
  AuthoritySourceRecord,
  AuthoritySourceRegistry,
  AuthoritySourceVersionReference,
  PhilippineAccountingPackBlueprint,
} from "./framework-governance-types.js";

/** Snapshot date for this bundled discovery and source-reading register. */
export const PHILIPPINES_AUTHORITY_SOURCE_REVIEWED_AT = parseAccountingDate("2027-01-01");
const reviewInstant = parseAccountingInstant("2027-01-01T20:00:00+08:00");
const registryActor = { id: "accounting-engine-source-register", kind: "system" as const };

interface SourceSeed {
  readonly code: string;
  readonly authorityCode: string;
  readonly authorityName: string;
  readonly instrumentKind: string;
  readonly instrumentReference: string;
  readonly title: string;
  readonly authorityHost: string;
  readonly officialUrl: string;
  readonly jurisdictionCode?: string;
  readonly sourceReviewedAt?: string;
  readonly datePosture: AuthoritySourceRecord["datePosture"];
  readonly issueDate?: string;
  readonly publicationDate?: string;
  readonly effectiveFrom?: string;
  readonly effectiveToExclusive?: string;
  readonly sourceAsOfDate?: string;
  readonly keyDates?: readonly {
    readonly label: string;
    readonly date: string;
    readonly meaning: AuthoritySourceRecord["keyDates"][number]["meaning"];
    readonly note?: string;
  }[];
  readonly relationships?: readonly { readonly kind: AuthoritySourceRecord["relationships"][number]["kind"]; readonly targetCode: string }[];
  readonly limitations: readonly string[];
}

function sourceId(code: string): AuthoritySourceRecord["id"] {
  return createAccountingIdentifier("authority-source-record", "authority-source:PH:" + code);
}

const source = (seed: SourceSeed): AuthoritySourceRecord => {
  const id = sourceId(seed.code);
  const reference = {
    system: "official-authority-publication",
    type: seed.instrumentKind,
    identifier: seed.instrumentReference,
    version: "source-register-2027-01-01",
  };
  return {
    id,
    version: 1,
    authorityCode: seed.authorityCode,
    authorityName: seed.authorityName,
    instrumentKind: seed.instrumentKind,
    instrumentReference: seed.instrumentReference,
    title: seed.title,
    jurisdictionCode: seed.jurisdictionCode ?? "PH",
    officialUrl: seed.officialUrl,
    authorityHost: seed.authorityHost,
    datePosture: seed.datePosture,
    ...(seed.issueDate === undefined ? {} : { issueDate: parseAccountingDate(seed.issueDate) }),
    ...(seed.publicationDate === undefined ? {} : { publicationDate: parseAccountingDate(seed.publicationDate) }),
    ...(seed.effectiveFrom === undefined ? {} : { effectiveFrom: parseAccountingDate(seed.effectiveFrom) }),
    ...(seed.effectiveToExclusive === undefined ? {} : { effectiveToExclusive: parseAccountingDate(seed.effectiveToExclusive) }),
    ...(seed.sourceAsOfDate === undefined ? {} : { sourceAsOfDate: parseAccountingDate(seed.sourceAsOfDate) }),
    keyDates: Object.freeze((seed.keyDates ?? []).map((item) => ({
      ...item,
      date: parseAccountingDate(item.date),
    }))),
    // Source reading on this date is not a legal-currentness conclusion.
    currentness: "revalidation-required",
    reviewLevel: "source-reviewed",
    sourceReviewedAt: parseAccountingDate(seed.sourceReviewedAt ?? "2026-12-31"),
    reviewedBy: registryActor,
    relationships: Object.freeze((seed.relationships ?? []).map((relationship) => ({
      kind: relationship.kind,
      target: { id: sourceId(relationship.targetCode), version: 1 },
    }))),
    limitations: Object.freeze([...seed.limitations]),
    audit: {
      createdAt: reviewInstant,
      createdBy: registryActor,
      source: reference,
    },
  };
};

const sourceSeeds: readonly SourceSeed[] = [
  {
    code: "FSRSC-STANDARDS-REGISTER",
    authorityCode: "FSRSC",
    authorityName: "Financial and Sustainability Reporting Standards Council",
    instrumentKind: "official-standard-register",
    instrumentReference: "Our Standards",
    title: "FSRSC official standards and local adoption register",
    authorityHost: "pfsrsc.org",
    officialUrl: "https://www.pfsrsc.org/government-organization-our-standards",
    datePosture: "standard-or-instrument-specific",
    limitations: [
      "The register identifies standards and local adoption materials; individual pronouncements have their own adoption and effective dates.",
      "No standard text or accounting treatment is bundled in this source record.",
    ],
  },
  {
    code: "SEC-MC-22-2026",
    authorityCode: "SEC",
    authorityName: "Securities and Exchange Commission Philippines",
    instrumentKind: "memorandum-circular",
    instrumentReference: "SEC MC No. 22, series of 2026",
    title: "Adoption of PFRSs and PIC Q&As",
    authorityHost: "sec.gov.ph",
    officialUrl: "https://www.sec.gov.ph/wp-content/uploads/2026/07/2026MC_SEC-MC-No.-22-S.-of-2026-Adoption-of-PFRSs-and-PIC-QAs.pdf",
    datePosture: "standard-or-instrument-specific",
    issueDate: "2026-07-22",
    keyDates: [{ label: "Circular dated", date: "2026-07-22", meaning: "issued" }],
    limitations: [
      "Adopts named pronouncements and PIC Q&As; each included pronouncement retains its own effective and transition provisions.",
      "The circular date is not a universal effective date for every adopted standard.",
    ],
  },
  {
    code: "SEC-MC-04-2026",
    authorityCode: "SEC",
    authorityName: "Securities and Exchange Commission Philippines",
    instrumentKind: "memorandum-circular",
    instrumentReference: "SEC MC No. 04, series of 2026",
    title: "Amendments to the application and definition of terms under Revised SRC Rule 68",
    authorityHost: "sec.gov.ph",
    officialUrl: "https://www.sec.gov.ph/wp-content/uploads/2026/01/2026MC_SEC-MC-No.-4-S-of-2026-Amendments-to-the-Application-and-Definition-of-Terms-under-the-Revised-SRC-Rule-68.pdf",
    datePosture: "standard-or-instrument-specific",
    issueDate: "2026-01-20",
    keyDates: [
      { label: "Circular dated", date: "2026-01-20", meaning: "issued" },
      { label: "Specified fiscal-year applicability threshold", date: "2025-12-31", meaning: "other", note: "The circular's audit-threshold change is stated for fiscal years ending on or after this date; this is not a continuous pack effective-from date." },
    ],
    limitations: [
      "The ₱3 million threshold is not a universal audit exemption for all corporations; specified groups and exclusions must be checked against the circular.",
      "This source record does not calculate the threshold, group classification, or audit exemption.",
    ],
  },
  {
    code: "SEC-MC-09-2026",
    authorityCode: "SEC",
    authorityName: "Securities and Exchange Commission Philippines",
    instrumentKind: "memorandum-circular",
    instrumentReference: "SEC MC No. 09, series of 2026",
    title: "Annual Financial Statements and General Information Sheet filing guidance",
    authorityHost: "sec.gov.ph",
    officialUrl: "https://www.sec.gov.ph/mc-2026/sec-mc-no-09-series-of-2026/",
    datePosture: "issue-date-only",
    issueDate: "2026-02-13",
    keyDates: [{ label: "SEC publication date", date: "2026-02-13", meaning: "published" }],
    limitations: [
      "Filing windows, entity class, submission format, and extensions must be checked for the reporting year and current SEC system instructions.",
      "This metadata entry does not file AFS or GIS documents.",
    ],
  },
  {
    code: "SEC-MC-10-2026",
    authorityCode: "SEC",
    authorityName: "Securities and Exchange Commission Philippines",
    instrumentKind: "memorandum-circular",
    instrumentReference: "SEC MC No. 10, series of 2026",
    title: "Guidelines on the compliances of One Person Corporations",
    authorityHost: "sec.gov.ph",
    officialUrl: "https://www.sec.gov.ph/wp-content/uploads/2026/02/2026MC_SEC-MC-No.-10%2C-S.-of-2026-Guidelines-on-the-Compliances-of-One-Person-Corporations-OPCs-2.pdf",
    datePosture: "not-stated",
    limitations: [
      "The source has been located and read; individual OPC compliance duties require current legal and SEC-system review.",
      "OPC status alone is not used as a proxy for accounting-framework or audit eligibility.",
    ],
  },
  {
    code: "CDA-MC-2022-25",
    authorityCode: "CDA",
    authorityName: "Cooperative Development Authority",
    instrumentKind: "memorandum-circular",
    instrumentReference: "CDA MC No. 2022-25",
    title: "Amended Philippine Financial Reporting Framework for Cooperatives",
    authorityHost: "cda.gov.ph",
    officialUrl: "https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf",
    datePosture: "standard-or-instrument-specific",
    relationships: [],
    limitations: [
      "The original circular's stated exclusions were supplemented by CDA MC 2023-13; the original text must not be applied in isolation.",
      "The framework is not treated as a generic PFRS replacement for every cooperative.",
    ],
  },
  {
    code: "CDA-MC-2023-13",
    authorityCode: "CDA",
    authorityName: "Cooperative Development Authority",
    instrumentKind: "memorandum-circular",
    instrumentReference: "CDA MC No. 2023-13",
    title: "Supplemental clarification to the amended cooperative financial reporting framework",
    authorityHost: "cda.gov.ph",
    officialUrl: "https://cda.gov.ph/wp-content/uploads/2023/06/MC-2023-13-NPO.pdf",
    datePosture: "standard-or-instrument-specific",
    relationships: [{ kind: "clarifies", targetCode: "CDA-MC-2022-25" }],
    limitations: [
      "This supplement addresses electric and insurance cooperative application for financial statements beginning with the stated 2022 year-end and succeeding years.",
      "CDA source register and subsequent amendments must be revalidated before determining current cooperative scope.",
    ],
  },
  {
    code: "CDA-MC-2022-24",
    authorityCode: "CDA",
    authorityName: "Cooperative Development Authority",
    instrumentKind: "memorandum-circular",
    instrumentReference: "CDA MC No. 2022-24",
    title: "Revised Standard Chart of Accounts for Cooperatives",
    authorityHost: "cda.gov.ph",
    officialUrl: "https://cda.gov.ph/memorandum-circulars/mc-2022-24-revised-standard-chart-of-accounts-for-cooperatives/",
    datePosture: "standard-or-instrument-specific",
    limitations: [
      "Chart mapping requires the cooperative's exact account catalogue/version and subsequent amendments.",
      "This record does not import a complete chart or certify account mapping.",
    ],
  },
  {
    code: "COA-CIRCULAR-2015-007",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2015-007",
    title: "Government Accounting Manual for National Government Agencies",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2015-007-october-22-2015/",
    datePosture: "issue-date-only",
    issueDate: "2015-10-22",
    limitations: [
      "This is the national-government-agency manual source; local-government requirements are maintained separately.",
      "The circular does not itself implement every later chart, policy, or report amendment.",
    ],
  },
  {
    code: "COA-CIRCULAR-2021-004",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2021-004",
    title: "Renaming of PPSAS to IPSAS with corresponding Philippine Application Guidance",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/",
    datePosture: "issue-date-only",
    issueDate: "2021-07-21",
    limitations: [
      "IPSAS with Philippine Application Guidance is separate from corporate PFRS.",
      "Government entity classification and applicable COA manuals must be determined independently.",
    ],
  },
  {
    code: "COA-CIRCULAR-2020-004",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2020-004",
    title: "Government Accounting Manual for Local Government Units",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2020-004-january-31-2020/",
    datePosture: "issue-date-only",
    issueDate: "2020-01-31",
    limitations: [
      "The local-government manual is kept distinct from the national-government-agency manual.",
      "COA Circular 2021-007 and subsequent instructions affect implementation and must be reviewed for the relevant period.",
    ],
  },
  {
    code: "COA-CIRCULAR-2021-007",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2021-007",
    title: "Implementation guidance concerning the LGU Government Accounting Manual",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-007-september-6-2021/",
    datePosture: "issue-date-only",
    issueDate: "2021-09-06",
    limitations: [
      "This is implementation/deferment context and does not replace the LGU accounting manual.",
      "The specific current COA instructions must be revalidated for each covered LGU and year.",
    ],
  },
  {
    code: "COA-CIRCULAR-2022-002",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2022-002",
    title: "Update to the Revised Chart of Accounts for National Government Agencies",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2022-002-january-24-2022/",
    datePosture: "issue-date-only",
    issueDate: "2022-01-24",
    limitations: [
      "Account mapping is specific to the relevant government entity type and chart edition.",
      "This record does not perform chart conversion or certify COA report conformance.",
    ],
  },
  {
    code: "BSP-CL-2026-002",
    authorityCode: "BSP",
    authorityName: "Bangko Sentral ng Pilipinas",
    instrumentKind: "circular-letter",
    instrumentReference: "BSP CL No. 2026-002",
    title: "Financial Reporting Package and Manual of Accounts for Banks as of 31 December 2025",
    authorityHost: "bsp.gov.ph",
    officialUrl: "https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf",
    datePosture: "source-as-of",
    issueDate: "2026-01-23",
    sourceAsOfDate: "2025-12-31",
    keyDates: [
      { label: "Circular letter dated", date: "2026-01-23", meaning: "issued" },
      { label: "FRP-MoA source reference date", date: "2025-12-31", meaning: "source-as-of", note: "This is the referenced reporting/source date, not a universal effective-from date." },
    ],
    limitations: [
      "The 31 December 2025 date is a source-as-of reference, not a universal FRP effective date.",
      "Bank category, charter, authority, subsidiaries, and current BSP amendments govern schedule applicability.",
    ],
  },
  {
    code: "BSP-FRP-REPORT-FORMATS",
    authorityCode: "BSP",
    authorityName: "Bangko Sentral ng Pilipinas",
    instrumentKind: "official-reporting-register",
    instrumentReference: "FRP Report Formats and Schedules",
    title: "BSP FRP report formats and schedules register",
    authorityHost: "bsp.gov.ph",
    officialUrl: "https://www.bsp.gov.ph/Pages/Regulations/GuidelinesOnTheEstablishmentOfBanks/FRPReportFormatsAndSchedules.aspx",
    datePosture: "source-as-of",
    sourceAsOfDate: "2026-12-31",
    limitations: [
      "The webpage is a register of distinct bank, rural/cooperative bank, trust institution, and trust corporation packages, as amended.",
      "The page's current content must be rechecked before selecting schedules for a specific supervised institution.",
    ],
  },
  {
    code: "BSP-CIRCULAR-644",
    authorityCode: "BSP",
    authorityName: "Bangko Sentral ng Pilipinas",
    instrumentKind: "circular",
    instrumentReference: "BSP Circular No. 644",
    title: "Simplified Financial Reporting Package for qualifying rural and cooperative banks",
    authorityHost: "bsp.gov.ph",
    officialUrl: "https://www.bsp.gov.ph/Regulations/Issuances/2009/c644.pdf",
    datePosture: "issue-date-only",
    issueDate: "2009-02-10",
    limitations: [
      "The simplified package has explicit limits, including foreign-currency-deposit and derivatives conditions; the general FRP applies outside the qualifying scope.",
      "Bank category alone is not enough to infer simplified-FRP eligibility.",
    ],
  },
  {
    code: "IC-CL-2025-04",
    authorityCode: "IC",
    authorityName: "Insurance Commission",
    instrumentKind: "circular-letter",
    instrumentReference: "IC Circular Letter No. 2025-04",
    title: "Application of PFRS 17 in insurers' and professional reinsurers' audited financial statements and IC reportorial requirements",
    authorityHost: "insurance.gov.ph",
    officialUrl: "https://www.insurance.gov.ph/wp-content/uploads/2025/03/IC-Circular-Letter-No.-2025-04_Application-of-Philippine-Financial-Reporting-Standard-17-Insurance-Contracts-in-the-AFS-and-Preparation-of-IC-Reportorial-Requirements.pdf",
    datePosture: "standard-or-instrument-specific",
    keyDates: [
      { label: "Early application permitted from", date: "2025-01-01", meaning: "early-application-from" },
      { label: "Ordinary PFRS 17 application begins", date: "2027-01-01", meaning: "effective-from" },
    ],
    limitations: [
      "The IC web listing and circular PDF show different March 2025 date details; this record avoids choosing one issue date without resolving the discrepancy.",
      "This is scoped to insurers and professional reinsurers; it supersedes the earlier circular letters identified in the instrument.",
      "PFRS 17 calculations and IC reporting schedules are not implemented by this metadata entry.",
    ],
  },
  {
    code: "IC-CL-2025-05",
    authorityCode: "IC",
    authorityName: "Insurance Commission",
    instrumentKind: "circular-letter",
    instrumentReference: "IC Circular Letter No. 2025-05",
    title: "PFRS 17 audited financial statements and IC reportorial requirements for HMOs",
    authorityHost: "insurance.gov.ph",
    officialUrl: "https://site.insurance.gov.ph/circular-letter-no-2025-05-application-of-philippine-financial-reporting-standard-17-insurance-contracts-pfrs-17-in-the-audited-financial-statements-afs-and-preparation-of-ic-reportorial-requir/",
    datePosture: "conflicting-publication-metadata",
    limitations: [
      "The HMO circular is kept distinct from the insurer/professional-reinsurer circular.",
      "Publication-date details must be reconciled against the official signed instrument before encoding date-dependent behavior.",
    ],
  },
  {
    code: "BIR-RR-07-2024",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-regulation",
    instrumentReference: "BIR RR No. 7-2024",
    title: "Books of accounts, invoicing, and electronic recordkeeping requirements",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/BIR/pdf/RR%20No.%207-%202024.pdf",
    datePosture: "standard-or-instrument-specific",
    issueDate: "2024-04-11",
    limitations: [
      "Record-retention periods are linked to filing dates and can be affected by pending cases and other legal duties; do not apply a simplistic universal deletion date.",
      "Tax classification, invoicing obligations, system registration, and tax filing remain external to Accounting Engine.",
    ],
  },
  {
    code: "BIR-RMO-09-2021",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-memorandum-order",
    instrumentReference: "BIR RMO No. 9-2021",
    title: "Procedures and policies for Computerized Accounting Systems and Computerized Books of Accounts",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/local/pdf/RMO%20No.%209-2021.pdf",
    datePosture: "issue-date-only",
    issueDate: "2021-02-01",
    limitations: [
      "The order is a process source, not proof that a particular taxpayer has obtained an approval or permit.",
      "CAS/CBA requirements must be checked against later BIR circulars and the taxpayer's actual system configuration.",
    ],
  },
  {
    code: "BIR-RMC-65-2025",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-memorandum-circular",
    instrumentReference: "BIR RMC No. 65-2025",
    title: "Books of accounts registration guidance for manual, loose-leaf, and computerized books",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%2065-2025%20Digest.pdf",
    datePosture: "issue-date-only",
    issueDate: "2025-07-02",
    limitations: [
      "This is recordkeeping/process guidance; it does not establish taxpayer registration, PTU, or accreditation status.",
      "Actual books method and taxpayer facts must be supplied by the consuming application.",
    ],
  },
  {
    code: "BIR-RMC-98-2026",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-memorandum-circular",
    instrumentReference: "BIR RMC No. 98-2026",
    title: "Guidance on covered taxpayers and electronic invoicing",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%2098-2026%20Digest.pdf",
    datePosture: "standard-or-instrument-specific",
    limitations: [
      "The covered taxpayer groups and electronic sales-reporting requirements must be represented separately; do not infer them from a single taxpayer-size label.",
      "The exact issuance date and amendments should be refreshed from the official BIR index before rule activation.",
    ],
  },
  {
    code: "BIR-RMO-34-2026",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-memorandum-order",
    instrumentReference: "BIR RMO No. 34-2026",
    title: "Policies and procedures for the electronic invoicing system / PTI",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/BIR/pdf/RMO%20No.%2034-2026_redacted_compressed_compressed.pdf",
    datePosture: "conflicting-publication-metadata",
    keyDates: [
      { label: "Date shown on PDF document stamp", date: "2026-12-09", meaning: "issued" },
      { label: "Date shown in BIR 2026 RMO index", date: "2026-12-21", meaning: "published" },
    ],
    limitations: [
      "The PDF document stamp and the BIR online index show different dates; preserve the discrepancy pending source-owner confirmation.",
      "This record does not determine PTI eligibility or connect to BIR services.",
    ],
  },
  {
    code: "BIR-RMC-123-2026",
    authorityCode: "BIR",
    authorityName: "Bureau of Internal Revenue",
    instrumentKind: "revenue-memorandum-circular",
    instrumentReference: "BIR RMC No. 123-2026",
    title: "Extension of the specified electronic-invoice compliance period",
    authorityHost: "bir-cdn.bir.gov.ph",
    officialUrl: "https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%20123-2026-redacted.pdf",
    datePosture: "standard-or-instrument-specific",
    keyDates: [
      { label: "Specified extended compliance deadline", date: "2027-04-30", meaning: "transition-deadline" },
      { label: "Issuance begins for the specified covered taxpayers", date: "2027-05-01", meaning: "issuance-start" },
    ],
    limitations: [
      "The extension applies to specified taxpayers covered by the referenced 2025 regulations; pilot taxpayers already covered by RR 8-2022 remain a separate population.",
      "The date extension is not a general delay of all BIR invoicing, books, or tax-filing obligations.",
    ],
  },
  {
    code: "FSRSC-PRONOUNCEMENTS-2027",
    authorityCode: "FSRSC",
    authorityName: "Financial and Sustainability Reporting Standards Council",
    instrumentKind: "official-standards-register-snapshot",
    instrumentReference: "FSRSC new pronouncements and effective-date listing as viewed 2027-01-01",
    title: "FSRSC local adoption and effective-date information for 2027 reporting periods",
    authorityHost: "pfsrsc.org",
    officialUrl: "https://www.pfsrsc.org/government-organization-our-standards",
    datePosture: "source-as-of",
    sourceAsOfDate: "2027-01-01",
    sourceReviewedAt: "2027-01-01",
    keyDates: [
      { label: "Amendments to PAS 21: Translation to a Hyperinflationary Presentation Currency", date: "2027-01-01", meaning: "effective-from" },
      { label: "PFRS 19: Subsidiaries without Public Accountability: Disclosures", date: "2027-01-01", meaning: "effective-from" },
      { label: "PFRS for SMEs Accounting Standard (Third Edition)", date: "2027-01-01", meaning: "effective-from" },
      { label: "Amendment to PFRS 17: Date of Initial Application", date: "2027-01-01", meaning: "effective-from" },
    ],
    limitations: [
      "The FSRSC page lists local adoption and effective-date information; each pronouncement still has its own scope, transition and application provisions.",
      "This dated page snapshot is not a substitute for the signed adoption instrument or a complete effective-date analysis for a reporting period.",
      "No standards text or accounting treatment is bundled in this source record.",
    ],
  },
  {
    code: "IFRS-ISSUED-2027",
    authorityCode: "IASB",
    authorityName: "International Accounting Standards Board",
    instrumentKind: "issued-standards-edition",
    instrumentReference: "IFRS Accounting Standards required 1 January 2027 edition",
    title: "International IFRS Accounting Standards edition required from 1 January 2027",
    authorityHost: "ifrs.org",
    officialUrl: "https://www.ifrs.org/issued-standards/list-of-standards/",
    jurisdictionCode: "GLOBAL",
    datePosture: "source-as-of",
    sourceAsOfDate: "2027-01-01",
    sourceReviewedAt: "2027-01-01",
    keyDates: [
      { label: "IFRS 18 effective for annual reporting periods beginning on or after", date: "2027-01-01", meaning: "effective-from" },
      { label: "IFRS 19 effective for annual reporting periods beginning on or after", date: "2027-01-01", meaning: "effective-from" },
    ],
    limitations: [
      "International issue/effective dates do not establish Philippine local adoption, entity eligibility or regulator-specific relief.",
      "Individual standards and transition provisions must be reviewed against the authorized edition for each reporting period.",
    ],
  },
  {
    code: "IPSASB-HANDBOOK-2026",
    authorityCode: "IPSASB",
    authorityName: "International Public Sector Accounting Standards Board",
    instrumentKind: "standards-handbook",
    instrumentReference: "2026 Handbook of IPSASB Pronouncements",
    title: "2026 Handbook of International Public Sector Accounting Standards Board Pronouncements",
    authorityHost: "ipsasb.org",
    officialUrl: "https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements",
    jurisdictionCode: "GLOBAL",
    datePosture: "source-as-of",
    sourceAsOfDate: "2026-01-31",
    sourceReviewedAt: "2027-01-01",
    limitations: [
      "The handbook states that it contains pronouncements published as of 31 January 2026; later IPSASB pronouncements and effective dates require separate review.",
      "This is an international standards source, not Philippine Application Guidance or a determination of Philippine public-sector applicability.",
    ],
  },
  {
    code: "COA-CIRCULAR-2023-007",
    authorityCode: "COA",
    authorityName: "Commission on Audit",
    instrumentKind: "circular",
    instrumentReference: "COA Circular No. 2023-007",
    title: "Implementation of IPSAS 18 Segment Reporting and corresponding Philippine Application Guidance",
    authorityHost: "coa.gov.ph",
    officialUrl: "https://www.coa.gov.ph/wpfd_file/coa-circular-no-2023-007-august-9-2023/",
    datePosture: "issue-date-only",
    issueDate: "2023-08-09",
    sourceReviewedAt: "2027-01-01",
    limitations: [
      "This is one standard-specific Philippine Application Guidance issuance and does not represent the complete IPSAS/PAG catalogue.",
      "Its applicability, subsequent amendments and related COA reporting instructions require public-sector and period-specific review.",
    ],
  },
  {
    code: "SEC-FRB-04-2026",
    authorityCode: "SEC",
    authorityName: "Securities and Exchange Commission Philippines",
    instrumentKind: "financial-reporting-bulletin",
    instrumentReference: "Updated Financial Reporting Bulletin No. 4 pursuant to SEC MC No. 4, series of 2026",
    title: "SEC notice updating Financial Reporting Bulletin No. 4 on companies not covered under Revised SRC Rule 68",
    authorityHost: "sec.gov.ph",
    officialUrl: "https://www.sec.gov.ph/wp-content/uploads/2026/01/2026NOTICE_FRB-Audit-Threshold.pdf",
    datePosture: "issue-date-only",
    issueDate: "2026-01-20",
    sourceReviewedAt: "2027-01-01",
    limitations: [
      "The notice must be read with SEC MC No. 4, series of 2026, the Revised SRC Rule 68 and the specified entity-group exclusions.",
      "The ₱3 million threshold is not applied as a universal audit exemption; this record does not classify entities or determine filing requirements.",
    ],
  },

];

const recordIds = new Set(sourceSeeds.map((seed) => seed.code));
for (const seed of sourceSeeds) {
  for (const relation of seed.relationships ?? []) {
    if (!recordIds.has(relation.targetCode)) {
      throw new Error("Unknown authority-source relationship target: " + relation.targetCode);
    }
  }
}

/** Philippine and international source-discovery registry snapshot reviewed on 1 January 2027. Bundled source currentness remains unasserted pending separate revalidation. */
export const PHILIPPINES_AUTHORITY_SOURCE_REGISTRY: AuthoritySourceRegistry = createAuthoritySourceRegistry({
  id: createAccountingIdentifier("authority-source-registry", "authority-source-registry:PH:2026-12-31"),
  version: 2,
  reviewedAt: PHILIPPINES_AUTHORITY_SOURCE_REVIEWED_AT,
  records: Object.freeze(sourceSeeds.map(source)),
  audit: {
    createdAt: reviewInstant,
    createdBy: registryActor,
    source: {
      system: "ph-authority-source-register",
      type: "registry-snapshot",
      identifier: "PH-2027-01-01",
      version: "2",
    },
  },
});

function sourceRef(code: string): AuthoritySourceVersionReference {
  return Object.freeze({ id: sourceId(code), version: 1 });
}

function blueprint(input: Omit<PhilippineAccountingPackBlueprint, "jurisdictionCode" | "packVersion" | "implementationStatus">): PhilippineAccountingPackBlueprint {
  return Object.freeze({
    ...input,
    jurisdictionCode: "PH",
    packVersion: 1,
    implementationStatus: "metadata-only",
    sourceRecords: Object.freeze([...input.sourceRecords]),
    conformanceScenarios: Object.freeze([...input.conformanceScenarios]),
    limitations: Object.freeze([...input.limitations]),
  });
}

/**
 * Philippine pack discovery blueprints. They are deliberately not registered as
 * selectable legal packs: source review, entity eligibility, exact effective dates,
 * and qualified rule approval must occur before an application publishes executable
 * AccountingPackManifest and PackApplicabilityRuleSet versions.
 */
export const PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS: readonly PhilippineAccountingPackBlueprint[] = Object.freeze([
  blueprint({
    code: "PH-PFRS-AS",
    name: "Philippine PFRS Accounting Standards",
    kind: "accounting-framework",
    sourceRecords: [sourceRef("FSRSC-STANDARDS-REGISTER"), sourceRef("FSRSC-PRONOUNCEMENTS-2027"), sourceRef("SEC-MC-22-2026")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-framework-selection",
    conformanceScenarios: ["local-pronouncement-adoption", "individual-standard-effective-date", "transition-and-relief-boundary"],
    limitations: ["No recognition, measurement, presentation, or disclosure rules are implemented by this catalogue entry.", "Individual pronouncement editions and local adoption dates must be resolved exactly."],
  }),
  blueprint({
    code: "PH-PFRS-SMES-3E",
    name: "Philippine PFRS for SMEs Third Edition",
    kind: "local-adoption",
    sourceRecords: [sourceRef("FSRSC-STANDARDS-REGISTER")],
    effectiveDatePosture: "explicit-window",
    applicabilityPosture: "requires-entity-eligibility-review",
    conformanceScenarios: ["ordinary-effective-date", "permitted-early-application", "eligibility-evidence", "transition-relief"],
    limitations: ["Ordinary annual-period start is 1 January 2027; earlier application is permitted by the adoption source.", "The engine does not determine SME eligibility or calculate transition adjustments."],
  }),
  blueprint({
    code: "PH-PFRS-SE",
    name: "Philippine PFRS for Small Entities",
    kind: "local-adoption",
    sourceRecords: [sourceRef("FSRSC-STANDARDS-REGISTER")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-entity-eligibility-review",
    conformanceScenarios: ["small-entity-eligibility", "framework-family-separation", "effective-date-boundary"],
    limitations: ["PFRS for Small Entities is distinct from PFRS for SMEs.", "Eligibility depends on current SEC rules and entity facts; no threshold is calculated here."],
  }),
  blueprint({
    code: "PH-SEC-SRC68-AUDIT",
    name: "SEC Revised SRC Rule 68 audit scope",
    kind: "reporting-export",
    sourceRecords: [sourceRef("SEC-MC-04-2026")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["fiscal-year-effective-date", "group-exclusion-handling", "threshold-input-provenance"],
    limitations: ["The ₱3 million adjustment has exclusions and is not a universal corporate audit exemption.", "The SDK does not determine SEC group classification or issue an audit exemption opinion."],
  }),
  blueprint({
    code: "PH-SEC-AFS-GIS",
    name: "SEC Annual Financial Statements and General Information Sheet filing",
    kind: "reporting-export",
    sourceRecords: [sourceRef("SEC-MC-09-2026"), sourceRef("SEC-MC-22-2026")],
    effectiveDatePosture: "issue-date-only",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["entity-filing-class", "reporting-period-filing-window", "required-form-version"],
    limitations: ["No SEC filing client, eFAST submission, or filing acceptance check is included.", "Annual deadlines and forms must be revalidated against the official system for each filing period."],
  }),
  blueprint({
    code: "PH-SEC-OPC-COMPLIANCE",
    name: "SEC One Person Corporation compliance overlay",
    kind: "reporting-export",
    sourceRecords: [sourceRef("SEC-MC-10-2026")],
    effectiveDatePosture: "unresolved",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["OPC-entity-class", "OPC-reporting-requirements", "source-amendment-check"],
    limitations: ["OPC legal form does not by itself determine accounting framework or audit eligibility.", "Current circular date, amendments, and detailed applicability must be revalidated before rules are authored."],
  }),
  blueprint({
    code: "PH-CDA-COOP-FRAMEWORK",
    name: "Philippine Financial Reporting Framework for Cooperatives",
    kind: "accounting-framework",
    sourceRecords: [sourceRef("CDA-MC-2022-25"), sourceRef("CDA-MC-2023-13"), sourceRef("CDA-MC-2022-24")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-entity-eligibility-review",
    conformanceScenarios: ["cooperative-classification", "MC-2023-13-supplement", "chart-version-mapping"],
    limitations: ["MC 2023-13 supplements the original scope; the 2022-25 exclusions must not be applied without the supplement.", "Cooperative banks, insurance/electric cooperatives, and other specialist classes require exact current CDA/PFRS scope review."],
  }),
  blueprint({
    code: "PH-COA-IPSAS-PAG",
    name: "IPSAS with Philippine Application Guidance",
    kind: "accounting-framework",
    sourceRecords: [sourceRef("COA-CIRCULAR-2021-004"), sourceRef("COA-CIRCULAR-2023-007"), sourceRef("IPSASB-HANDBOOK-2026")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-public-sector-scope-review",
    conformanceScenarios: ["public-sector-entity-class", "PAG-version-selection", "standard-effective-date"],
    limitations: ["IPSAS/PAG is not corporate PFRS.", "A source-specific public-sector applicability review and qualified accounting policy review are required."],
  }),
  blueprint({
    code: "PH-COA-NGA-GAM",
    name: "COA Government Accounting Manual for National Government Agencies",
    kind: "reporting-export",
    sourceRecords: [sourceRef("COA-CIRCULAR-2015-007"), sourceRef("COA-CIRCULAR-2022-002")],
    effectiveDatePosture: "issue-date-only",
    applicabilityPosture: "requires-public-sector-scope-review",
    conformanceScenarios: ["NGA-entity-scope", "chart-version", "government-report-format"],
    limitations: ["National-government-agency support is kept distinct from LGU accounting.", "Appropriations, allotments, obligations, disbursements, and current COA manual amendments are not implemented here."],
  }),
  blueprint({
    code: "PH-COA-LGU-GAM",
    name: "COA Government Accounting Manual for Local Government Units",
    kind: "reporting-export",
    sourceRecords: [sourceRef("COA-CIRCULAR-2020-004"), sourceRef("COA-CIRCULAR-2021-007")],
    effectiveDatePosture: "issue-date-only",
    applicabilityPosture: "requires-public-sector-scope-review",
    conformanceScenarios: ["LGU-classification", "implementation-deferment", "LGU-chart-and-reports"],
    limitations: ["LGU coverage is distinct from NGA coverage.", "Implementation deferments and subsequent COA guidance require period-specific review."],
  }),
  blueprint({
    code: "PH-BSP-BANK-FRP",
    name: "BSP Financial Reporting Package for Banks",
    kind: "regulatory-prudential",
    sourceRecords: [sourceRef("BSP-CL-2026-002"), sourceRef("BSP-FRP-REPORT-FORMATS")],
    effectiveDatePosture: "source-as-of",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["bank-charter-and-supervision", "FRP-MoA-as-of-date", "schedule-amendment-version"],
    limitations: ["BSP CL 2026-002 references the FRP-MoA as of 31 December 2025; this is not a universal effective-from date.", "No prudential calculation, report schedule, or BSP submission is implemented."],
  }),
  blueprint({
    code: "PH-BSP-RB-COOP-FRP",
    name: "BSP simplified FRP for qualifying rural and cooperative banks",
    kind: "regulatory-prudential",
    sourceRecords: [sourceRef("BSP-CIRCULAR-644"), sourceRef("BSP-FRP-REPORT-FORMATS")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["rural-or-cooperative-bank-class", "FCDU-authority-exclusion", "derivatives-exclusion"],
    limitations: ["Simplified FRP is restricted to qualifying rural/cooperative banks without specified FCDU/derivatives activity.", "A cooperative bank does not qualify merely because it is a cooperative."],
  }),
  blueprint({
    code: "PH-IC-INSURER-PFRS17",
    name: "IC PFRS 17 requirements for insurers and professional reinsurers",
    kind: "regulatory-prudential",
    sourceRecords: [sourceRef("IC-CL-2025-04")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["insurer-or-professional-reinsurer-class", "PFRS-17-ordinary-effective-date", "early-adoption-window", "IC-reportorial-requirements"],
    limitations: ["Ordinary adoption begins 1 January 2027 and earlier adoption is permitted from 1 January 2025, subject to the signed circular.", "No PFRS 17 measurement engine or IC filing integration is included."],
  }),
  blueprint({
    code: "PH-IC-HMO-PFRS17",
    name: "IC PFRS 17 requirements for HMOs",
    kind: "regulatory-prudential",
    sourceRecords: [sourceRef("IC-CL-2025-05")],
    effectiveDatePosture: "conflicting-publication-metadata",
    applicabilityPosture: "requires-regulator-scope-review",
    conformanceScenarios: ["HMO-class-separation", "PFRS-17-date-review", "IC-reportorial-schedules"],
    limitations: ["HMO scope is intentionally separate from insurer/professional-reinsurer scope.", "Publication-date metadata must be reconciled against the signed instrument before rules are activated."],
  }),
  blueprint({
    code: "PH-BIR-BOOKS-RECORDKEEPING",
    name: "BIR books of accounts and electronic recordkeeping",
    kind: "recordkeeping",
    sourceRecords: [sourceRef("BIR-RR-07-2024"), sourceRef("BIR-RMC-65-2025")],
    effectiveDatePosture: "standard-or-instrument-specific",
    applicabilityPosture: "requires-taxpayer-scope-review",
    conformanceScenarios: ["books-method-selection", "retention-period-calculation", "pending-case-retention"],
    limitations: ["Retention rules depend on filing dates and may extend for pending cases or other obligations; no automatic deletion date is calculated.", "Tax Engine remains responsible for tax classifications, calculations, and filings."],
  }),
  blueprint({
    code: "PH-BIR-CAS-CBA",
    name: "BIR computerized accounting systems and books of accounts process",
    kind: "recordkeeping",
    sourceRecords: [sourceRef("BIR-RMO-09-2021"), sourceRef("BIR-RMC-65-2025")],
    effectiveDatePosture: "issue-date-only",
    applicabilityPosture: "requires-taxpayer-scope-review",
    conformanceScenarios: ["CAS-or-CBA-system-class", "pre-use-authority-evidence", "system-change-review"],
    limitations: ["The SDK cannot assert a taxpayer's registration, PTU, approval, or BIR accreditation.", "Current process circulars and taxpayer facts must be revalidated."],
  }),
  blueprint({
    code: "PH-BIR-EINVOICE",
    name: "BIR electronic invoicing and PTI requirements",
    kind: "recordkeeping",
    sourceRecords: [sourceRef("BIR-RMC-98-2026"), sourceRef("BIR-RMO-34-2026"), sourceRef("BIR-RMC-123-2026")],
    effectiveDatePosture: "conflicting-publication-metadata",
    applicabilityPosture: "requires-taxpayer-scope-review",
    conformanceScenarios: ["taxpayer-category-selection", "RR-26-2025-extension-window", "RR-8-2022-pilot-separation", "PTI-process-evidence"],
    limitations: ["RMC 123-2026 extends the specified covered-taxpayer deadline to 30 April 2027 with issuance beginning 1 May 2027; RR 8-2022 pilot taxpayers remain a separate population.", "RMO 34-2026 PDF stamp (9 December 2026) and BIR index date (21 December 2026) differ; resolve before date-dependent rules are activated.", "No BIR invoice issuance, PTI integration, e-sales reporting, or tax filing is implemented."],
  }),
]);

/** Returns the exact source-record ID for a published catalogue code. */
export function getPhilippineAuthoritySourceReference(code: string): AuthoritySourceVersionReference | undefined {
  const record = PHILIPPINES_AUTHORITY_SOURCE_REGISTRY.records.find((item) => item.id === sourceId(code));
  return record === undefined ? undefined : Object.freeze({ id: record.id, version: record.version });
}

/** Data-only pack catalogue; none of these entries is a selectable or compliance-certified pack. */
export const PHILIPPINES_ACCOUNTING_PACK_CATALOGUE = PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS;

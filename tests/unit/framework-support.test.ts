import { describe, expect, it } from "vitest";
import {
  ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
  AccountingFrameworkResolutionError,
  AccountingFrameworkValidationError,
  createAccountingFrameworkProfile,
  parseAccountingDate,
  resolveAccountingFrameworkProfile,
} from "../../src/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";
import type { AccountingFrameworkProfile } from "../../src/index.js";

const eligibilityEvidence = {
  system: "entity-applicability-review",
  type: "signed-eligibility-determination",
  identifier: "eligibility-review-2026-001",
};
const standardDateEvidence = {
  system: "accounting-professional-review",
  type: "standard-effective-date-review",
  identifier: "standard-date-review-2026-001",
};

function profile(code: string): AccountingFrameworkProfile {
  const match = ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.find((item) => item.code === code);
  if (match === undefined) throw new Error("Missing expected framework profile: " + code);
  return match;
}

function queryFor(
  code: string,
  start: string,
  end: string,
  overrides: Partial<Parameters<typeof resolveAccountingFrameworkProfile>[1]> = {},
) {
  const { context } = phase3Fixture({
    id: "period:framework-test",
    start,
    end,
    date: start,
  });
  const selected = profile(code);
  return {
    profileId: selected.id,
    profileVersion: selected.version,
    accountingBasis: context.accountingBasis,
    entityJurisdictionCode: context.entity.jurisdictionCode,
    reportingPeriodStartDate: parseAccountingDate(start),
    reportingPeriodEndDateExclusive: parseAccountingDate(end),
    ...overrides,
  };
}

describe("Framework Support", () => {
  it("publishes distinct Philippine PFRS families and a separate global IFRS reference", () => {
    expect(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.map((item) => item.code)).toEqual([
      "PH-PFRS-AS",
      "PH-PFRS-SMES-3E",
      "PH-PFRS-SE",
      "GLOBAL-IFRS-AS-2026",
      "GLOBAL-IFRS-AS-2027",
      "PH-IPSAS-PAG",
      "PH-CDA-COOP-FRF-2022",
    ]);
    expect(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.every((item) => item.implementationStatus === "metadata-only")).toBe(true);
    expect(profile("PH-PFRS-AS").jurisdictionCode).toBe("PH");
    expect(profile("GLOBAL-IFRS-AS-2026").jurisdictionCode).toBe("GLOBAL");
    expect(profile("GLOBAL-IFRS-AS-2026").adoptionStatus).toBe("international-reference");
    expect(profile("GLOBAL-IFRS-AS-2027").jurisdictionCode).toBe("GLOBAL");
    expect(profile("GLOBAL-IFRS-AS-2027").adoptionStatus).toBe("international-reference");
    expect(profile("PH-IPSAS-PAG").jurisdictionCode).toBe("PH");
    expect(profile("PH-CDA-COOP-FRF-2022").jurisdictionCode).toBe("PH");
  });

  it("selects the PFRS for SMEs Third Edition at its ordinary effective date", () => {
    const selection = resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SMES-3E", "2027-01-01", "2028-01-01", {
        eligibilityAttestation: eligibilityEvidence,
      }),
    );
    expect(selection.profile.edition).toBe("Third Edition");
    expect(selection.applicationMode).toBe("ordinary");
    expect(selection.reportingPeriodStartDate).toBe("2027-01-01");
    expect(selection.reportingPeriodEndDateExclusive).toBe("2028-01-01");
  });

  it("requires an explicit early-application election before the SME Third Edition effective date", () => {
    expect(() => resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SMES-3E", "2026-01-01", "2027-01-01", {
        eligibilityAttestation: eligibilityEvidence,
      }),
    )).toThrow(AccountingFrameworkValidationError);

    const early = resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SMES-3E", "2026-01-01", "2027-01-01", {
        earlyApplicationElected: true,
        eligibilityAttestation: eligibilityEvidence,
      }),
    );
    expect(early.applicationMode).toBe("early-application");
  });

  it("requires source-backed evidence for small-entity applicability", () => {
    expect(() => resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SE", "2026-01-01", "2027-01-01"),
    )).toThrow(AccountingFrameworkValidationError);
  });

  it("requires standard-specific effective-date review for PFRS and global IFRS", () => {
    expect(() => resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-AS", "2026-01-01", "2027-01-01"),
    )).toThrow(AccountingFrameworkValidationError);

    const pfrs = resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-AS", "2026-01-01", "2027-01-01", {
        standardDateAttestation: standardDateEvidence,
      }),
    );
    expect(pfrs.applicationMode).toBe("standard-date-attested");

    const originalBasis = queryFor("PH-PFRS-AS", "2026-01-01", "2027-01-01").accountingBasis;
    const { jurisdictionCode: originalJurisdiction, ...globalBasis } = originalBasis;
    void originalJurisdiction;
    const ifrs = resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("GLOBAL-IFRS-AS-2026", "2026-01-01", "2027-01-01", {
        accountingBasis: {
          ...globalBasis,
          family: "IFRS",
        },
        standardDateAttestation: standardDateEvidence,
      }),
    );
    expect(ifrs.profile.jurisdictionCode).toBe("GLOBAL");
  });

  it("rejects a profile version that is not registered instead of falling back to the latest", () => {
    const query = queryFor("PH-PFRS-SE", "2026-01-01", "2027-01-01", {
      eligibilityAttestation: eligibilityEvidence,
      profileVersion: 2,
    });
    expect(() => resolveAccountingFrameworkProfile(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG, query))
      .toThrow(AccountingFrameworkResolutionError);
  });

  it("keeps selected profile and basis versions immutable for historical report reproduction", () => {
    const selectedV1 = profile("PH-PFRS-SMES-3E");
    const oldSelection = resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SMES-3E", "2027-01-01", "2028-01-01", {
        eligibilityAttestation: eligibilityEvidence,
      }),
    );
    const revisedV4 = createAccountingFrameworkProfile({
      ...selectedV1,
      edition: "Third Edition — revised adoption metadata",
      version: 4,
    });

    expect(revisedV4.version).toBe(4);
    expect(oldSelection.profile.version).toBe(3);
    expect(oldSelection.profile.edition).toBe("Third Edition");
    expect(oldSelection.accountingBasis.version).toBe(1);
    expect(Object.isFrozen(oldSelection)).toBe(true);
    expect(Object.isFrozen(oldSelection.profile)).toBe(true);
    expect(Object.isFrozen(oldSelection.accountingBasis)).toBe(true);
  });

  it("treats the profile effective-to date as exclusive", () => {
    const selected = profile("PH-PFRS-SE");
    const expired = createAccountingFrameworkProfile({
      ...selected,
      effectiveToExclusive: parseAccountingDate("2026-01-01"),
    });
    const query = queryFor("PH-PFRS-SE", "2026-01-01", "2027-01-01", {
      eligibilityAttestation: eligibilityEvidence,
    });
    expect(() => resolveAccountingFrameworkProfile([expired], query))
      .toThrow(AccountingFrameworkValidationError);
  });

  it("rejects profile dates and entity jurisdictions that are inconsistent", () => {
    expect(() => resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      queryFor("PH-PFRS-SE", "2026-01-01", "2027-01-01", {
        entityJurisdictionCode: "US",
        eligibilityAttestation: eligibilityEvidence,
      }),
    )).toThrow(AccountingFrameworkValidationError);

    const invalidPeriodQuery = queryFor("PH-PFRS-SE", "2026-01-01", "2027-01-01", {
      eligibilityAttestation: eligibilityEvidence,
      reportingPeriodEndDateExclusive: parseAccountingDate("2026-01-01"),
    });
    expect(() => resolveAccountingFrameworkProfile(
      ACCOUNTING_FRAMEWORK_PROFILE_CATALOG,
      invalidPeriodQuery,
    )).toThrow(AccountingFrameworkValidationError);
  });
  it("resolves a new framework family through its explicit Accounting Basis family", () => {
    const original = profile("PH-PFRS-AS");
    const custom = createAccountingFrameworkProfile({
      ...original,
      code: "US-US-GAAP",
      name: "US Generally Accepted Accounting Principles",
      family: "us-gaap",
      requiredAccountingBasisFamily: "US_GAAP",
      jurisdictionCode: "US",
      authority: "Financial Accounting Standards Board",
      edition: "Accounting Standards Codification",
      adoptionStatus: "domestic-standard",
      effectiveDateModel: "profile-window",
      effectiveFrom: parseAccountingDate("2025-01-01"),
      earlyApplicationPermitted: false,
      requiresEligibilityAttestation: false,
    });
    const baseQuery = queryFor("PH-PFRS-AS", "2027-01-01", "2028-01-01");
    const selection = resolveAccountingFrameworkProfile([custom], {
      ...baseQuery,
      profileId: custom.id,
      profileVersion: custom.version,
      entityJurisdictionCode: "US",
      accountingBasis: {
        ...baseQuery.accountingBasis,
        family: "US_GAAP",
        jurisdictionCode: "US",
      },
    });

    expect(selection.profile.family).toBe("us-gaap");
    expect(selection.accountingBasis.family).toBe("US_GAAP");
  });

});
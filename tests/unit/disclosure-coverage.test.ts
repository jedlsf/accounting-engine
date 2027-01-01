import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import { DisclosureValidationError } from "../../src/core/domains/notes-and-disclosures/errors.js";
import {
  assessDisclosureCoverage,
  validateDisclosureCoverageAssessmentInput,
} from "../../src/core/domains/notes-and-disclosures/requirements.js";
import type {
  DisclosureAssembly,
  DisclosureCoverageAssessmentInput,
  DisclosureRequirementSet,
} from "../../src/core/domains/notes-and-disclosures/index.js";

const profileId = createAccountingIdentifier("framework-profile", "profile:pfrs:full");
const basisId = createAccountingIdentifier("basis", "basis:pfrs:v1");
const asOfDate = parseAccountingDate("2026-12-31");
const source = {
  system: "authoritative-source-register",
  type: "requirement",
  identifier: "PFRS-note-requirement-1",
  version: "2026-edition",
};

function assembly(withNote = true): DisclosureAssembly {
  return {
    id: createAccountingIdentifier("disclosure-assembly", "assembly:2026"),
    version: 1,
    status: "assembled",
    coverageAssessment: "not-assessed",
    report: {
      mappingSetId: createAccountingIdentifier("financial-statement-mapping", "mapping:2026"),
      mappingSetVersion: 3,
      selectedColumnIndex: 0,
      columnLabel: "FY2026",
      frameworkSelection: {
        profile: { id: profileId, version: 1 },
        accountingBasis: { id: basisId, version: 1 },
        entityJurisdictionCode: "PH",
      },
      trialBalanceSource: {
        asOfDate,
      },
    },
    notes: withNote ? [{
      metadata: { number: "1" },
      sections: [{ kind: "externally-supplied" }],
    }] : [],
  } as unknown as DisclosureAssembly;
}

function requirementSet(): DisclosureRequirementSet {
  return {
    id: createAccountingIdentifier("disclosure-requirement-set", "requirement-set:pfrs:full:v1"),
    version: 1,
    frameworkProfile: { id: profileId, version: 1 },
    accountingBasis: { id: basisId, version: 1 },
    jurisdictionCode: "PH",
    entityClassCode: "domestic-corporation",
    effectiveFrom: parseAccountingDate("2026-01-01"),
    effectiveToExclusive: parseAccountingDate("2027-01-01"),
    authoritySource: source,
    sourceRevision: "pfrs-catalogue-revision-2026-01",
    reviewedBy: { id: "accounting-professional", kind: "user" },
    reviewedAt: parseAccountingInstant("2026-12-20T10:00:00+08:00"),
    requirements: [{
      id: createAccountingIdentifier("disclosure-requirement", "pfrs:note:1"),
      code: "NOTE-1",
      title: "Related party information",
      noteNumber: "1",
      required: true,
      requiredSectionKinds: ["externally-supplied"],
      requiresReviewedJudgment: false,
    }],
    audit: {
      createdAt: parseAccountingInstant("2026-12-20T10:01:00+08:00"),
      createdBy: { id: "disclosure-catalogue-service", kind: "service" },
      source: {
        system: "accounting-engine",
        type: "catalogue-import",
        identifier: "pfrs-catalogue-2026",
      },
    },
  };
}

function input(withNote = true): DisclosureCoverageAssessmentInput {
  return {
    id: createAccountingIdentifier("disclosure-coverage-assessment", "assessment:2026"),
    version: 1,
    requirementSet: requirementSet(),
    assembly: assembly(withNote),
    entityClassCode: "domestic-corporation",
    asOfDate,
    audit: {
      createdAt: parseAccountingInstant("2026-12-31T15:00:00+08:00"),
      createdBy: { id: "reporting-service", kind: "service" },
      source: {
        system: "accounting-engine",
        type: "assessment-request",
        identifier: "assessment:2026",
      },
    },
  };
}

describe("Disclosure coverage assessment", () => {
  it("assesses an assembly against an exact, reviewed, caller-maintained requirement set", () => {
    const assessment = assessDisclosureCoverage(input());

    expect(assessment.status).toBe("complete");
    expect(assessment.assessmentBoundary).toBe("caller-maintained-requirement-set");
    expect(assessment.requirementSet.sourceRevision).toBe("pfrs-catalogue-revision-2026-01");
    expect(assessment.summary).toEqual({
      requirementCount: 1,
      requiredCount: 1,
      satisfiedRequiredCount: 1,
      unfulfilledRequiredCount: 0,
      optionalMissingCount: 0,
    });
    expect(Object.isFrozen(assessment)).toBe(true);
    expect(Object.isFrozen(assessment.requirements)).toBe(true);
  });

  it("reports missing required notes and their missing section kinds", () => {
    const assessment = assessDisclosureCoverage(input(false));

    expect(assessment.status).toBe("incomplete");
    expect(assessment.requirements[0]?.status).toBe("missing");
    expect(assessment.requirements[0]?.missingSectionKinds).toEqual(["externally-supplied"]);
    expect(assessment.summary.unfulfilledRequiredCount).toBe(1);
  });

  it("rejects a requirement set selected for a different exact framework version", () => {
    const request = input();
    const invalid: DisclosureCoverageAssessmentInput = {
      ...request,
      requirementSet: {
        ...request.requirementSet,
        frameworkProfile: { id: profileId, version: 2 },
      },
    };

    expect(validateDisclosureCoverageAssessmentInput(invalid).some((issue) =>
      issue.path === "requirementSet.frameworkProfile" && issue.code === "inconsistent",
    )).toBe(true);
    expect(() => assessDisclosureCoverage(invalid)).toThrow(DisclosureValidationError);
  });

  it("does not mark an optional missing disclosure as a required completeness failure", () => {
    const request = input(false);
    const optionalSet: DisclosureRequirementSet = {
      ...request.requirementSet,
      requirements: request.requirementSet.requirements.map((requirement) => ({
        ...requirement,
        required: false,
      })),
    };
    const assessment = assessDisclosureCoverage({ ...request, requirementSet: optionalSet });

    expect(assessment.status).toBe("complete");
    expect(assessment.summary.optionalMissingCount).toBe(1);
    expect(assessment.summary.unfulfilledRequiredCount).toBe(0);
  });

  it("returns validation issues instead of throwing for malformed nested requirement metadata", () => {
    const invalid = {
      ...input(),
      requirementSet: {
        ...requirementSet(),
        frameworkProfile: null,
        accountingBasis: null,
        requirements: [null],
        audit: null,
      },
      assembly: {
        ...assembly(),
        report: null,
      },
      audit: null,
    } as unknown as DisclosureCoverageAssessmentInput;

    expect(() => validateDisclosureCoverageAssessmentInput(invalid)).not.toThrow();
    expect(validateDisclosureCoverageAssessmentInput(invalid).length).toBeGreaterThan(0);
    expect(() => assessDisclosureCoverage(invalid)).toThrow(DisclosureValidationError);
  });

  it("rejects a requirement set outside its effective-date window", () => {
    const request = input();
    const invalid = {
      ...request,
      asOfDate: parseAccountingDate("2027-01-01"),
    } as unknown as DisclosureCoverageAssessmentInput;

    expect(validateDisclosureCoverageAssessmentInput(invalid).some((issue) =>
      issue.path === "requirementSet" && issue.code === "out-of-range",
    )).toBe(true);
  });
});

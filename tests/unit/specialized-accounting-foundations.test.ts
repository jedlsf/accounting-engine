import { describe, expect, it } from "vitest";
import {
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  createSubledgerProvenance,
  parseAccountingDate,
  parseAccountingInstant,
  resolveAccountingPolicyReference,
} from "../../src/index.js";
import {
  createReportingArtifactManifest,
  findRegulatoryOverlayProfile,
  findSpecializedFrameworkProfile,
} from "../../src/core/domains/specialized-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];

function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "specialized-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id,
    recordVersion: 1,
    eventId: id,
    sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "specialized-accounting-test", kind: "user" },
  });
}

function policy(context: TestContext, id: string, subjectCode: string) {
  const sourceReference = {
    system: "specialized-accounting-tests",
    type: "policy-reference",
    identifier: "policy:" + id,
    version: "1",
  };
  const draft = createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:" + id),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: "measurement",
    subjectCode,
    title: "Specialized accounting test policy",
    policySource: sourceReference,
    frameworkReferences: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    effectiveToExclusive: parseAccountingDate("2030-01-01"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
      createdBy: { id: "specialized-accounting-test", kind: "user" },
      source: sourceReference,
    },
  });
  return approveAccountingPolicyReference(draft, {
    approvedAt: parseAccountingInstant("2026-12-30T12:01:00+08:00"),
    approvedBy: { id: "specialized-accounting-reviewer", kind: "user" },
    reason: "Approved test fixture policy reference.",
  });
}

describe("Specialized accounting foundations", () => {
  it("resolves an exact approved accounting policy and rejects an out-of-window date", () => {
    const { context } = phase3Fixture();
    const subjectCode = "foreign-currency-accounting";
    const approvedPolicy = policy(context, "effective", subjectCode);
    const query = {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      kind: approvedPolicy.kind,
      subjectCode,
    };

    expect(resolveAccountingPolicyReference([approvedPolicy], {
      ...query,
      asOfDate: parseAccountingDate("2026-12-30"),
    }).version).toBe(2);
    expect(() => resolveAccountingPolicyReference([approvedPolicy], {
      ...query,
      asOfDate: parseAccountingDate("2030-01-01"),
    })).toThrow();
  });

  it("exposes specialized framework and regulatory source catalogues", () => {
    const { context } = phase3Fixture();
    expect(findSpecializedFrameworkProfile("PH-COOP-PFRF-2022-25")?.effectiveDateModel).toBe("publication-and-filing-dependent");
    expect(findRegulatoryOverlayProfile("PH-IC-CL-2025-04-PFRS17-AFS")?.effectiveFrom).toBe("2027-01-01");

    const manifest = createReportingArtifactManifest({
      id: "manifest:1",
      kind: "regulatory-schedule",
      artifactSystem: "test",
      artifactReference: "report:1",
      mediaType: "application/pdf",
      contentFingerprint: "sha256:report",
      jurisdictionCode: "PH",
      periodStartDateInclusive: context.accountingPeriod.startDateInclusive,
      periodEndDateExclusive: context.accountingPeriod.endDateExclusive,
      asOfDate: context.accountingDate,
      generatedAt: "2026-12-30T15:00:00+08:00",
      regulatoryOverlayId: "PH-IC-CL-2025-04-PFRS17-AFS",
      policyReferences: ["policy:1"],
      sourceReferences: [source("report:source")],
      status: "prepared",
      limitations: ["Not submitted or approved by a regulator."],
    });
    expect(manifest.status).toBe("prepared");
  });


});

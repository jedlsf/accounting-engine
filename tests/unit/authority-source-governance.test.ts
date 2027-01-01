import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import {
  createAuthoritySourceRegistry,
  createAuthoritySourceReview,
  findAuthoritySource,
  getPhilippineAuthoritySourceReference,
  PHILIPPINES_AUTHORITY_SOURCE_REGISTRY,
  PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS,
} from "../../src/index.js";
import { ACCOUNTING_FRAMEWORK_PROFILE_CATALOG } from "../../src/core/domains/framework-support/catalog.js";
import type { AuthoritySourceRecord, AuthoritySourceRegistry } from "../../src/core/domains/jurisdiction-and-packs/framework-governance-types.js";

const actor = { id: "source-reviewer", kind: "user" as const };
const date = (value: string) => parseAccountingDate(value);
const instant = (value: string) => parseAccountingInstant(value);
const reference = (identifier: string) => ({
  system: "authority-source-test",
  type: "source-evidence",
  identifier,
  version: "1",
});

function audit(identifier: string, createdAt = "2026-12-31T10:00:00+08:00") {
  return {
    createdAt: instant(createdAt),
    createdBy: actor,
    source: reference(identifier),
  };
}

function sourceRecord(): AuthoritySourceRecord {
  return {
    id: createAccountingIdentifier("authority-source-record", "authority-source:authority-source:test"),
    version: 1,
    authorityCode: "TEST",
    authorityName: "Test Authority",
    instrumentKind: "circular",
    instrumentReference: "TEST-2026-01",
    title: "Test authority source for source-governance review",
    jurisdictionCode: "PH",
    officialUrl: "https://example.gov.ph/publications/test",
    authorityHost: "example.gov.ph",
    datePosture: "explicit-effective-window",
    issueDate: date("2026-12-01"),
    effectiveFrom: date("2027-01-01"),
    keyDates: [],
    currentness: "revalidation-required",
    reviewLevel: "source-reviewed",
    sourceReviewedAt: date("2026-12-31"),
    reviewedBy: actor,
    relationships: [],
    limitations: ["Test record only."],
    audit: audit("source-record"),
  };
}

function registry(): AuthoritySourceRegistry {
  return createAuthoritySourceRegistry({
    id: createAccountingIdentifier("authority-source-registry", "authority-registry:authority-source:test"),
    version: 1,
    reviewedAt: date("2026-12-31"),
    records: [sourceRecord()],
    audit: audit("registry"),
  });
}

describe("Authority-source governance", () => {
  it("appends a professionally reviewed version without mutating the prior source record", () => {
    const original = registry();
    const subject = original.records[0];
    if (subject === undefined) throw new Error("Test source record is missing.");

    const result = createAuthoritySourceReview({
      id: createAccountingIdentifier("authority-source-review", "authority-review:authority-source:test"),
      version: 1,
      subject: { id: subject.id, version: subject.version },
      disposition: "confirmed-current",
      reviewedAt: date("2027-01-01"),
      reviewer: actor,
      reviewLevel: "professional-review-recorded",
      qualificationReference: reference("reviewer-qualification"),
      evidence: reference("signed-source-review"),
      findings: ["Official source checked against the signed instrument."],
      audit: audit("source-review", "2027-01-01T10:00:00+08:00"),
    }, original);

    expect(result.registry.version).toBe(2);
    expect(result.registry.records).toHaveLength(2);
    expect(result.review.resultingSource.version).toBe(2);
    expect(findAuthoritySource(result.registry, { id: subject.id, version: 1 })?.currentness).toBe("revalidation-required");
    expect(findAuthoritySource(result.registry, { id: subject.id, version: 2 })?.currentness).toBe("reviewed-current");
    expect(original.records[0]?.version).toBe(1);
    expect(original.records[0]?.currentness).toBe("revalidation-required");
  });

  it("does not permit a currentness assertion without professional review evidence", () => {
    const original = registry();
    const subject = original.records[0];
    if (subject === undefined) throw new Error("Test source record is missing.");

    expect(() => createAuthoritySourceReview({
      id: createAccountingIdentifier("authority-source-review", "authority-review:authority-source:unqualified"),
      version: 1,
      subject: { id: subject.id, version: subject.version },
      disposition: "confirmed-current",
      reviewedAt: date("2027-01-01"),
      reviewer: actor,
      reviewLevel: "source-reviewed",
      evidence: reference("source-check"),
      findings: [],
      audit: audit("unqualified-source-review", "2027-01-01T10:00:00+08:00"),
    }, original)).toThrow();
  });

  it("includes versioned 2027 framework references while preserving metadata-only status", () => {
    const profiles = new Map(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.map((profile) => [profile.code, profile]));
    expect(profiles.has("PH-PFRS-AS")).toBe(true);
    expect(profiles.has("PH-PFRS-SMES-3E")).toBe(true);
    expect(profiles.has("PH-PFRS-SE")).toBe(true);
    expect(profiles.has("GLOBAL-IFRS-AS-2027")).toBe(true);
    expect(profiles.has("PH-IPSAS-PAG")).toBe(true);
    expect(profiles.has("PH-CDA-COOP-FRF-2022")).toBe(true);
    expect(ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.every((profile) =>
      profile.implementationStatus === "metadata-only",
    )).toBe(true);
  });

  it("keeps new authority references revalidation-gated and exposes the specialist blueprints", () => {
    for (const code of [
      "FSRSC-PRONOUNCEMENTS-2027",
      "IFRS-ISSUED-2027",
      "IPSASB-HANDBOOK-2026",
      "COA-CIRCULAR-2023-007",
      "SEC-FRB-04-2026",
    ]) {
      const ref = getPhilippineAuthoritySourceReference(code);
      expect(ref).toBeDefined();
      if (ref !== undefined) {
        expect(findAuthoritySource(PHILIPPINES_AUTHORITY_SOURCE_REGISTRY, ref)?.currentness).toBe("revalidation-required");
      }
    }
    const blueprints = new Set(PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS.map((pack) => pack.code));
    expect(blueprints.has("PH-COA-IPSAS-PAG")).toBe(true);
    expect(blueprints.has("PH-CDA-COOP-FRAMEWORK")).toBe(true);
  });
});

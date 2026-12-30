import { describe, expect, it } from "vitest";
import {
  createAccountingIdentifier,
  createAccountingPackManifest,
  createJurisdictionRegistry,
  JurisdictionPackValidationError,
  parseAccountingDate,
  resolveJurisdictionPath,
  resolveJurisdictionRelationships,
  selectAccountingPack,
} from "../../src/index.js";
import type {
  AccountingPackManifest,
  JurisdictionRegistry,
} from "../../src/index.js";

const source = {
  system: "official-register",
  type: "published-reference",
  identifier: "source-2026-1",
};

function registryFixture(): JurisdictionRegistry {
  const globalId = createAccountingIdentifier("jurisdiction", "jur:global");
  const countryId = createAccountingIdentifier("jurisdiction", "jur:ph");
  const regionId = createAccountingIdentifier("jurisdiction", "jur:ph:region");
  return createJurisdictionRegistry({
    jurisdictions: [
      {
        id: globalId,
        code: "GLOBAL",
        name: "Global",
        kind: "global",
        version: 1,
        effectiveFrom: parseAccountingDate("2000-01-01"),
        effectiveToExclusive: parseAccountingDate("2027-01-01"),
        authority: "Registry owner",
        sourceReferences: [source],
        sourceReviewedAt: parseAccountingDate("2026-01-01"),
      },
      {
        id: globalId,
        code: "GLOBAL",
        name: "Global Registry",
        kind: "global",
        version: 2,
        effectiveFrom: parseAccountingDate("2027-01-01"),
        authority: "Registry owner",
        sourceReferences: [source],
        sourceReviewedAt: parseAccountingDate("2027-01-01"),
      },
      {
        id: countryId,
        code: "PH",
        name: "Philippines",
        kind: "country",
        parent: { id: globalId, version: 1 },
        version: 1,
        effectiveFrom: parseAccountingDate("2000-01-01"),
        effectiveToExclusive: parseAccountingDate("2027-01-01"),
        authority: "Republic of the Philippines",
        sourceReferences: [source],
        sourceReviewedAt: parseAccountingDate("2026-01-01"),
      },
      {
        id: regionId,
        code: "NCR",
        name: "National Capital Region",
        kind: "subnational",
        parent: { id: countryId, version: 1 },
        version: 1,
        effectiveFrom: parseAccountingDate("2000-01-01"),
        effectiveToExclusive: parseAccountingDate("2027-01-01"),
        authority: "Philippine government",
        sourceReferences: [source],
        sourceReviewedAt: parseAccountingDate("2026-01-01"),
      },
    ],
    relationships: [
      {
        id: createAccountingIdentifier("jurisdiction-relationship", "rel:entity:ph"),
        subjectKind: "entity",
        subjectId: "entity:ph",
        jurisdiction: { id: countryId, version: 1 },
        effectiveFrom: parseAccountingDate("2020-01-01"),
        effectiveToExclusive: parseAccountingDate("2027-01-01"),
        source,
      },
      {
        id: createAccountingIdentifier("jurisdiction-relationship", "rel:entity:ncr"),
        subjectKind: "entity",
        subjectId: "entity:ph",
        jurisdiction: { id: regionId, version: 1 },
        effectiveFrom: parseAccountingDate("2020-01-01"),
        effectiveToExclusive: parseAccountingDate("2027-01-01"),
        source,
      },
    ],
  });
}

function packFixture(): AccountingPackManifest {
  return createAccountingPackManifest({
    id: createAccountingIdentifier("accounting-pack", "pack:ph-pfrs"),
    code: "PH-PFRS-METADATA",
    name: "Philippine PFRS metadata",
    kind: "local-adoption",
    version: 2,
    accountingEngineApiVersion: "0.1",
    authority: "Financial and Sustainability Reporting Standards Council",
    jurisdictions: [{
      jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:ph"),
      jurisdictionVersion: 1,
    }],
    entityClasses: ["corporation"],
    industryCodes: [],
    effectiveFrom: parseAccountingDate("2020-01-01"),
    transitionFrom: parseAccountingDate("2025-01-01"),
    transitionToExclusive: parseAccountingDate("2027-01-01"),
    declaredTopics: ["framework metadata"],
    limitations: ["Does not implement accounting rules or determine eligibility."],
    evidence: [{
      kind: "automated-test",
      source: { system: "vitest", type: "test-run", identifier: "jurisdiction-and-packs" },
    }],
    sourceReferences: [source],
    sourceReviewedAt: parseAccountingDate("2026-01-01"),
  });
}

describe("Jurisdiction and Accounting Packs", () => {
  it("resolves exact parent versions and returns multiple active subject jurisdictions", () => {
    const registry = registryFixture();
    const path = resolveJurisdictionPath(registry, {
      jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:ph:region"),
      version: 1,
      asOfDate: parseAccountingDate("2026-06-30"),
    });
    expect(path.map((item) => item.code)).toEqual(["GLOBAL", "PH", "NCR"]);
    expect(Object.isFrozen(path)).toBe(true);
    expect(resolveJurisdictionPath(registry, {
      jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:global"),
      version: 2,
      asOfDate: parseAccountingDate("2027-01-01"),
    })[0]?.version).toBe(2);

    const relationships = resolveJurisdictionRelationships(registry, {
      subjectKind: "entity",
      subjectId: "entity:ph",
      asOfDate: parseAccountingDate("2026-06-30"),
    });
    expect(relationships.map((item) => item.jurisdiction.id)).toEqual(["jur:ph", "jur:ph:region"]);
  });

  it("rejects cyclic hierarchy and exact-version fallback", () => {
    const self = createAccountingIdentifier("jurisdiction", "jur:self");
    expect(() => createJurisdictionRegistry({
      jurisdictions: [{
        id: self,
        code: "SELF",
        name: "Self",
        kind: "country",
        parent: { id: self, version: 1 },
        version: 1,
        effectiveFrom: parseAccountingDate("2020-01-01"),
        authority: "Test",
        sourceReferences: [source],
        sourceReviewedAt: parseAccountingDate("2026-01-01"),
      }],
      relationships: [],
    })).toThrow(JurisdictionPackValidationError);

    const manifest = packFixture();
    expect(() => selectAccountingPack([manifest], {
      packId: manifest.id,
      version: 3,
      accountingEngineApiVersion: "0.1",
      jurisdictions: [{ jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:ph"), jurisdictionVersion: 1 }],
      entityClass: "corporation",
      reportingPeriodStartDate: parseAccountingDate("2026-01-01"),
      reportingPeriodEndDateExclusive: parseAccountingDate("2027-01-01"),
    })).toThrow(JurisdictionPackValidationError);

    expect(() => selectAccountingPack([manifest], {
      packId: manifest.id,
      version: manifest.version,
      accountingEngineApiVersion: "0.2",
      jurisdictions: [{ jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:ph"), jurisdictionVersion: 1 }],
      entityClass: "corporation",
      reportingPeriodStartDate: parseAccountingDate("2026-01-01"),
      reportingPeriodEndDateExclusive: parseAccountingDate("2027-01-01"),
    })).toThrow(JurisdictionPackValidationError);
  });

  it("selects an exact pack version only for declared scope and reports transition overlap", () => {
    const manifest = packFixture();
    const registry = registryFixture();
    const path = resolveJurisdictionPath(registry, {
      jurisdictionId: createAccountingIdentifier("jurisdiction", "jur:ph"),
      version: 1,
      asOfDate: parseAccountingDate("2026-01-01"),
    });
    const selection = selectAccountingPack([manifest], {
      packId: manifest.id,
      version: manifest.version,
      accountingEngineApiVersion: "0.1",
      jurisdictions: path.map((item) => ({
        jurisdictionId: item.id,
        jurisdictionVersion: item.version,
      })),
      entityClass: "corporation",
      reportingPeriodStartDate: parseAccountingDate("2026-01-01"),
      reportingPeriodEndDateExclusive: parseAccountingDate("2027-01-01"),
    });
    expect(selection.manifest.version).toBe(2);
    expect(selection.transitionWindowStatus).toBe("intersects-window");
    expect(Object.isFrozen(selection.manifest)).toBe(true);

    expect(() => selectAccountingPack([manifest], {
      packId: manifest.id,
      version: manifest.version,
      accountingEngineApiVersion: "0.1",
      jurisdictions: path.map((item) => ({
        jurisdictionId: item.id,
        jurisdictionVersion: item.version,
      })),
      entityClass: "sole-proprietorship",
      reportingPeriodStartDate: parseAccountingDate("2026-01-01"),
      reportingPeriodEndDateExclusive: parseAccountingDate("2027-01-01"),
    })).toThrow(JurisdictionPackValidationError);
  });
});

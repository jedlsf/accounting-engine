import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import {
  assessPackApplicability,
  createAccountingPackManifest,
  createAuthoritySourceRegistry,
  createPackApplicabilityRuleSet,
  createPackConformanceSuite,
  createAccountingStore,
  createInMemoryJurisdictionPackPersistenceAdapter,
  createJurisdictionRegistry,
  createJurisdictionRegistrySnapshot,
  selectAccountingPack,
  assessPackConformance,
  PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS,
  PHILIPPINES_AUTHORITY_SOURCE_REGISTRY,
} from "../../src/index.js";
import type {
  AccountingPackManifest,
  AuthoritySourceRecord,
  AuthoritySourceRegistry,
  PackApplicabilityAssessmentInput,
  PackApplicabilityRuleSet,
  PackConformanceSuite,
} from "../../src/index.js";

const actor = { id: "reviewer-1", kind: "user" as const };
const instant = (value: string) => parseAccountingInstant(value);
const date = (value: string) => parseAccountingDate(value);

function source(identifier: string) {
  return {
    system: "test-evidence",
    type: "record",
    identifier,
    version: "1",
  };
}

function audit(identifier: string, createdAt = "2026-12-31T12:40:00+08:00") {
  return {
    createdAt: instant(createdAt),
    createdBy: actor,
    source: source(identifier),
  };
}

function jurisdiction() {
  return {
    id: createAccountingIdentifier("jurisdiction", "jur:framework-applicability:PH"),
    code: "PH",
    name: "Philippines",
    kind: "country" as const,
    version: 1,
    effectiveFrom: date("2000-01-01"),
    authority: "Republic of the Philippines",
    sourceReferences: [source("jurisdiction-source")],
    sourceReviewedAt: date("2026-12-31"),
  };
}

function manifest(): AccountingPackManifest {
  const selectedJurisdiction = jurisdiction();
  return createAccountingPackManifest({
    id: createAccountingIdentifier("accounting-pack", "pack:framework-applicability:regulated-entity"),
    code: "PH-TEST-REGULATORY",
    name: "Test Philippine Regulatory Pack",
    kind: "regulatory-prudential",
    version: 1,
    accountingEngineApiVersion: "0.1",
    authority: "Test Regulator",
    jurisdictions: [{ jurisdictionId: selectedJurisdiction.id, jurisdictionVersion: 1 }],
    entityClasses: ["regulated-entity"],
    industryCodes: [],
    effectiveFrom: date("2027-01-01"),
    declaredTopics: ["test-only"],
    limitations: ["Test fixture only; not legal authority."],
    evidence: [{ kind: "automated-test", source: source("pack-test") }],
    sourceReferences: [source("pack-source")],
    sourceReviewedAt: date("2026-12-31"),
  });
}

function jurisdictionRegistrySnapshot() {
  const globalId = createAccountingIdentifier("jurisdiction", "jur:framework-applicability:global");
  const global = {
    id: globalId,
    code: "GLOBAL",
    name: "Global",
    kind: "global" as const,
    version: 1,
    effectiveFrom: date("2000-01-01"),
    authority: "Global source registry",
    sourceReferences: [source("global-jurisdiction-source")],
    sourceReviewedAt: date("2026-12-31"),
  };
  const philippines = { ...jurisdiction(), parent: { id: globalId, version: 1 } };
  return createJurisdictionRegistrySnapshot({
    id: createAccountingIdentifier("jurisdiction-registry-snapshot", "jurisdiction-registry:framework-applicability:test"),
    version: 1,
    registry: createJurisdictionRegistry({ jurisdictions: [global, philippines], relationships: [] }),
    audit: audit("jurisdiction-registry-snapshot"),
  });
}

function selection(pack: AccountingPackManifest) {
  const selectedJurisdiction = jurisdiction();
  return selectAccountingPack([pack], {
    packId: pack.id,
    version: pack.version,
    accountingEngineApiVersion: "0.1",
    jurisdictions: [{ jurisdictionId: selectedJurisdiction.id, jurisdictionVersion: 1 }],
    entityClass: "regulated-entity",
    reportingPeriodStartDate: date("2027-01-01"),
    reportingPeriodEndDateExclusive: date("2028-01-01"),
  });
}

function authorityRecord(
  currentness: AuthoritySourceRecord["currentness"] = "reviewed-current",
  jurisdictionCode = "PH",
): AuthoritySourceRecord {
  const id = createAccountingIdentifier("authority-source-record", "authority-source:framework-applicability:test");
  return {
    id,
    version: 1,
    authorityCode: "TEST",
    authorityName: "Test Regulatory Authority",
    instrumentKind: "circular",
    instrumentReference: "TEST-CIRCULAR-1",
    title: "Test authority source for applicability rules",
    jurisdictionCode,
    officialUrl: "https://example.gov.ph/regulations/test-circular",
    authorityHost: "example.gov.ph",
    datePosture: "explicit-effective-window",
    issueDate: date("2026-12-01"),
    effectiveFrom: date("2027-01-01"),
    keyDates: [],
    currentness,
    reviewLevel: currentness === "reviewed-current" ? "professional-review-recorded" : "source-reviewed",
    sourceReviewedAt: date("2026-12-31"),
    reviewedBy: actor,
    ...(currentness === "reviewed-current"
      ? { professionalReviewEvidence: source("professional-currentness-review") }
      : {}),
    relationships: [],
    limitations: ["Test fixture only."],
    audit: audit("authority-source", "2026-12-31T12:00:00+08:00"),
  };
}

function authorityRegistry(
  currentness: AuthoritySourceRecord["currentness"] = "reviewed-current",
  jurisdictionCode = "PH",
): AuthoritySourceRegistry {
  return createAuthoritySourceRegistry({
    id: createAccountingIdentifier("authority-source-registry", "authority-registry:framework-applicability:test"),
    version: 1,
    reviewedAt: date("2026-12-31"),
    records: [authorityRecord(currentness, jurisdictionCode)],
    audit: audit("authority-registry", "2026-12-31T12:01:00+08:00"),
  });
}

function ruleSet(pack: AccountingPackManifest, reviewStatus: PackApplicabilityRuleSet["reviewStatus"] = "professionally-reviewed"): PackApplicabilityRuleSet {
  const selectedJurisdiction = jurisdiction();
  const authority = authorityRecord();
  return createPackApplicabilityRuleSet({
    id: createAccountingIdentifier("pack-applicability-rule-set", "rules:framework-applicability:regulated-entity"),
    version: 1,
    packId: pack.id,
    packVersion: pack.version,
    packCode: pack.code,
    jurisdiction: { jurisdictionId: selectedJurisdiction.id, jurisdictionVersion: selectedJurisdiction.version },
    jurisdictionCode: selectedJurisdiction.code,
    entityClasses: ["regulated-entity"],
    effectiveFrom: date("2027-01-01"),
    requiredFacts: [{
      code: "entity.regulator_eligibility",
      valueType: "boolean",
      required: true,
      description: "Evidence-backed eligibility flag supplied by the competent authority or qualified reviewer.",
    }],
    rules: [
      {
        id: "eligible",
        outcome: "applicable",
        allOf: [{ factCode: "entity.regulator_eligibility", operator: "equals", value: true }],
        explanation: "Explicit verified eligibility fact is true.",
      },
      {
        id: "not-eligible",
        outcome: "not-applicable",
        allOf: [{ factCode: "entity.regulator_eligibility", operator: "equals", value: false }],
        explanation: "Explicit verified eligibility fact is false.",
      },
    ],
    authoritySources: [{ id: authority.id, version: authority.version }],
    reviewStatus,
    ...(reviewStatus === "professionally-reviewed" ? {
      professionalReview: {
        reviewer: actor,
        qualificationReference: source("professional-qualification"),
        reviewedAt: instant("2026-12-31T12:10:00+08:00"),
        evidence: source("rule-set-review"),
      },
    } : {}),
    limitations: ["Test rules only; do not use as legal eligibility logic."],
    audit: audit("rule-set", "2026-12-31T12:20:00+08:00"),
  });
}

function fact(value: boolean) {
  return {
    code: "entity.regulator_eligibility",
    valueType: "boolean" as const,
    value,
    effectiveFrom: date("2027-01-01"),
    effectiveToExclusive: date("2028-01-01"),
    observedAt: instant("2026-12-31T12:25:00+08:00"),
    source: source("entity-register-extract"),
    verificationStatus: "verified" as const,
    verifiedAt: instant("2026-12-31T12:26:00+08:00"),
    verifiedBy: actor,
    verificationEvidence: source("verified-eligibility-certificate"),
  };
}

function assessmentInput(options: {
  readonly currentness?: AuthoritySourceRecord["currentness"];
  readonly reviewStatus?: PackApplicabilityRuleSet["reviewStatus"];
  readonly factValue?: boolean;
  readonly includeFact?: boolean;
  readonly includeDecisionReview?: boolean;
  readonly overrideRuleSet?: PackApplicabilityRuleSet;
  readonly sourceJurisdictionCode?: string;
} = {}): PackApplicabilityAssessmentInput {
  const pack = manifest();
  const records = authorityRegistry(options.currentness, options.sourceJurisdictionCode);
  return {
    id: createAccountingIdentifier("pack-applicability-assessment", "applicability:framework-applicability:test"),
    version: 1,
    selection: selection(pack),
    jurisdiction: jurisdiction(),
    ruleSet: options.overrideRuleSet ?? ruleSet(pack, options.reviewStatus),
    authorityRegistry: records,
    facts: options.includeFact === false ? [] : [fact(options.factValue ?? true)],
    ...(options.includeDecisionReview === false ? {} : {
      decisionReview: {
        decision: "approved" as const,
        reviewer: actor,
        qualificationReference: source("decision-qualification"),
        reviewedAt: instant("2026-12-31T12:35:00+08:00"),
        evidence: source("case-review"),
      },
    }),
    audit: audit("applicability-assessment", "2026-12-31T12:40:00+08:00"),
  };
}

function conformanceSuite(): PackConformanceSuite {
  const pack = manifest();
  const authority = authorityRecord();
  const registry = authorityRegistry();
  return createPackConformanceSuite({
    id: createAccountingIdentifier("pack-conformance-suite", "conformance:framework-applicability:test"),
    version: 1,
    packId: pack.id,
    packVersion: pack.version,
    packCode: pack.code,
    fixtures: [
      {
        id: "eligibility-true",
        capability: "eligibility-boundary",
        description: "A verified eligibility fact satisfies the reviewed fixture rule.",
        inputFingerprint: "a".repeat(64),
        expectedResultFingerprint: "b".repeat(64),
        authoritySources: [{ id: authority.id, version: 1 }],
        limitations: ["Test fixture only."],
      },
      {
        id: "eligibility-false",
        capability: "eligibility-boundary",
        description: "A non-eligible fact does not satisfy the eligible result.",
        inputFingerprint: "c".repeat(64),
        expectedResultFingerprint: "d".repeat(64),
        authoritySources: [{ id: authority.id, version: 1 }],
        limitations: ["Test fixture only."],
      },
    ],
    authorityRegistry: { id: registry.id, version: registry.version },
    authoritySources: [{ id: authority.id, version: 1 }],
    createdBy: actor,
    createdAt: instant("2026-12-31T12:30:00+08:00"),
    limitations: ["Not regulator accreditation."],
    audit: audit("conformance-suite", "2026-12-31T12:30:00+08:00"),
  });
}

describe("Source-backed framework applicability", () => {
  it("keeps Philippine regulatory overlays separate and explicitly metadata-only", () => {
    const codes = PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS.map((pack) => pack.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain("PH-BSP-BANK-FRP");
    expect(codes).toContain("PH-BSP-RB-COOP-FRP");
    expect(codes).toContain("PH-IC-INSURER-PFRS17");
    expect(codes).toContain("PH-IC-HMO-PFRS17");
    expect(codes).toContain("PH-COA-NGA-GAM");
    expect(codes).toContain("PH-COA-LGU-GAM");
    expect(codes).toContain("PH-BIR-EINVOICE");
    expect(PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS.every((pack) =>
      pack.implementationStatus === "metadata-only",
    )).toBe(true);
    expect(PHILIPPINES_AUTHORITY_SOURCE_REGISTRY.records.every((record) =>
      record.currentness === "revalidation-required",
    )).toBe(true);
  });

  it("returns an applicable decision only with exact current sources, verified facts, and case review", () => {
    const assessment = assessPackApplicability(assessmentInput());
    expect(assessment.status).toBe("applicable");
    expect(assessment.matchedRuleIds).toEqual(["eligible"]);
    expect(assessment.decisionBasis).toBe("all-matching-rules-agree");
    expect(assessment.assessmentBoundary).toBe("explicit-reviewed-rule-set");
    expect(assessment.authorityRegistry.id).toBe(createAccountingIdentifier("authority-source-registry", "authority-registry:framework-applicability:test"));
    expect(assessment.authorityRegistry.version).toBe(1);
    expect(assessment.authorityRegistry.reviewedAt).toBe(date("2026-12-31"));
    expect(Object.isFrozen(assessment)).toBe(true);

    const notApplicable = assessPackApplicability(assessmentInput({ factValue: false }));
    expect(notApplicable.status).toBe("not-applicable");
    expect(notApplicable.matchedRuleIds).toEqual(["not-eligible"]);
  });

  it("rejects a reviewed-current source without explicit professional review evidence", () => {
    const invalidRecord = {
      ...Object.fromEntries(Object.entries(authorityRecord()).filter(([key]) => key !== "professionalReviewEvidence")),
      reviewLevel: "source-reviewed" as const,
    } as unknown as AuthoritySourceRecord;
    expect(() => createAuthoritySourceRegistry({
      id: createAccountingIdentifier("authority-source-registry", "authority-registry:missing-currentness-review"),
      version: 1,
      reviewedAt: date("2026-12-31"),
      records: [invalidRecord],
      audit: audit("authority-registry-missing-currentness-review"),
    })).toThrow();
  });

  it("requires a case-specific review even when the professionally reviewed rule matches", () => {
    const assessment = assessPackApplicability(assessmentInput({ includeDecisionReview: false }));
    expect(assessment.status).toBe("review-required");
    expect(assessment.reasons).toContain("decision-review-missing");
  });

  it("fails closed for stale source records and missing or unverified facts", () => {
    const stale = assessPackApplicability(assessmentInput({ currentness: "revalidation-required" }));
    expect(stale.status).toBe("indeterminate");
    expect(stale.reasons).toContain("source-not-current");

    const missing = assessPackApplicability(assessmentInput({ includeFact: false }));
    expect(missing.status).toBe("indeterminate");
    expect(missing.reasons).toContain("required-fact-missing");

    const verified = fact(true);
    const unverifiedFact = {
      code: verified.code,
      valueType: verified.valueType,
      value: verified.value,
      effectiveFrom: verified.effectiveFrom,
      effectiveToExclusive: verified.effectiveToExclusive,
      observedAt: verified.observedAt,
      source: verified.source,
      verificationStatus: "unverified" as const,
    };
    const base = assessmentInput();
    const unverified = assessPackApplicability({ ...base, facts: [unverifiedFact] });
    expect(unverified.status).toBe("indeterminate");
    expect(unverified.reasons).toContain("fact-unverified");
  });

  it("rejects authority sources from a different jurisdiction and undeclared facts", () => {
    const wrongSourceScope = assessPackApplicability(assessmentInput({ sourceJurisdictionCode: "GLOBAL" }));
    expect(wrongSourceScope.status).toBe("indeterminate");
    expect(wrongSourceScope.reasons).toContain("source-scope-mismatch");

    const base = assessmentInput();
    const undeclaredFact = { ...fact(true), code: "entity.unregistered_extra_fact" };
    const undeclared = assessPackApplicability({ ...base, facts: [undeclaredFact] });
    expect(undeclared.status).toBe("indeterminate");
    expect(undeclared.reasons).toContain("fact-undeclared");
    expect(undeclared.reasons).toContain("required-fact-missing");
  });

  it("does not execute proposed rules or resolve a contradictory rule set", () => {
    const proposed = assessPackApplicability(assessmentInput({ reviewStatus: "proposed", includeDecisionReview: false }));
    expect(proposed.status).toBe("review-required");
    expect(proposed.reasons).toContain("rule-set-not-reviewed");

    const base = assessmentInput();
    const contradictory = createPackApplicabilityRuleSet({
      ...base.ruleSet,
      rules: [
        ...base.ruleSet.rules,
        {
          id: "conflict",
          outcome: "not-applicable",
          allOf: [{ factCode: "entity.regulator_eligibility", operator: "equals", value: true }],
          explanation: "Deliberately contradictory test rule.",
        },
      ],
    });
    const conflict = assessPackApplicability(assessmentInput({ overrideRuleSet: contradictory }));
    expect(conflict.status).toBe("conflicting");
    expect(conflict.reasons).toContain("conflicting-rules");
  });

  it("rejects malformed authority hosts and unconditional applicability rules", () => {
    const invalidSource = {
      ...authorityRecord(),
      authorityHost: "example.gov.ph",
      officialUrl: "https://attacker.invalid/source",
    };
    expect(() => createAuthoritySourceRegistry({
      id: createAccountingIdentifier("authority-source-registry", "authority-registry:invalid-host"),
      version: 1,
      reviewedAt: date("2026-12-31"),
      records: [invalidSource],
      audit: audit("authority-registry-invalid-host"),
    })).toThrow();

    const base = assessmentInput();
    expect(() => createPackApplicabilityRuleSet({
      ...base.ruleSet,
      rules: [{ id: "unconditional", outcome: "applicable", allOf: [], explanation: "No evidence required." }],
    })).toThrow();
  });

  it("rejects wrong pack versions, unsupported entity classes, and out-of-window facts", () => {
    const base = assessmentInput();
    const wrongVersion = {
      ...base,
      ruleSet: { ...base.ruleSet, packVersion: 2 },
    };
    expect(() => assessPackApplicability(wrongVersion)).toThrow();

    const expiredFact = {
      ...fact(true),
      effectiveToExclusive: date("2027-06-01"),
    };
    const expired = assessPackApplicability({ ...base, facts: [expiredFact] });
    expect(expired.status).toBe("indeterminate");
    expect(expired.reasons).toContain("fact-outside-effective-window");
  });

  it("persists source registers and assessments with exact immutable versions", async () => {
    const adapter = createInMemoryJurisdictionPackPersistenceAdapter();
    const jurisdictionSnapshot = jurisdictionRegistrySnapshot();
    await adapter.jurisdictionRegistries.create(jurisdictionSnapshot);
    expect(await adapter.jurisdictionRegistries.getLatest(jurisdictionSnapshot.id)).toEqual(jurisdictionSnapshot);
    const registry = authorityRegistry();
    await adapter.authoritySourceRegistries.create(registry);
    expect(await adapter.authoritySourceRegistries.getLatest(registry.id)).toEqual(registry);

    const assessment = assessPackApplicability(assessmentInput());
    await adapter.applicabilityAssessments.create(assessment);
    expect(await adapter.applicabilityAssessments.get(assessment.id, assessment.version)).toEqual(assessment);
    await expect(adapter.applicabilityAssessments.create({
      ...assessment,
      status: "not-applicable",
    })).rejects.toThrow();

    const store = createAccountingStore();
    await store.jurisdictionPacks.authoritySourceRegistries.create(registry);
    expect(await store.jurisdictionPacks.authoritySourceRegistries.getLatest(registry.id)).toEqual(registry);
  });
});

describe("Accounting pack conformance", () => {
  it("compares exact observations and leaves missing fixtures explicitly not run", () => {
    const suite = conformanceSuite();
    const complete = assessPackConformance({
      id: createAccountingIdentifier("pack-conformance-assessment", "conformance-assessment:complete"),
      version: 1,
      suite,
      observations: [
        {
          fixtureId: "eligibility-true",
          actualResultFingerprint: "b".repeat(64),
          executedAt: instant("2026-12-31T12:32:00+08:00"),
          evidence: source("test-result-true"),
        },
        {
          fixtureId: "eligibility-false",
          actualResultFingerprint: "d".repeat(64),
          executedAt: instant("2026-12-31T12:33:00+08:00"),
          evidence: source("test-result-false"),
        },
      ],
      audit: audit("conformance-assessment"),
    });
    expect(complete.status).toBe("passed");
    expect(complete.summary.passedCount).toBe(2);

    const partial = assessPackConformance({
      id: createAccountingIdentifier("pack-conformance-assessment", "conformance-assessment:partial"),
      version: 1,
      suite,
      observations: [{
        fixtureId: "eligibility-true",
        actualResultFingerprint: "0".repeat(64),
        executedAt: instant("2026-12-31T12:32:00+08:00"),
        evidence: source("test-result-mismatch"),
      }],
      audit: audit("conformance-assessment-partial"),
    });
    expect(partial.status).toBe("failed");
    expect(partial.summary.failedCount).toBe(1);
    expect(partial.summary.notRunCount).toBe(1);
  });
});

import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import type { AccountingSourceReference } from "../../src/core/common/audit.js";
import type { AccountingPolicyReference } from "../../src/core/domains/financial-accounting/types.js";
import type { FinancialStatementProjection, FinancialStatementProjectionColumn } from "../../src/core/domains/financial-reporting/types.js";
import {
  createDisclosureAssembly,
  validateDisclosureAssemblyInput,
} from "../../src/core/domains/notes-and-disclosures/index.js";
import type {
  CalculatedDisclosureSection,
  DisclosureAssemblyInput,
  DisclosureSection,
  DisclosureSectionId,
} from "../../src/core/domains/notes-and-disclosures/types.js";

const entityId = createAccountingIdentifier("entity", "entity:sample");
const bookId = createAccountingIdentifier("book", "book:sample");
const basisId = createAccountingIdentifier("basis", "basis:sample");
const periodId = createAccountingIdentifier("period", "period:2026");
const chartId = createAccountingIdentifier("chart", "chart:sample:v1");
const mappingSetId = createAccountingIdentifier("financial-statement-mapping", "mapping:sample:v1");
const noteId = createAccountingIdentifier("financial-statement-note", "note:revenue");
const lineId = createAccountingIdentifier("financial-statement-line", "line:revenue");
const policyId = createAccountingIdentifier("accounting-policy", "policy:revenue:v1");

const source = (identifier: string): AccountingSourceReference => ({
  system: "disclosure-source",
  type: "evidence",
  identifier,
  version: "1",
});

function reportColumn(): FinancialStatementProjectionColumn {
  const note = {
    id: noteId,
    number: "1",
    title: "Revenue",
    source: source("note:revenue:content"),
    relatedLineIds: [lineId],
    policyReferenceIds: [policyId],
  };
  const policy = { id: policyId } as unknown as AccountingPolicyReference;
  return {
    label: "FY2026",
    trialBalanceSource: {
      entityId,
      bookId,
      accountingBasisId: basisId,
      accountingPeriodId: periodId,
      periodStartDateInclusive: parseAccountingDate("2026-01-01"),
      periodEndDateExclusive: parseAccountingDate("2027-01-01"),
      asOfDate: parseAccountingDate("2026-12-31"),
      stage: "adjusted",
      chartOfAccountsId: chartId,
      currencyCode: "PHP",
      includedPostingCount: 12,
    },
    frameworkSelection: {
      profile: { id: createAccountingIdentifier("framework-profile", "profile:sample"), version: 1 },
      accountingBasis: { id: basisId, version: 1 },
      entityJurisdictionCode: "PH",
      reportingPeriodStartDate: parseAccountingDate("2026-01-01"),
      reportingPeriodEndDateExclusive: parseAccountingDate("2027-01-01"),
      applicationMode: "ordinary",
    } as unknown as FinancialStatementProjectionColumn["frameworkSelection"],
    statements: [{
      statementType: "income-statement",
      lines: [{
        id: lineId,
        code: "revenue",
        label: "Revenue",
        kind: "detail",
        sourceAccounts: [],
        sourceReferences: [],
      }],
      reconciliations: [],
    }],
    notes: [note],
    excludedAccounts: [],
    policyReferences: [policy],
  };
}

function baseSection(id: string, code: string): {
  readonly id: DisclosureSectionId;
  readonly code: string;
  readonly title: string;
  readonly relatedLineIds: readonly typeof lineId[];
  readonly policyReferenceIds: readonly typeof policyId[];
} {
  return {
    id: createAccountingIdentifier("disclosure-section", id),
    code,
    title: code,
    relatedLineIds: [lineId],
    policyReferenceIds: [policyId],
  };
}

function calculatedSection(amount = MajikMoney.fromMinor("12500", "PHP")): CalculatedDisclosureSection {
  return {
    ...baseSection("section:calculated", "property-schedule"),
    kind: "calculated-schedule",
    calculationMethod: { code: "caller-supplied-roll-forward", version: "1" },
    measurements: [{
      id: createAccountingIdentifier("disclosure-measurement", "measurement:carrying-value"),
      label: "Closing carrying value",
      value: { kind: "money", magnitude: amount, sign: "positive" },
      sourceReferences: [source("asset-register:asset-1")],
    }],
  };
}

function externalSection(): DisclosureSection {
  return {
    ...baseSection("section:external", "related-party-fact"),
    kind: "externally-supplied",
    content: "The related-party transaction was approved by the board.",
    source: source("board-minutes:2026-12"),
  };
}

function judgmentSection(reviewed: boolean): DisclosureSection {
  return {
    ...baseSection("section:judgment", "contingency-assessment"),
    kind: "professional-judgment",
    narrative: "Management assessed the matter using the cited correspondence.",
    preparedBy: { id: "controller", kind: "user" },
    preparedAt: parseAccountingInstant("2026-12-31T10:00:00+08:00"),
    evidenceReferences: [source("legal-correspondence:case-1")],
    ...(reviewed ? {
      review: {
        reviewedBy: { id: "finance-reviewer", kind: "user" as const },
        reviewedAt: parseAccountingInstant("2026-12-31T11:00:00+08:00"),
      },
    } : {}),
  };
}

function unsupportedSection(required: boolean): DisclosureSection {
  return {
    ...baseSection("section:unsupported", "lease-commitments"),
    kind: "unsupported",
    required,
    reason: "No verified lease source schedule is available for this reporting column.",
  };
}

function reportProjection(): FinancialStatementProjection {
  return {
    mappingSetId,
    mappingSetVersion: 1,
    entityId,
    bookId,
    accountingBasisId: basisId,
    currencyCode: "PHP",
    stage: "adjusted",
    columns: [reportColumn()],
  };
}

function assemblyInput(
  sections: readonly DisclosureSection[],
  notes = [{ noteId, sections }],
): DisclosureAssemblyInput {
  return {
    id: createAccountingIdentifier("disclosure-assembly", "disclosure-assembly:2026"),
    version: 1,
    projection: reportProjection(),
    columnIndex: 0,
    notes,
    audit: {
      createdAt: parseAccountingInstant("2026-12-31T12:00:00+08:00"),
      createdBy: { id: "reporting-service", kind: "service" },
      source: source("financial-report:2026"),
    },
  };
}

describe("Notes and Disclosures", () => {
  it("assembles the four explicit disclosure kinds and preserves report provenance", () => {
    const input = assemblyInput([
      calculatedSection(),
      externalSection(),
      judgmentSection(false),
      unsupportedSection(false),
    ]);

    const assembly = createDisclosureAssembly(input);

    expect(assembly.status).toBe("requires-review");
    expect(assembly.coverageAssessment).toBe("not-assessed");
    expect(assembly.report.mappingSetId).toBe(mappingSetId);
    expect(assembly.report.selectedColumnIndex).toBe(0);
    expect(assembly.report.frameworkSelection).toEqual(input.projection.columns[0]?.frameworkSelection);
    expect(assembly.report.statementLines[0]?.id).toBe(lineId);
    expect(assembly.notes[0]?.metadata.id).toBe(noteId);
    expect(assembly.notes[0]?.sections.map((section) => section.kind)).toEqual([
      "calculated-schedule",
      "externally-supplied",
      "professional-judgment",
      "unsupported",
    ]);
  });

  it("clones and freezes MajikMoney values instead of sharing the caller instance", () => {
    const amount = MajikMoney.fromMinor("12500", "PHP");
    const assembly = createDisclosureAssembly(assemblyInput([calculatedSection(amount)]));
    const section = assembly.notes[0]?.sections[0];
    if (section?.kind !== "calculated-schedule") throw new Error("Expected a calculated schedule.");
    const snapshot = section.measurements[0]?.value;
    if (snapshot?.kind !== "money") throw new Error("Expected a money measurement.");

    expect(snapshot.magnitude).not.toBe(amount);
    expect(snapshot.magnitude.toMinorString()).toBe("12500");
    expect(Object.isFrozen(snapshot.magnitude)).toBe(true);
    expect(Object.isFrozen(assembly.notes)).toBe(true);
    expect(Object.isFrozen(assembly.notes[0]?.sections)).toBe(true);
  });

  it("marks an assembly incomplete when a required disclosure is unsupported", () => {
    const assembly = createDisclosureAssembly(assemblyInput([unsupportedSection(true)]));
    expect(assembly.status).toBe("incomplete");
    expect(assembly.summary.requiredUnsupportedCount).toBe(1);
  });

  it("marks reviewed professional judgments as assembled without assessing framework coverage", () => {
    const assembly = createDisclosureAssembly(assemblyInput([judgmentSection(true)]));
    expect(assembly.status).toBe("assembled");
    expect(assembly.summary.pendingReviewCount).toBe(0);
    expect(assembly.coverageAssessment).toBe("not-assessed");
  });

  it("rejects a selected column index outside the source projection", () => {
    const input = {
      ...assemblyInput([externalSection()]),
      columnIndex: 3,
    } satisfies DisclosureAssemblyInput;
    const issues = validateDisclosureAssemblyInput(input);
    expect(issues.some((issue) => issue.path === "columnIndex" && issue.code === "out-of-range")).toBe(true);
  });

  it("rejects projection metadata that conflicts with the selected Trial Balance scope", () => {
    const input = {
      ...assemblyInput([externalSection()]),
      projection: {
        ...reportProjection(),
        currencyCode: "USD",
      },
    } satisfies DisclosureAssemblyInput;
    const issues = validateDisclosureAssemblyInput(input);
    expect(issues.some((issue) => issue.path === "projection.currencyCode" && issue.code === "inconsistent")).toBe(true);
  });

  it("rejects note metadata that is not represented in the assembly", () => {
    const issues = validateDisclosureAssemblyInput(assemblyInput([], []));
    expect(issues.some((issue) => issue.path.includes("notes"))).toBe(true);
  });

  it("rejects statement-line references outside the selected report column", () => {
    const invalid = {
      ...externalSection(),
      relatedLineIds: [createAccountingIdentifier("financial-statement-line", "line:missing")],
    } satisfies DisclosureSection;
    const issues = validateDisclosureAssemblyInput(assemblyInput([invalid]));
    expect(issues.some((issue) => issue.path.includes("relatedLineIds"))).toBe(true);
  });

  it("rejects a monetary measurement whose currency differs from the report column", () => {
    const issues = validateDisclosureAssemblyInput(
      assemblyInput([calculatedSection(MajikMoney.fromMinor("12500", "USD"))]),
    );
    expect(issues.some((issue) => issue.path.includes("currency"))).toBe(true);
  });

  it("rejects negative MajikMoney magnitudes when the sign is represented separately", () => {
    const issues = validateDisclosureAssemblyInput(
      assemblyInput([calculatedSection(MajikMoney.fromMinor("-12500", "PHP"))]),
    );
    expect(issues.some((issue) => issue.path.includes("magnitude"))).toBe(true);
  });

  it("rejects professional judgments without evidence or complete review metadata", () => {
    const invalid = {
      ...judgmentSection(false),
      evidenceReferences: [],
      review: { reviewedBy: { id: "reviewer", kind: "user" as const } },
    } as unknown as DisclosureSection;
    const issues = validateDisclosureAssemblyInput(assemblyInput([invalid]));
    expect(issues.some((issue) => issue.path.includes("evidenceReferences"))).toBe(true);
    expect(issues.some((issue) => issue.path.includes("review.reviewedAt"))).toBe(true);
  });

  it("rejects section references outside the parent note policy scope", () => {
    const invalid = {
      ...externalSection(),
      policyReferenceIds: [createAccountingIdentifier("accounting-policy", "policy:outside-note")],
    } satisfies DisclosureSection;
    const issues = validateDisclosureAssemblyInput(assemblyInput([invalid]));
    expect(issues.some((issue) => issue.path.includes("policyReferenceIds") && issue.code === "inconsistent")).toBe(true);
  });

  it("rejects duplicate measurement identifiers across sections", () => {
    const first = calculatedSection();
    const second = {
      ...calculatedSection(),
      id: createAccountingIdentifier("disclosure-section", "section:calculated-second"),
      code: "second-schedule",
      measurements: [{
        ...first.measurements[0]!,
        label: "Duplicate measurement identity",
      }],
    } satisfies DisclosureSection;
    const issues = validateDisclosureAssemblyInput(assemblyInput([first, second]));
    expect(issues.some((issue) => issue.path.includes("measurements") && issue.code === "duplicate")).toBe(true);
  });

  it("rejects duplicate disclosure section IDs", () => {
    const first = externalSection();
    const second = { ...externalSection(), code: "another-section" } satisfies DisclosureSection;
    const issues = validateDisclosureAssemblyInput(assemblyInput([first, second]));
    expect(issues.some((issue) => issue.path.includes("id") && issue.code === "duplicate")).toBe(true);
  });
});

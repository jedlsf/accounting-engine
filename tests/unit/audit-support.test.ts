import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import type { AccountingSourceReference } from "../../src/core/common/audit.js";
import {
  AuditSupportValidationError,
  createAuditEvidenceRegister,
  validateAuditEvidenceRegisterInput,
} from "../../src/core/domains/audit-support/index.js";
import type { AuditEvidenceRegisterInput } from "../../src/core/domains/audit-support/types.js";

const source = (identifier: string): AccountingSourceReference => ({
  system: "external-audit-platform",
  type: "evidence",
  identifier,
  version: "v1",
});

function registerInput(): AuditEvidenceRegisterInput {
  const requestId = createAccountingIdentifier("audit-request", "request:bank-confirmation");
  const findingId = createAccountingIdentifier("audit-finding", "finding:reconciliation");
  return {
    id: createAccountingIdentifier("audit-evidence-register", "audit-register:2026"),
    version: 1,
    entityId: createAccountingIdentifier("entity", "entity:sample"),
    period: {
      startDateInclusive: parseAccountingDate("2026-01-01"),
      endDateExclusive: parseAccountingDate("2027-01-01"),
    },
    reportReference: source("report:financial-statements:2026"),
    requests: [{
      id: requestId,
      externalReference: "PBC-104",
      description: "Provide the year-end bank confirmation.",
      source: source("request:PBC-104"),
      requestedBy: { id: "auditor-1", kind: "user", displayName: "External auditor" },
      requestedAt: parseAccountingInstant("2027-01-15T09:00:00Z"),
      dueAt: parseAccountingInstant("2027-01-31T17:00:00Z"),
      status: "responded",
    }],
    schedules: [{
      id: createAccountingIdentifier("audit-schedule", "schedule:cash"),
      title: "Cash and bank schedule",
      source: source("schedule:cash"),
      preparedBy: { id: "controller", kind: "user" },
      preparedAt: parseAccountingInstant("2027-01-12T10:00:00Z"),
    }],
    workingPapers: [{
      id: createAccountingIdentifier("audit-working-paper", "working-paper:cash"),
      title: "Bank reconciliation review",
      source: source("working-paper:cash"),
      preparedBy: { id: "accountant", kind: "user" },
      preparedAt: parseAccountingInstant("2027-01-12T11:00:00Z"),
      reviewedBy: { id: "reviewer", kind: "user" },
      reviewedAt: parseAccountingInstant("2027-01-13T11:00:00Z"),
    }],
    findings: [{
      id: findingId,
      severity: "moderate",
      status: "responded",
      description: "One reconciling item requires additional support.",
      sourceReferences: [source("finding:reconciliation")],
      recordedAt: parseAccountingInstant("2027-01-20T12:00:00Z"),
    }],
    proposedAdjustments: [{
      id: createAccountingIdentifier("audit-adjustment", "adjustment:1"),
      findingId,
      description: "Proposed correction is documented externally and not posted.",
      source: source("adjustment:proposal:1"),
      status: "proposed",
    }],
    responses: [{
      id: createAccountingIdentifier("audit-response", "response:1"),
      requestId,
      findingId,
      respondedBy: { id: "controller", kind: "user" },
      respondedAt: parseAccountingInstant("2027-01-22T13:00:00Z"),
      response: "Supporting statement attached to the audit portal.",
      sourceReferences: [source("response:1:attachment")],
    }],
    opinionEvidence: [{
      id: createAccountingIdentifier("auditor-opinion-evidence", "opinion:2026"),
      auditorName: "External auditor",
      organization: "Independent Audit Firm",
      opinionType: "unmodified",
      signedAt: parseAccountingInstant("2027-03-01T10:00:00Z"),
      source: source("audit-report:2026"),
    }],
    audit: {
      createdAt: parseAccountingInstant("2027-03-02T10:00:00Z"),
      createdBy: { id: "reporting-service", kind: "service" },
      source: source("audit-register:import"),
    },
  };
}

describe("Audit Support evidence registers", () => {
  it("creates an immutable, scoped register without inferring assurance", () => {
    const input = registerInput();
    const register = createAuditEvidenceRegister(input);

    expect(register.assuranceAssessment).toBe("not-assessed");
    expect(register.summary).toEqual({
      requestCount: 1,
      scheduleCount: 1,
      workingPaperCount: 1,
      findingCount: 1,
      proposedAdjustmentCount: 1,
      responseCount: 1,
      opinionEvidenceCount: 1,
    });
    expect(register.requests).not.toBe(input.requests);
    expect(Object.isFrozen(register)).toBe(true);
    expect(Object.isFrozen(register.responses[0])).toBe(true);
    expect(register.opinionEvidence[0]?.opinionType).toBe("unmodified");
  });

  it("rejects missing cross-references, premature deadlines, and unlinked posted adjustments", () => {
    const input = registerInput();
    const invalid: AuditEvidenceRegisterInput = {
      ...input,
      requests: input.requests.map((request) => ({
        ...request,
        dueAt: parseAccountingInstant("2027-01-01T00:00:00Z"),
      })),
      proposedAdjustments: input.proposedAdjustments.map((adjustment) => ({
        ...adjustment,
        status: "posted",
      })),
      responses: input.responses.map((response) => ({
        ...response,
        findingId: createAccountingIdentifier("audit-finding", "finding:missing"),
      })),
    };

    const issues = validateAuditEvidenceRegisterInput(invalid);
    expect(issues.map((issue) => issue.path)).toContain("requests[0].dueAt");
    expect(issues.map((issue) => issue.path)).toContain("proposedAdjustments[0].postingReference");
    expect(issues.map((issue) => issue.path)).toContain("responses[0].findingId");
    expect(() => createAuditEvidenceRegister(invalid)).toThrow(AuditSupportValidationError);
  });

  it("requires working-paper reviewer identity and timestamp as a pair", () => {
    const input = registerInput();
    const invalid: AuditEvidenceRegisterInput = {
      ...input,
      workingPapers: input.workingPapers.map(({ reviewedAt: _reviewedAt, ...paper }) => paper),
    };

    expect(validateAuditEvidenceRegisterInput(invalid).map((issue) => issue.path))
      .toContain("workingPapers[0].review");
  });
});

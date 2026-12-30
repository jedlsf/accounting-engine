import { describe, expect, it } from "vitest";
import {
  AccountingPolicyResolutionError,
  AccountingPolicyTransitionError,
  approveAccountingPolicyReference,
  createAccountingIdentifier,
  createAccountingPolicyReference,
  parseAccountingDate,
  parseAccountingInstant,
  resolveAccountingPolicyReference,
  supersedeAccountingPolicyReference,
} from "../../src/index.js";
import { phase3Audit, phase3Fixture } from "./phase3-fixtures.js";

function draftPolicy(input: {
  readonly subjectCode?: string;
  readonly kind?: "recognition" | "measurement";
  readonly effectiveFrom?: string;
  readonly effectiveToExclusive?: string;
}) {
  const { context } = phase3Fixture();
  return createAccountingPolicyReference({
    id: createAccountingIdentifier("accounting-policy", "policy:revenue:recognition"),
    entityId: context.entity.id,
    bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id,
    kind: input.kind ?? "recognition",
    subjectCode: input.subjectCode ?? "revenue",
    title: "Revenue recognition policy",
    policySource: {
      system: "policy-library",
      type: "accounting-policy",
      identifier: "POL-REV-001",
      version: "3",
    },
    frameworkReferences: [{
      system: "framework-register",
      type: "adoption-reference",
      identifier: "PFRS-15-ADOPTION",
    }],
    effectiveFrom: parseAccountingDate(input.effectiveFrom ?? "2026-01-01"),
    ...(input.effectiveToExclusive === undefined
      ? {}
      : { effectiveToExclusive: parseAccountingDate(input.effectiveToExclusive) }),
    audit: phase3Audit("policy-revenue"),
  });
}

const approval = {
  approvedAt: parseAccountingInstant("2026-12-30T12:00:00+08:00"),
  approvedBy: { id: "controller-1", kind: "user" as const },
  reason: "Approved by the accounting policy owner.",
};

describe("Financial Accounting policy references", () => {
  it("creates a version-one draft policy reference with immutable source metadata", () => {
    const policy = draftPolicy({});

    expect(policy.status).toBe("draft");
    expect(policy.version).toBe(1);
    expect(policy.events).toHaveLength(1);
    expect(policy.policySource.identifier).toBe("POL-REV-001");
    expect(Object.isFrozen(policy)).toBe(true);
    expect(Object.isFrozen(policy.events)).toBe(true);
  });

  it("approves a draft policy and resolves the exact entity, book, basis, subject, kind, and date", () => {
    const { context } = phase3Fixture();
    const draft = draftPolicy({});
    const approved = approveAccountingPolicyReference(draft, approval);

    const resolved = resolveAccountingPolicyReference([approved], {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      subjectCode: "revenue",
      kind: "recognition",
      asOfDate: parseAccountingDate("2026-12-30"),
    });

    expect(approved.status).toBe("approved");
    expect(approved.version).toBe(2);
    expect(resolved.id).toBe(approved.id);
    expect(draft.status).toBe("draft");
  });

  it("treats effective-from as inclusive and effective-to as exclusive", () => {
    const { context } = phase3Fixture();
    const approved = approveAccountingPolicyReference(
      draftPolicy({ effectiveFrom: "2026-01-01", effectiveToExclusive: "2027-01-01" }),
      approval,
    );
    const query = {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      subjectCode: "revenue",
      kind: "recognition" as const,
    };

    expect(resolveAccountingPolicyReference([approved], {
      ...query,
      asOfDate: parseAccountingDate("2026-01-01"),
    }).id).toBe(approved.id);
    expect(() => resolveAccountingPolicyReference([approved], {
      ...query,
      asOfDate: parseAccountingDate("2027-01-01"),
    })).toThrow(AccountingPolicyResolutionError);
  });

  it("does not resolve a policy from a different entity, book, basis, subject, or kind", () => {
    const { context } = phase3Fixture();
    const approved = approveAccountingPolicyReference(draftPolicy({}), approval);

    expect(() => resolveAccountingPolicyReference([approved], {
      entityId: createAccountingIdentifier("entity", "entity:other"),
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      subjectCode: "revenue",
      kind: "recognition",
      asOfDate: parseAccountingDate("2026-12-30"),
    })).toThrow(AccountingPolicyResolutionError);

    expect(() => resolveAccountingPolicyReference([approved], {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      subjectCode: "lease-liability",
      kind: "measurement",
      asOfDate: parseAccountingDate("2026-12-30"),
    })).toThrow(AccountingPolicyResolutionError);
  });

  it("rejects multiple approved policies matching the same effective scope", () => {
    const { context } = phase3Fixture();
    const first = approveAccountingPolicyReference(draftPolicy({}), approval);
    const second = approveAccountingPolicyReference(
      createAccountingPolicyReference({
        ...draftPolicy({}),
        id: createAccountingIdentifier("accounting-policy", "policy:revenue:recognition:alternate"),
      }),
      approval,
    );

    expect(() => resolveAccountingPolicyReference([first, second], {
      entityId: context.entity.id,
      bookId: context.ledgerBook.id,
      accountingBasisId: context.accountingBasis.id,
      subjectCode: "revenue",
      kind: "recognition",
      asOfDate: parseAccountingDate("2026-12-30"),
    })).toThrow(AccountingPolicyResolutionError);
  });

  it("cannot supersede a draft and retains the approved event when superseded", () => {
    const draft = draftPolicy({});
    expect(() => supersedeAccountingPolicyReference(draft, approval))
      .toThrow(AccountingPolicyTransitionError);

    const approved = approveAccountingPolicyReference(draft, approval);
    const superseded = supersedeAccountingPolicyReference(approved, {
      approvedAt: parseAccountingInstant("2026-12-30T12:05:00+08:00"),
      approvedBy: { id: "controller-2", kind: "user" },
      reason: "Replaced by a revised policy.",
    });

    expect(superseded.status).toBe("superseded");
    expect(superseded.version).toBe(3);
    expect(superseded.events.map((event) => event.type)).toEqual(["created", "approved", "superseded"]);
    expect(approved.status).toBe("approved");
  });
});

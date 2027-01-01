import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import { createAccountingIdentifier, createSubledgerProvenance, parseAccountingDate, parseAccountingInstant } from "../../src/index.js";
import type { AccountingSubledgerDomain, GeneralLedgerPosting, SubledgerJournalLink } from "../../src/index.js";
import { recordTaxAssessmentResult, TaxAccountingValidationError, validateTaxAssessmentResult } from "../../src/core/domains/tax-accounting/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

type TestContext = ReturnType<typeof phase3Fixture>["context"];
function source(id: string) {
  return createSubledgerProvenance({
    source: { system: "tax-accounting-tests", type: "source", identifier: id, version: "1" },
    recordId: id, recordVersion: 1, eventId: id, sourceFingerprint: "fingerprint:" + id,
    capturedAt: parseAccountingInstant("2026-12-30T10:15:30+08:00"),
    capturedBy: { id: "tax-accounting-test", kind: "user" },
  });
}
function link(context: TestContext, domain: AccountingSubledgerDomain, accountId: GeneralLedgerPosting["accountId"], side: "debit" | "credit", minor: string, eventId: string): SubledgerJournalLink {
  return {
    domain, bookId: context.ledgerBook.id, entityId: context.entity.id, accountingBasisId: context.accountingBasis.id,
    accountId, side, amount: MajikMoney.fromMinor(minor, "PHP"), currencyCode: "PHP", accountingDate: context.accountingDate,
    journal: {
      journalId: createAccountingIdentifier("journal", "journal:" + eventId + ":" + side),
      journalLineId: createAccountingIdentifier("journal-line", "line:" + eventId + ":" + side),
      postingBatchId: createAccountingIdentifier("posting-batch", "batch:" + eventId + ":" + side),
    },
    provenance: source(eventId), journalRequestFingerprint: "journal:" + eventId + ":" + side,
    postedAt: parseAccountingInstant("2026-12-30T13:00:00+08:00"), postedBy: { id: "posting-service", kind: "service" },
  };
}
function assessment(context: TestContext) {
  return {
    id: "assessment:1", jurisdictionCode: "PH", taxType: "current-income" as const,
    periodStartDateInclusive: parseAccountingDate("2026-01-01"), periodEndDateExclusive: parseAccountingDate("2027-01-01"),
    accountingDate: context.accountingDate, entityId: context.entity.id, bookId: context.ledgerBook.id,
    accountingBasisId: context.accountingBasis.id, taxExpense: MajikMoney.fromMinor("2500", "PHP"),
    resultFingerprint: "sha256:external-assessment", sourceReference: source("assessment:1"),
  };
}

describe("Tax Accounting", () => {
  it("records externally assessed tax against balanced posted journal evidence", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const eventId = "tax-event:1";
    const recorded = recordTaxAssessmentResult(assessment(context), {
      eventId, journalLinks: [
        link(context, "tax-accounting", account.id, "debit", "2500", eventId),
        link(context, "tax-accounting", account.id, "credit", "2500", eventId),
      ],
    }, context.accountingDate);
    expect(recorded.journalLinks).toHaveLength(2);
    expect(recorded.assessment.taxExpense).toBeInstanceOf(MajikMoney);
    expect(Object.isFrozen(recorded)).toBe(true);
    expect(Object.isFrozen(recorded.journalLinks[0])).toBe(true);
  });

  it("rejects journal context, date, currency, event and amount mismatches", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const eventId = "tax-event:2";
    const debit = link(context, "tax-accounting", account.id, "debit", "2500", eventId);
    const credit = link(context, "tax-accounting", account.id, "credit", "2500", eventId);
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [{ ...debit, domain: "accounts-payable" }, credit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [{ ...debit, accountingDate: parseAccountingDate("2026-12-29") }, credit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [{ ...debit, provenance: source("wrong-event") }, credit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);
    const wrongCurrency = { ...debit, amount: MajikMoney.fromMinor("2500", "USD"), currencyCode: "USD" };
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [wrongCurrency, credit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);

    const reusedJournalLine = { ...credit, journal: debit.journal };
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [debit, reusedJournalLine] }, context.accountingDate)).toThrow(TaxAccountingValidationError);

    const invalidPostedAt = { ...debit, postedAt: "not-an-instant" as SubledgerJournalLink["postedAt"] };
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [invalidPostedAt, credit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);
    expect(() => recordTaxAssessmentResult(assessment(context), { eventId, journalLinks: [debit] }, context.accountingDate)).toThrow(TaxAccountingValidationError);
  });

  it("returns findings for malformed source evidence and out-of-period recording dates", () => {
    const { context, chart } = phase3Fixture();
    const account = chart.accounts.find((candidate) => candidate.code === "1010");
    if (!account) throw new Error("Fixture account missing.");
    const eventId = "tax-event:3";
    const invalid = { ...assessment(context), sourceReference: { ...source("assessment:bad"), sourceFingerprint: "" } };
    const event = { eventId, journalLinks: [
      link(context, "tax-accounting", account.id, "debit", "2500", eventId),
      link(context, "tax-accounting", account.id, "credit", "2500", eventId),
    ] };
    expect(validateTaxAssessmentResult(invalid, event, parseAccountingDate("2026-01-01")).length).toBeGreaterThan(0);
    expect(() => recordTaxAssessmentResult(invalid, event, parseAccountingDate("2026-01-01"))).toThrow(TaxAccountingValidationError);
  });
});

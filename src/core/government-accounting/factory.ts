import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { GovernmentAccountingValidationError } from "./errors.js";
import { GOVERNMENT_ACCOUNTING_LIMITS } from "./types.js";
import type {
  GovernmentAccountingEffect,
  GovernmentAccountingEffectKind,
  GovernmentBudgetAvailability,
  GovernmentBudgetControlSnapshot,
} from "./types.js";

const EFFECT_KINDS: readonly GovernmentAccountingEffectKind[] = [
  "appropriation",
  "allotment",
  "obligation",
  "disbursement",
  "adjustment",
  "reversion",
];

function addIssue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

function cloneMoney(value: MajikMoney): MajikMoney {
  return cloneSubledgerMoney(value);
}

function validateProvenanceRecord(
  provenance: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (provenance === null || typeof provenance !== "object") {
    addIssue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(provenance, path, issues);
  } catch {
    addIssue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function validatePolicyAtDate(
  scope: Pick<GovernmentAccountingEffect, "entityId" | "bookId" | "accountingBasisId" | "policy">,
  asOfDate: AccountingDate,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  const policy = scope.policy;
  if (policy === null || typeof policy !== "object") {
    addIssue(issues, "required", path, "An approved government-accounting policy is required.");
    return;
  }
  if (
    policy.subjectCode !== "government-accounting" ||
    policy.entityId !== scope.entityId ||
    policy.bookId !== scope.bookId ||
    policy.accountingBasisId !== scope.accountingBasisId
  ) {
    addIssue(issues, "inconsistent", path, "Government policy must match the exact entity, book, basis and subject.");
    return;
  }
  try {
    resolveAccountingPolicyReference([policy], {
      entityId: scope.entityId,
      bookId: scope.bookId,
      accountingBasisId: scope.accountingBasisId,
      subjectCode: "government-accounting",
      kind: policy.kind,
      asOfDate,
    });
  } catch {
    addIssue(issues, "inconsistent", path, "Government policy must be approved and effective on the relevant accounting date.");
  }
}

function validateJournalLink(
  link: SubledgerJournalLink,
  effect: GovernmentAccountingEffect,
  issues: AccountingValidationIssue[],
): void {
  if (link === null || typeof link !== "object") {
    addIssue(issues, "required", "journalLink", "Posted journal-link evidence is required.");
    return;
  }

  const journal = link.journal;
  const provenance = link.provenance;
  const actor = link.postedBy;
  if (
    journal === null || typeof journal !== "object" ||
    provenance === null || typeof provenance !== "object" ||
    actor === null || typeof actor !== "object"
  ) {
    addIssue(issues, "invalid-value", "journalLink", "Journal identity, provenance and posting actor are required.");
    return;
  }

  const sourceEventId = effect.sourceReference !== null && typeof effect.sourceReference === "object"
    ? effect.sourceReference.eventId
    : "";

  if (
    link.domain !== "government-accounting" ||
    link.entityId !== effect.entityId ||
    link.bookId !== effect.bookId ||
    link.accountingBasisId !== effect.accountingBasisId ||
    link.accountId !== effect.accountId ||
    link.currencyCode !== (effect.amount instanceof MajikMoney ? effect.amount.currency.code : "") ||
    link.accountingDate !== effect.accountingDate ||
    (link.side !== "debit" && link.side !== "credit") ||
    provenance.eventId !== sourceEventId ||
    !isNonEmptyString(link.journalRequestFingerprint, 2_000) ||
    !isAccountingIdentifier(journal.journalId) ||
    !isAccountingIdentifier(journal.journalLineId) ||
    !isAccountingIdentifier(journal.postingBatchId) ||
    !isValidAccountingInstant(link.postedAt) ||
    !isNonEmptyString(actor.id, 128) ||
    !["user", "system", "service", "integration"].includes(actor.kind)
  ) {
    addIssue(issues, "inconsistent", "journalLink", "Journal link must match effect scope, account, date, source event and posted identity.");
  }

  if (
    !(link.amount instanceof MajikMoney) ||
    !(effect.amount instanceof MajikMoney) ||
    link.amount.currency.code !== effect.amount.currency.code ||
    link.amount.toMinorBigInt() !== effect.amount.toMinorBigInt()
  ) {
    addIssue(issues, "inconsistent", "journalLink.amount", "Posted journal amount must exactly match the government accounting effect.");
  }

  validateProvenanceRecord(provenance, "journalLink.provenance", issues);
}

/** Returns deterministic validation findings for a source-linked government accounting effect. */
export function validateGovernmentAccountingEffect(
  input: GovernmentAccountingEffect,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "effect", message: "Government accounting effect must be an object." }]);
  }

  if (!isNonEmptyString(input.id, GOVERNMENT_ACCOUNTING_LIMITS.maxIdentifierLength)) {
    addIssue(issues, "required", "id", "Government effect identifier is required and must not exceed 256 characters.");
  }
  if (!isNonEmptyString(input.transactionReference, GOVERNMENT_ACCOUNTING_LIMITS.maxIdentifierLength)) {
    addIssue(issues, "required", "transactionReference", "Transaction reference is required and must not exceed 256 characters.");
  }
  if (!isAccountingIdentifier(input.entityId)) addIssue(issues, "invalid-value", "entityId", "A valid accounting entity identifier is required.");
  if (!isAccountingIdentifier(input.bookId)) addIssue(issues, "invalid-value", "bookId", "A valid ledger book identifier is required.");
  if (!isAccountingIdentifier(input.accountingBasisId)) addIssue(issues, "invalid-value", "accountingBasisId", "A valid accounting basis identifier is required.");
  if (!EFFECT_KINDS.includes(input.kind)) addIssue(issues, "unsupported-value", "kind", "Government effect kind is not supported.");
  if (!(input.amount instanceof MajikMoney)) {
    addIssue(issues, "invalid-value", "amount", "Government effect amount must be a MajikMoney instance.");
  } else if (input.amount.toMinorBigInt() <= 0n) {
    addIssue(issues, "out-of-range", "amount", "Government effect amount must be positive.");
  }
  if (!isValidAccountingDate(input.accountingDate)) {
    addIssue(issues, "invalid-format", "accountingDate", "Government effect accounting date must be valid.");
  }
  if (!isNonEmptyString(input.authorityReference, GOVERNMENT_ACCOUNTING_LIMITS.maxAuthorityReferenceLength)) {
    addIssue(issues, "required", "authorityReference", "Authority reference is required and must not exceed 512 characters.");
  }
  if (!isAccountingIdentifier(input.accountId)) addIssue(issues, "invalid-value", "accountId", "A valid General Ledger account identifier is required.");

  if (isValidAccountingDate(input.accountingDate)) {
    validatePolicyAtDate(input, input.accountingDate, "policy", issues);
  }
  validateProvenanceRecord(input.sourceReference, "sourceReference", issues);
  validateJournalLink(input.journalLink, input, issues);
  return Object.freeze(issues.map((finding) => Object.freeze({ ...finding })));
}

/** Creates a detached immutable government effect after validating its policy and posted evidence. */
export function createGovernmentAccountingEffect(
  input: GovernmentAccountingEffect,
): GovernmentAccountingEffect {
  const issues = validateGovernmentAccountingEffect(input);
  if (issues.length > 0) throw new GovernmentAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    amount: cloneMoney(input.amount),
    policy: cloneAndFreeze(input.policy),
    journalLink: Object.freeze({
      ...input.journalLink,
      amount: cloneMoney(input.journalLink.amount),
      journal: Object.freeze({ ...input.journalLink.journal }),
      provenance: cloneAndFreeze(input.journalLink.provenance),
      postedBy: Object.freeze({ ...input.journalLink.postedBy }),
    }),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

/** Returns deterministic validation findings for a caller-supplied budget-control snapshot. */
export function validateGovernmentBudgetControlSnapshot(
  input: GovernmentBudgetControlSnapshot,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "snapshot", message: "Government budget-control snapshot must be an object." }]);
  }

  if (!isNonEmptyString(input.id, GOVERNMENT_ACCOUNTING_LIMITS.maxIdentifierLength)) {
    addIssue(issues, "required", "id", "Budget snapshot identifier is required and must not exceed 256 characters.");
  }
  if (!isNonEmptyString(input.agencyReference, GOVERNMENT_ACCOUNTING_LIMITS.maxAgencyReferenceLength)) {
    addIssue(issues, "required", "agencyReference", "Agency reference is required and must not exceed 256 characters.");
  }
  if (!isAccountingIdentifier(input.entityId)) addIssue(issues, "invalid-value", "entityId", "A valid accounting entity identifier is required.");
  if (!isAccountingIdentifier(input.bookId)) addIssue(issues, "invalid-value", "bookId", "A valid ledger book identifier is required.");
  if (!isAccountingIdentifier(input.accountingBasisId)) addIssue(issues, "invalid-value", "accountingBasisId", "A valid accounting basis identifier is required.");
  if (!isNonEmptyString(input.authorityReference, GOVERNMENT_ACCOUNTING_LIMITS.maxAuthorityReferenceLength)) {
    addIssue(issues, "required", "authorityReference", "Authority reference is required and must not exceed 512 characters.");
  }
  if (!isValidAccountingDate(input.asOfDate)) {
    addIssue(issues, "invalid-format", "asOfDate", "Budget snapshot date must be valid.");
  }

  const amounts = [input.appropriation, input.allotment, input.obligation, input.disbursement];
  const allAmountsValid = amounts.every((amount) => amount instanceof MajikMoney);
  if (!allAmountsValid) {
    addIssue(issues, "invalid-value", "amounts", "Appropriation, allotment, obligation and disbursement must be MajikMoney instances.");
  } else {
    const currencyCode = input.appropriation.currency.code;
    for (const [index, amount] of amounts.entries()) {
      if (amount.toMinorBigInt() < 0n) addIssue(issues, "out-of-range", ["appropriation", "allotment", "obligation", "disbursement"][index] ?? "amounts", "Budget control balances cannot be negative.");
      if (amount.currency.code !== currencyCode) addIssue(issues, "inconsistent", ["appropriation", "allotment", "obligation", "disbursement"][index] ?? "amounts", "All budget control amounts must use the same currency.");
    }
    if (
      amounts.every((amount) => amount.currency.code === currencyCode && amount.toMinorBigInt() >= 0n) &&
      (input.allotment.toMinorBigInt() > input.appropriation.toMinorBigInt() ||
        input.obligation.toMinorBigInt() > input.allotment.toMinorBigInt() ||
        input.disbursement.toMinorBigInt() > input.obligation.toMinorBigInt())
    ) {
      addIssue(issues, "inconsistent", "amounts", "Budget controls must satisfy appropriation >= allotment >= obligation >= disbursement.");
    }
  }

  if (isValidAccountingDate(input.asOfDate)) {
    validatePolicyAtDate(input, input.asOfDate, "policy", issues);
  }
  validateProvenanceRecord(input.sourceReference, "sourceReference", issues);
  return Object.freeze(issues.map((finding) => Object.freeze({ ...finding })));
}

/** Creates an immutable budget-control snapshot after validating scope, amounts, policy and provenance. */
export function createGovernmentBudgetControlSnapshot(
  input: GovernmentBudgetControlSnapshot,
): GovernmentBudgetControlSnapshot {
  const issues = validateGovernmentBudgetControlSnapshot(input);
  if (issues.length > 0) throw new GovernmentAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    appropriation: cloneMoney(input.appropriation),
    allotment: cloneMoney(input.allotment),
    obligation: cloneMoney(input.obligation),
    disbursement: cloneMoney(input.disbursement),
    policy: cloneAndFreeze(input.policy),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

/** Calculates exact budget availability from a valid point-in-time control snapshot. */
export function calculateGovernmentBudgetAvailability(
  snapshot: GovernmentBudgetControlSnapshot,
): GovernmentBudgetAvailability {
  const issues = validateGovernmentBudgetControlSnapshot(snapshot);
  if (issues.length > 0) throw new GovernmentAccountingValidationError(issues);

  const currencyCode = snapshot.appropriation.currency.code;
  const fromMinor = (minorUnits: bigint): MajikMoney =>
    cloneMoney(MajikMoney.fromMinor(minorUnits.toString(), currencyCode));
  return Object.freeze({
    unobligatedAppropriation: fromMinor(snapshot.appropriation.toMinorBigInt() - snapshot.allotment.toMinorBigInt()),
    unobligatedAllotment: fromMinor(snapshot.allotment.toMinorBigInt() - snapshot.obligation.toMinorBigInt()),
    unpaidObligations: fromMinor(snapshot.obligation.toMinorBigInt() - snapshot.disbursement.toMinorBigInt()),
    disbursed: cloneMoney(snapshot.disbursement),
  });
}

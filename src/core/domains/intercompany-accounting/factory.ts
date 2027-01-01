import { MajikMoney } from "@thezelijah/majik-money";
import { AccountingConflictError } from "../common/errors.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
} from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import type { AccountingPeriodReference } from "../accounting-foundations/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { IntercompanyAccountingValidationError } from "./errors.js";
import { INTERCOMPANY_ACCOUNTING_LIMITS } from "./types.js";
import type {
  IntercompanyBalanceConfirmation,
  IntercompanyBalanceIngestionResult,
  IntercompanyBalanceInput,
  IntercompanyBalanceMatch,
  IntercompanyBalanceSnapshot,
  IntercompanyConfirmationInput,
  IntercompanyConfirmationResult,
  IntercompanyLedgerSnapshot,
  IntercompanyLedgerSnapshotInput,
  IntercompanyReconciliationException,
  IntercompanySettlement,
  IntercompanySettlementInput,
  IntercompanySettlementResult,
} from "./types.js";

const MAX_BALANCES = INTERCOMPANY_ACCOUNTING_LIMITS.maxBalancesPerLedger;
const MAX_SETTLEMENTS = INTERCOMPANY_ACCOUNTING_LIMITS.maxSettlementsPerBalance;
const MAX_CONFIRMATIONS = INTERCOMPANY_ACCOUNTING_LIMITS.maxConfirmationsPerBalance;

type JournalExpectation = {
  readonly entityId: string;
  readonly bookId: string;
  readonly accountingBasisId: string;
  readonly accountId: string;
  readonly currencyCode: string;
  readonly accountingDate: AccountingDate;
  readonly side: "debit" | "credit";
  readonly amount: MajikMoney;
  readonly eventId: string;
};

function issue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  return cloneSubledgerMoney(amount);
}

function isSupportedCurrencyCode(value: unknown): value is string {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) return false;
  try {
    MajikMoney.fromMinor("0", value);
    return true;
  } catch {
    return false;
  }
}

function validateProvenanceRecord(
  provenance: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (provenance === null || typeof provenance !== "object") {
    issue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(provenance, path, issues);
  } catch {
    issue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function validatePeriod(
  period: AccountingPeriodReference,
  bookId: string,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (period === null || typeof period !== "object") {
    issue(issues, "required", path, "An explicit accounting-period snapshot is required.");
    return;
  }
  if (
    !isAccountingIdentifier(period.id) ||
    !isAccountingIdentifier(period.bookId) ||
    period.bookId !== bookId ||
    !isAccountingIdentifier(period.fiscalCalendarId) ||
    !isNonEmptyString(period.fiscalYearLabel, 64) ||
    !isPositiveSafeInteger(period.sequence) ||
    !isNonEmptyString(period.code, 64) ||
    !isNonEmptyString(period.name, 256) ||
    !isValidAccountingDate(period.startDateInclusive) ||
    !isValidAccountingDate(period.endDateExclusive) ||
    period.startDateInclusive >= period.endDateExclusive ||
    (period.kind !== "standard" && period.kind !== "adjustment") ||
    !isPositiveSafeInteger(period.version)
  ) {
    issue(issues, "invalid-value", path, "Accounting period must be a valid, versioned period for the exact ledger book.");
  }
}

function validatePolicy(
  policy: IntercompanyBalanceInput["policy"],
  input: Pick<IntercompanyBalanceInput, "entityId" | "bookId" | "accountingBasisId" | "accountingDate">,
  issues: AccountingValidationIssue[],
): void {
  if (policy === null || typeof policy !== "object") {
    issue(issues, "required", "policy", "An approved intercompany policy is required.");
    return;
  }
  if (
    policy.subjectCode !== "intercompany-accounting" ||
    policy.entityId !== input.entityId ||
    policy.bookId !== input.bookId ||
    policy.accountingBasisId !== input.accountingBasisId
  ) {
    issue(issues, "inconsistent", "policy", "Intercompany policy must match the exact entity, book, basis and subject.");
    return;
  }
  try {
    resolveAccountingPolicyReference([policy], {
      entityId: input.entityId,
      bookId: input.bookId,
      accountingBasisId: input.accountingBasisId,
      kind: policy.kind,
      subjectCode: "intercompany-accounting",
      asOfDate: input.accountingDate,
    });
  } catch {
    issue(issues, "inconsistent", "policy", "Intercompany policy must be approved and effective on the transaction date.");
  }
}

function validateJournalLink(
  link: SubledgerJournalLink,
  expected: JournalExpectation,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (link === null || typeof link !== "object") {
    issue(issues, "required", path, "Posted journal-link evidence is required.");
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
    issue(issues, "invalid-value", path, "Journal identity, provenance and posting actor are required.");
    return;
  }
  if (
    link.domain !== "intercompany-accounting" ||
    link.entityId !== expected.entityId ||
    link.bookId !== expected.bookId ||
    link.accountingBasisId !== expected.accountingBasisId ||
    link.accountId !== expected.accountId ||
    link.side !== expected.side ||
    link.currencyCode !== expected.currencyCode ||
    link.accountingDate !== expected.accountingDate ||
    provenance.eventId !== expected.eventId ||
    !isNonEmptyString(link.journalRequestFingerprint, 2_000) ||
    !isAccountingIdentifier(journal.journalId) ||
    !isAccountingIdentifier(journal.journalLineId) ||
    !isAccountingIdentifier(journal.postingBatchId) ||
    !isValidAccountingInstant(link.postedAt) ||
    !isNonEmptyString(actor.id, 128) ||
    !["user", "system", "service", "integration"].includes(actor.kind)
  ) {
    issue(issues, "inconsistent", path, "Journal link must match the intercompany scope, event, account, side, date and posted journal identity.");
  }
  if (
    !(link.amount instanceof MajikMoney) ||
    link.amount.currency.code !== expected.currencyCode ||
    !(expected.amount instanceof MajikMoney) ||
    link.amount.toMinorBigInt() !== expected.amount.toMinorBigInt()
  ) {
    issue(issues, "inconsistent", path + ".amount", "Journal-link amount must exactly equal the expected positive functional-currency amount.");
  }
  validateProvenanceRecord(provenance, path + ".provenance", issues);
}

function cloneJournalLink(link: SubledgerJournalLink): SubledgerJournalLink {
  return Object.freeze({
    ...link,
    amount: cloneMoney(link.amount),
    journal: Object.freeze({ ...link.journal }),
    provenance: cloneAndFreeze(link.provenance),
    postedBy: Object.freeze({ ...link.postedBy }),
  });
}

function cloneSettlement(settlement: IntercompanySettlement): IntercompanySettlement {
  return Object.freeze({
    ...settlement,
    amount: cloneMoney(settlement.amount),
    journalLink: cloneJournalLink(settlement.journalLink),
    provenance: cloneAndFreeze(settlement.provenance),
  });
}

function cloneConfirmation(confirmation: IntercompanyBalanceConfirmation): IntercompanyBalanceConfirmation {
  return Object.freeze({
    ...confirmation,
    confirmedAmount: cloneMoney(confirmation.confirmedAmount),
    provenance: cloneAndFreeze(confirmation.provenance),
  });
}

function cloneBalance(balance: IntercompanyBalanceSnapshot): IntercompanyBalanceSnapshot {
  return Object.freeze({
    ...balance,
    accountingPeriod: cloneAndFreeze(balance.accountingPeriod),
    originalAmount: cloneMoney(balance.originalAmount),
    outstandingAmount: cloneMoney(balance.outstandingAmount),
    journalLink: cloneJournalLink(balance.journalLink),
    sourceReference: cloneAndFreeze(balance.sourceReference),
    policy: cloneAndFreeze(balance.policy),
    settlements: Object.freeze(balance.settlements.map(cloneSettlement)),
    confirmations: Object.freeze(balance.confirmations.map(cloneConfirmation)),
  });
}

function sameAccountingPeriod(left: AccountingPeriodReference, right: AccountingPeriodReference): boolean {
  return left.id === right.id &&
    left.bookId === right.bookId &&
    left.fiscalCalendarId === right.fiscalCalendarId &&
    left.fiscalYearLabel === right.fiscalYearLabel &&
    left.sequence === right.sequence &&
    left.code === right.code &&
    left.name === right.name &&
    left.startDateInclusive === right.startDateInclusive &&
    left.endDateExclusive === right.endDateExclusive &&
    left.kind === right.kind &&
    left.version === right.version;
}

function samePeriodWindow(left: AccountingPeriodReference, right: AccountingPeriodReference): boolean {
  return left.startDateInclusive === right.startDateInclusive &&
    left.endDateExclusive === right.endDateExclusive;
}

function validateBalanceInputInternal(input: IntercompanyBalanceInput): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "balance", message: "Intercompany balance input must be an object." }]);
  }
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", "id", "Balance identifier is required and bounded.");
  if (!isNonEmptyString(input.transactionReference, 256)) issue(issues, "required", "transactionReference", "Shared transaction reference is required and bounded.");
  if (!isAccountingIdentifier(input.entityId)) issue(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  if (!isAccountingIdentifier(input.counterpartyEntityId) || input.entityId === input.counterpartyEntityId) {
    issue(issues, "inconsistent", "counterpartyEntityId", "A balance must identify a distinct reciprocal legal entity.");
  }
  if (!isAccountingIdentifier(input.bookId)) issue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(input.accountingBasisId)) issue(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!isAccountingIdentifier(input.accountId)) issue(issues, "invalid-format", "accountId", "Intercompany control-account identifier is malformed.");
  if (input.kind !== "receivable" && input.kind !== "payable") issue(issues, "unsupported-value", "kind", "Balance kind must be receivable or payable.");
  if (input.balanceSide !== "debit" && input.balanceSide !== "credit") issue(issues, "unsupported-value", "balanceSide", "Original journal side must be debit or credit.");
  if (!isSupportedCurrencyCode(input.currencyCode)) issue(issues, "invalid-format", "currencyCode", "Functional currency must be a supported three-letter code.");
  validatePeriod(input.accountingPeriod, input.bookId, "accountingPeriod", issues);
  if (!isValidAccountingDate(input.accountingDate)) issue(issues, "invalid-format", "accountingDate", "Original accounting date must be valid.");
  if (!isValidAccountingDate(input.asOfDate)) issue(issues, "invalid-format", "asOfDate", "Balance as-of date must be valid.");
  if (
    isValidAccountingDate(input.accountingDate) &&
    isValidAccountingDate(input.asOfDate) &&
    input.accountingPeriod !== null &&
    typeof input.accountingPeriod === "object" &&
    isValidAccountingDate(input.accountingPeriod.startDateInclusive) &&
    isValidAccountingDate(input.accountingPeriod.endDateExclusive) &&
    input.accountingPeriod.startDateInclusive < input.accountingPeriod.endDateExclusive
  ) {
    if (input.accountingDate > input.asOfDate) issue(issues, "inconsistent", "asOfDate", "Balance as-of date cannot precede the original accounting date.");
    if (
      input.asOfDate < input.accountingPeriod.startDateInclusive ||
      input.asOfDate >= input.accountingPeriod.endDateExclusive
    ) {
      issue(issues, "out-of-range", "accountingPeriod", "Balance as-of date must fall inside the selected accounting period.");
    }
  }
  if (!(input.originalAmount instanceof MajikMoney) || input.originalAmount.toMinorBigInt() <= 0n) {
    issue(issues, "out-of-range", "originalAmount", "Original intercompany amount must be a positive MajikMoney value.");
  } else if (input.originalAmount.currency.code !== input.currencyCode) {
    issue(issues, "inconsistent", "originalAmount", "Original amount currency must equal the book functional currency.");
  }
  validatePolicy(input.policy, input, issues);
  validateProvenanceRecord(input.sourceReference, "sourceReference", issues);
  if (input.originalAmount instanceof MajikMoney) {
    validateJournalLink(input.journalLink, {
      entityId: input.entityId,
      bookId: input.bookId,
      accountingBasisId: input.accountingBasisId,
      accountId: input.accountId,
      currencyCode: input.currencyCode,
      accountingDate: input.accountingDate,
      side: input.balanceSide,
      amount: input.originalAmount,
      eventId: input.sourceReference?.eventId ?? "",
    }, "journalLink", issues);
  }
  return Object.freeze(issues);
}

/** Validates the context, approved policy, source evidence, and original posted journal link. */
export function validateIntercompanyBalanceInput(
  input: IntercompanyBalanceInput,
): readonly AccountingValidationIssue[] {
  return validateBalanceInputInternal(input);
}

/** Creates a validated immutable source-side intercompany balance. */
export function createIntercompanyBalanceSnapshot(
  input: IntercompanyBalanceInput,
): IntercompanyBalanceSnapshot {
  const issues = validateBalanceInputInternal(input);
  if (issues.length > 0) throw new IntercompanyAccountingValidationError(issues);
  if (!(input.originalAmount instanceof MajikMoney)) {
    throw new IntercompanyAccountingValidationError([{
      code: "invalid-value",
      path: "originalAmount",
      message: "Original amount must be a MajikMoney instance.",
    }]);
  }
  return Object.freeze({
    ...input,
    accountingPeriod: cloneAndFreeze(input.accountingPeriod),
    originalAmount: cloneMoney(input.originalAmount),
    outstandingAmount: cloneMoney(input.originalAmount),
    journalLink: cloneJournalLink(input.journalLink),
    sourceReference: cloneAndFreeze(input.sourceReference),
    policy: cloneAndFreeze(input.policy),
    settlements: Object.freeze([]),
    confirmations: Object.freeze([]),
    version: 1,
  });
}

function validateSettlementAgainstBalance(
  balance: IntercompanyBalanceSnapshot,
  input: IntercompanySettlementInput,
  currentOutstandingMinorUnits: bigint,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (input === null || typeof input !== "object") {
    issue(issues, "required", path, "Settlement input must be an object.");
    return;
  }
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", path + ".id", "Settlement identifier is required and bounded.");
  if (!isNonEmptyString(input.idempotencyKey, 256)) issue(issues, "required", path + ".idempotencyKey", "Settlement idempotency key is required and bounded.");
  if (!isNonEmptyString(input.settlementReference, 512)) issue(issues, "required", path + ".settlementReference", "External settlement reference is required and bounded.");
  if (!isValidAccountingDate(input.settlementDate) ||
      input.settlementDate < balance.accountingDate ||
      input.settlementDate > balance.asOfDate) {
    issue(issues, "out-of-range", path + ".settlementDate", "Settlement date must be on or after the original transaction date and on or before the balance as-of date.");
  }
  if (!(input.amount instanceof MajikMoney) || input.amount.toMinorBigInt() <= 0n) {
    issue(issues, "out-of-range", path + ".amount", "Settlement amount must be a positive MajikMoney value.");
  } else {
    if (input.amount.currency.code !== balance.currencyCode) issue(issues, "inconsistent", path + ".amount", "Settlement currency must equal the intercompany balance currency.");
    if (input.amount.toMinorBigInt() > currentOutstandingMinorUnits) issue(issues, "out-of-range", path + ".amount", "Settlement cannot exceed the remaining intercompany balance.");
    validateJournalLink(input.journalLink, {
      entityId: balance.entityId,
      bookId: balance.bookId,
      accountingBasisId: balance.accountingBasisId,
      accountId: balance.accountId,
      currencyCode: balance.currencyCode,
      accountingDate: input.settlementDate,
      side: balance.balanceSide === "debit" ? "credit" : "debit",
      amount: input.amount,
      eventId: input.provenance?.eventId ?? "",
    }, path + ".journalLink", issues);
  }
  validateProvenanceRecord(input.provenance, path + ".provenance", issues);
}

function sameProvenance(left: SubledgerProvenance, right: SubledgerProvenance): boolean {
  return left.recordId === right.recordId &&
    left.recordVersion === right.recordVersion &&
    left.eventId === right.eventId &&
    left.sourceFingerprint === right.sourceFingerprint &&
    left.capturedAt === right.capturedAt &&
    left.capturedBy.id === right.capturedBy.id &&
    left.capturedBy.kind === right.capturedBy.kind &&
    left.capturedBy.displayName === right.capturedBy.displayName &&
    left.source.system === right.source.system &&
    left.source.type === right.source.type &&
    left.source.identifier === right.source.identifier &&
    left.source.version === right.source.version &&
    left.correlationId === right.correlationId;
}

function sameJournalLink(left: SubledgerJournalLink, right: SubledgerJournalLink): boolean {
  return left.domain === right.domain &&
    left.entityId === right.entityId &&
    left.bookId === right.bookId &&
    left.accountingBasisId === right.accountingBasisId &&
    left.accountId === right.accountId &&
    left.side === right.side &&
    left.currencyCode === right.currencyCode &&
    left.amount.currency.code === right.amount.currency.code &&
    left.amount.toMinorBigInt() === right.amount.toMinorBigInt() &&
    left.accountingDate === right.accountingDate &&
    left.journal.journalId === right.journal.journalId &&
    left.journal.journalLineId === right.journal.journalLineId &&
    left.journal.postingBatchId === right.journal.postingBatchId &&
    sameProvenance(left.provenance, right.provenance) &&
    left.journalRequestFingerprint === right.journalRequestFingerprint &&
    left.postedAt === right.postedAt &&
    left.postedBy.id === right.postedBy.id &&
    left.postedBy.kind === right.postedBy.kind &&
    left.postedBy.displayName === right.postedBy.displayName;
}

function sameSettlement(left: IntercompanySettlement, right: IntercompanySettlementInput): boolean {
  if (right === null || typeof right !== "object" ||
      !(right.amount instanceof MajikMoney) ||
      right.journalLink === null || typeof right.journalLink !== "object" ||
      right.journalLink.journal === null || typeof right.journalLink.journal !== "object" ||
      right.journalLink.amount === null || !(right.journalLink.amount instanceof MajikMoney) ||
      right.journalLink.provenance === null || typeof right.journalLink.provenance !== "object" ||
      right.journalLink.provenance.source === null || typeof right.journalLink.provenance.source !== "object" ||
      right.journalLink.provenance.capturedBy === null || typeof right.journalLink.provenance.capturedBy !== "object" ||
      right.journalLink.postedBy === null || typeof right.journalLink.postedBy !== "object" ||
      right.provenance === null || typeof right.provenance !== "object" ||
      right.provenance.source === null || typeof right.provenance.source !== "object" ||
      right.provenance.capturedBy === null || typeof right.provenance.capturedBy !== "object") return false;
  return left.id === right.id &&
    left.idempotencyKey === right.idempotencyKey &&
    left.settlementReference === right.settlementReference &&
    left.settlementDate === right.settlementDate &&
    left.amount.currency.code === right.amount.currency.code &&
    left.amount.toMinorBigInt() === right.amount.toMinorBigInt() &&
    sameProvenance(left.provenance, right.provenance) &&
    sameJournalLink(left.journalLink, right.journalLink);
}

/** Validates the complete balance snapshot and recomputes the remaining amount from its settlements. */
export function validateIntercompanyBalanceSnapshot(
  balance: IntercompanyBalanceSnapshot,
): readonly AccountingValidationIssue[] {
  if (balance === null || typeof balance !== "object") {
    return Object.freeze([{ code: "required", path: "balance", message: "Intercompany balance snapshot is required." }]);
  }
  const input: IntercompanyBalanceInput = {
    id: balance.id,
    transactionReference: balance.transactionReference,
    entityId: balance.entityId,
    counterpartyEntityId: balance.counterpartyEntityId,
    bookId: balance.bookId,
    accountingBasisId: balance.accountingBasisId,
    accountingPeriod: balance.accountingPeriod,
    accountId: balance.accountId,
    kind: balance.kind,
    balanceSide: balance.balanceSide,
    currencyCode: balance.currencyCode,
    accountingDate: balance.accountingDate,
    asOfDate: balance.asOfDate,
    originalAmount: balance.originalAmount,
    journalLink: balance.journalLink,
    sourceReference: balance.sourceReference,
    policy: balance.policy,
  };
  const issues = [...validateBalanceInputInternal(input)];
  if (issues.length > 0) return Object.freeze(issues);
  if (!isPositiveSafeInteger(balance.version)) issue(issues, "out-of-range", "version", "Intercompany balance version must be a positive safe integer.");
  if (!Array.isArray(balance.settlements) || balance.settlements.length > MAX_SETTLEMENTS) {
    issue(issues, "resource-limit", "settlements", "Settlement history must be an array within the configured limit.");
  }
  if (!Array.isArray(balance.confirmations) || balance.confirmations.length > MAX_CONFIRMATIONS) {
    issue(issues, "resource-limit", "confirmations", "Confirmation history must be an array within the configured limit.");
  }
  if (
    !Array.isArray(balance.settlements) ||
    !Array.isArray(balance.confirmations) ||
    balance.settlements.length > MAX_SETTLEMENTS ||
    balance.confirmations.length > MAX_CONFIRMATIONS
  ) return Object.freeze(issues);
  const expectedVersion = 1 + balance.settlements.length + balance.confirmations.length;
  if (balance.version !== expectedVersion) {
    issue(issues, "inconsistent", "version", "Balance version must equal the initial snapshot plus its append-only settlement and confirmation events.");
  }

  let remaining = balance.originalAmount instanceof MajikMoney ? balance.originalAmount.toMinorBigInt() : 0n;
  const settlementIds = new Set<string>();
  const idempotencyKeys = new Set<string>();
  const eventIds = new Set<string>([balance.sourceReference.eventId]);
  for (const [index, settlement] of balance.settlements.entries()) {
    const path = "settlements[" + index + "]";
    if (settlement === null || typeof settlement !== "object") {
      issue(issues, "invalid-value", path, "Settlement history entries must be objects.");
      continue;
    }
    if (settlement.provenance === null || typeof settlement.provenance !== "object") {
      issue(issues, "invalid-value", path + ".provenance", "Settlement source provenance is required.");
      continue;
    }
    if (settlementIds.has(settlement.id)) issue(issues, "duplicate", path + ".id", "Settlement IDs must be unique.");
    if (idempotencyKeys.has(settlement.idempotencyKey)) issue(issues, "duplicate", path + ".idempotencyKey", "Settlement idempotency keys must be unique.");
    if (eventIds.has(settlement.provenance.eventId)) issue(issues, "duplicate", path + ".provenance.eventId", "Settlement source event IDs must be unique.");
    settlementIds.add(settlement.id);
    idempotencyKeys.add(settlement.idempotencyKey);
    eventIds.add(settlement.provenance.eventId);
    validateSettlementAgainstBalance(balance, settlement, remaining, path, issues);
    if (settlement.amount instanceof MajikMoney && settlement.amount.currency.code === balance.currencyCode &&
        settlement.amount.toMinorBigInt() > 0n && settlement.amount.toMinorBigInt() <= remaining) {
      remaining -= settlement.amount.toMinorBigInt();
    }
  }
  if (!(balance.outstandingAmount instanceof MajikMoney) ||
      balance.outstandingAmount.currency.code !== balance.currencyCode ||
      balance.outstandingAmount.toMinorBigInt() !== remaining) {
    issue(issues, "inconsistent", "outstandingAmount", "Outstanding amount must equal the original amount less every valid retained settlement.");
  }

  const confirmationIds = new Set<string>();

  for (const [index, confirmation] of balance.confirmations.entries()) {
    const path = "confirmations[" + index + "]";
    if (confirmation === null || typeof confirmation !== "object") {
      issue(issues, "invalid-value", path, "Confirmation history entries must be objects.");
      continue;
    }
    if (confirmation.provenance === null || typeof confirmation.provenance !== "object") {
      issue(issues, "invalid-value", path + ".provenance", "Confirmation source provenance is required.");
      continue;
    }
    if (!isNonEmptyString(confirmation.id, 256) || confirmationIds.has(confirmation.id)) {
      issue(issues, "duplicate", path + ".id", "Confirmation IDs must be non-empty and unique.");
    }
    if (eventIds.has(confirmation.provenance.eventId)) {
      issue(issues, "duplicate", path + ".provenance.eventId", "Source event IDs must be unique across the balance, settlements, and confirmations.");
    }
    confirmationIds.add(confirmation.id);
    eventIds.add(confirmation.provenance.eventId);
    if (
      confirmation.confirmedByEntityId !== balance.counterpartyEntityId ||
      confirmation.asOfDate !== balance.asOfDate ||
      (confirmation.status !== "confirmed" && confirmation.status !== "disputed") ||
      !(confirmation.confirmedAmount instanceof MajikMoney) ||
      confirmation.confirmedAmount.currency.code !== balance.currencyCode ||
      confirmation.confirmedAmount.toMinorBigInt() < 0n
    ) {
      issue(issues, "inconsistent", path, "Confirmation must come from the named counterparty, use the same currency, and match the balance as-of date.");
    }
    validateProvenanceRecord(confirmation.provenance, path + ".provenance", issues);
  }
  return Object.freeze(issues);
}

/** Records a source-backed partial settlement; an identical retry is returned as replayed. */
export function recordIntercompanySettlement(
  balance: IntercompanyBalanceSnapshot,
  input: IntercompanySettlementInput,
): IntercompanySettlementResult {
  const existingIssues = validateIntercompanyBalanceSnapshot(balance);
  if (existingIssues.length > 0) throw new IntercompanyAccountingValidationError(existingIssues);
  if (input === null || typeof input !== "object") {
    throw new IntercompanyAccountingValidationError([{
      code: "required",
      path: "settlement",
      message: "Settlement input is required.",
    }]);
  }
  const matchingKey = balance.settlements.find((item) => item.idempotencyKey === input.idempotencyKey);
  if (matchingKey !== undefined) {
    if (sameSettlement(matchingKey, input)) return Object.freeze({ balance: cloneBalance(balance), outcome: "replayed" });
    throw new AccountingConflictError("Intercompany settlement idempotency key was reused with different content.", {
      balanceId: balance.id,
      idempotencyKey: input.idempotencyKey,
    });
  }
  if (balance.settlements.some((item) => item.provenance.eventId === input.provenance?.eventId) ||
      balance.confirmations.some((item) => item.provenance.eventId === input.provenance?.eventId) ||
      input.provenance?.eventId === balance.sourceReference.eventId) {
    throw new AccountingConflictError("Intercompany settlement source event was already recorded.", {
      balanceId: balance.id,
      eventId: input.provenance.eventId,
    });
  }
  if (balance.version >= Number.MAX_SAFE_INTEGER) {
    throw new IntercompanyAccountingValidationError([{
      code: "out-of-range",
      path: "version",
      message: "Intercompany balance version cannot be incremented safely.",
    }]);
  }
  if (balance.settlements.length >= MAX_SETTLEMENTS) {
    throw new IntercompanyAccountingValidationError([{
      code: "resource-limit",
      path: "settlements",
      message: "Intercompany settlement history has reached its configured limit.",
    }]);
  }
  if (balance.settlements.some((item) => item.id === input.id)) {
    throw new AccountingConflictError("Intercompany settlement ID was reused.", { balanceId: balance.id, settlementId: input.id });
  }
  const issues: AccountingValidationIssue[] = [];
  validateSettlementAgainstBalance(balance, input, balance.outstandingAmount.toMinorBigInt(), "settlement", issues);
  if (issues.length > 0) throw new IntercompanyAccountingValidationError(issues);
  if (!(input.amount instanceof MajikMoney)) {
    throw new IntercompanyAccountingValidationError([{
      code: "invalid-value",
      path: "settlement.amount",
      message: "Settlement amount must be a MajikMoney value.",
    }]);
  }
  const settlement = cloneSettlement(input);
  const remaining = balance.outstandingAmount.toMinorBigInt() - input.amount.toMinorBigInt();
  const updated: IntercompanyBalanceSnapshot = Object.freeze({
    ...cloneBalance(balance),
    outstandingAmount: cloneMoney(MajikMoney.fromMinor(remaining.toString(), balance.currencyCode)),
    settlements: Object.freeze([...balance.settlements.map(cloneSettlement), settlement]),
    version: balance.version + 1,
  });
  return Object.freeze({ balance: updated, outcome: "settled" });
}

function sameConfirmation(left: IntercompanyBalanceConfirmation, right: IntercompanyConfirmationInput): boolean {
  if (right === null || typeof right !== "object" ||
      !(right.confirmedAmount instanceof MajikMoney) ||
      right.provenance === null || typeof right.provenance !== "object" ||
      right.provenance.source === null || typeof right.provenance.source !== "object" ||
      right.provenance.capturedBy === null || typeof right.provenance.capturedBy !== "object") return false;
  return left.id === right.id &&
    left.confirmedByEntityId === right.confirmedByEntityId &&
    left.confirmedAmount.currency.code === right.confirmedAmount.currency.code &&
    left.confirmedAmount.toMinorBigInt() === right.confirmedAmount.toMinorBigInt() &&
    left.asOfDate === right.asOfDate &&
    left.status === right.status &&
    sameProvenance(left.provenance, right.provenance);
}

/** Appends a counterparty confirmation/dispute without changing the entity's recorded balance. */
export function recordIntercompanyConfirmation(
  balance: IntercompanyBalanceSnapshot,
  input: IntercompanyConfirmationInput,
): IntercompanyConfirmationResult {
  const existingIssues = validateIntercompanyBalanceSnapshot(balance);
  if (existingIssues.length > 0) throw new IntercompanyAccountingValidationError(existingIssues);
  if (input === null || typeof input !== "object") {
    throw new IntercompanyAccountingValidationError([{
      code: "required",
      path: "confirmation",
      message: "Confirmation input is required.",
    }]);
  }
  const matchingEvent = balance.confirmations.find((item) => item.provenance.eventId === input.provenance?.eventId);
  if (matchingEvent !== undefined) {
    if (sameConfirmation(matchingEvent, input)) return Object.freeze({ balance: cloneBalance(balance), outcome: "replayed" });
    throw new AccountingConflictError("Intercompany confirmation source event was reused with different content.", {
      balanceId: balance.id,
      eventId: input.provenance.eventId,
    });
  }
  if (balance.confirmations.some((item) => item.id === input.id)) {
    throw new AccountingConflictError("Intercompany confirmation ID was reused.", { balanceId: balance.id, confirmationId: input.id });
  }
  if (balance.confirmations.some((item) => item.provenance.eventId === input.provenance?.eventId) ||
      input.provenance?.eventId === balance.sourceReference.eventId ||
      balance.settlements.some((item) => item.provenance.eventId === input.provenance?.eventId)) {
    throw new AccountingConflictError("Intercompany confirmation source event was already recorded.", {
      balanceId: balance.id,
      eventId: input.provenance?.eventId ?? "",
    });
  }
  if (balance.confirmations.length >= MAX_CONFIRMATIONS) {
    throw new IntercompanyAccountingValidationError([{
      code: "resource-limit",
      path: "confirmations",
      message: "Intercompany confirmation history has reached its configured limit.",
    }]);
  }
  if (balance.version >= Number.MAX_SAFE_INTEGER) {
    throw new IntercompanyAccountingValidationError([{
      code: "out-of-range",
      path: "version",
      message: "Intercompany balance version cannot be incremented safely.",
    }]);
  }
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", "confirmation.id", "Confirmation identifier is required and bounded.");
  if (input.confirmedByEntityId !== balance.counterpartyEntityId) issue(issues, "inconsistent", "confirmation.confirmedByEntityId", "Only the named counterparty may confirm this balance.");
  if (input.asOfDate !== balance.asOfDate) issue(issues, "inconsistent", "confirmation.asOfDate", "Confirmation must refer to the exact balance as-of date.");
  if (input.status !== "confirmed" && input.status !== "disputed") issue(issues, "unsupported-value", "confirmation.status", "Confirmation status must be confirmed or disputed.");
  if (!(input.confirmedAmount instanceof MajikMoney) ||
      input.confirmedAmount.currency.code !== balance.currencyCode ||
      input.confirmedAmount.toMinorBigInt() < 0n) {
    issue(issues, "inconsistent", "confirmation.confirmedAmount", "Counterparty amount must be non-negative MajikMoney in the balance currency.");
  }
  validateProvenanceRecord(input.provenance, "confirmation.provenance", issues);
  if (issues.length > 0) throw new IntercompanyAccountingValidationError(issues);
  const confirmation = cloneConfirmation(input);
  return Object.freeze({
    balance: Object.freeze({
      ...cloneBalance(balance),
      confirmations: Object.freeze([...balance.confirmations.map(cloneConfirmation), confirmation]),
      version: balance.version + 1,
    }),
    outcome: "recorded",
  });
}

/** Creates an empty immutable source-ingestion scope for one entity/book/basis/period. */
export function createIntercompanyLedgerSnapshot(
  input: IntercompanyLedgerSnapshotInput,
): IntercompanyLedgerSnapshot {
  if (
    input === null || typeof input !== "object" ||
    !isNonEmptyString(input.id, 256) ||
    !isAccountingIdentifier(input.entityId) ||
    !isAccountingIdentifier(input.bookId) ||
    !isAccountingIdentifier(input.accountingBasisId) ||
    !isSupportedCurrencyCode(input.functionalCurrencyCode)
  ) {
    throw new IntercompanyAccountingValidationError([{
      code: "invalid-value",
      path: "ledger",
      message: "Ledger snapshot requires a bounded ID and valid entity, book and basis identifiers.",
    }]);
  }
  const issues: AccountingValidationIssue[] = [];
  validatePeriod(input.accountingPeriod, input.bookId, "accountingPeriod", issues);
  if (
    !isValidAccountingDate(input.asOfDate) ||
    input.accountingPeriod === null ||
    typeof input.accountingPeriod !== "object" ||
    !isValidAccountingDate(input.accountingPeriod.startDateInclusive) ||
    !isValidAccountingDate(input.accountingPeriod.endDateExclusive) ||
    input.accountingPeriod.startDateInclusive >= input.accountingPeriod.endDateExclusive ||
    input.asOfDate < input.accountingPeriod.startDateInclusive ||
    input.asOfDate >= input.accountingPeriod.endDateExclusive
  ) {
    issue(issues, "out-of-range", "asOfDate", "Ledger as-of date must fall inside a valid selected accounting period.");
  }
  if (issues.length > 0) throw new IntercompanyAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    functionalCurrencyCode: input.functionalCurrencyCode,
    asOfDate: input.asOfDate,
    accountingPeriod: cloneAndFreeze(input.accountingPeriod),
    balances: Object.freeze([]),
    version: 1,
  });
}

/** Validates the entity/book/basis/period scope and complete imported balance history. */
export function validateIntercompanyLedgerSnapshot(
  ledger: IntercompanyLedgerSnapshot,
): readonly AccountingValidationIssue[] {
  if (ledger === null || typeof ledger !== "object") {
    return Object.freeze([{ code: "required", path: "ledger", message: "Intercompany ledger snapshot is required." }]);
  }
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(ledger.id, 256)) issue(issues, "required", "id", "Ledger snapshot identifier is required.");
  if (!isAccountingIdentifier(ledger.entityId)) issue(issues, "invalid-format", "entityId", "Ledger entity identifier is malformed.");
  if (!isAccountingIdentifier(ledger.bookId)) issue(issues, "invalid-format", "bookId", "Ledger book identifier is malformed.");
  if (!isAccountingIdentifier(ledger.accountingBasisId)) issue(issues, "invalid-format", "accountingBasisId", "Ledger accounting-basis identifier is malformed.");
  if (!isSupportedCurrencyCode(ledger.functionalCurrencyCode)) issue(issues, "invalid-format", "functionalCurrencyCode", "Ledger functional currency must be supported.");
  validatePeriod(ledger.accountingPeriod, ledger.bookId, "accountingPeriod", issues);
  if (
    !isValidAccountingDate(ledger.asOfDate) ||
    ledger.accountingPeriod === null ||
    typeof ledger.accountingPeriod !== "object" ||
    !isValidAccountingDate(ledger.accountingPeriod.startDateInclusive) ||
    !isValidAccountingDate(ledger.accountingPeriod.endDateExclusive) ||
    ledger.accountingPeriod.startDateInclusive >= ledger.accountingPeriod.endDateExclusive ||
    ledger.asOfDate < ledger.accountingPeriod.startDateInclusive ||
    ledger.asOfDate >= ledger.accountingPeriod.endDateExclusive
  ) {
    issue(issues, "out-of-range", "asOfDate", "Ledger as-of date must fall inside a valid selected accounting period.");
  }
  if (!isPositiveSafeInteger(ledger.version)) issue(issues, "out-of-range", "version", "Ledger snapshot version must be a positive safe integer.");
  if (issues.length > 0) return Object.freeze(issues);
  if (!Array.isArray(ledger.balances) || ledger.balances.length > MAX_BALANCES) {
    issue(issues, "resource-limit", "balances", "Intercompany balance history must be an array within the configured limit.");
    return Object.freeze(issues);
  }
  const balanceIds = new Set<string>();
  const eventIds = new Set<string>();
  for (const [index, balance] of ledger.balances.entries()) {
    const path = "balances[" + index + "]";
    const balanceIssues = validateIntercompanyBalanceSnapshot(balance);
    issues.push(...balanceIssues.map((item) => ({
      ...item,
      path: path + "." + item.path,
    })));
    if (balance === null || typeof balance !== "object" || balanceIssues.length > 0) continue;
    if (
      balance.entityId !== ledger.entityId ||
      balance.bookId !== ledger.bookId ||
      balance.accountingBasisId !== ledger.accountingBasisId ||
      !sameAccountingPeriod(balance.accountingPeriod, ledger.accountingPeriod) ||
      balance.asOfDate !== ledger.asOfDate ||
      balance.currencyCode !== ledger.functionalCurrencyCode
    ) {
      issue(issues, "inconsistent", path, "Imported balance must match the exact ledger entity, book, basis and period.");
    }
    if (balanceIds.has(balance.id)) issue(issues, "duplicate", path + ".id", "Balance identifiers must be unique within the ledger snapshot.");
    if (eventIds.has(balance.sourceReference.eventId)) issue(issues, "duplicate", path + ".sourceReference.eventId", "Original source event IDs must be unique within the ledger snapshot.");
    balanceIds.add(balance.id);
    eventIds.add(balance.sourceReference.eventId);
  }
  return Object.freeze(issues);
}

function sameBalanceBase(left: IntercompanyBalanceSnapshot, right: IntercompanyBalanceSnapshot): boolean {
  return left.id === right.id &&
    left.transactionReference === right.transactionReference &&
    left.entityId === right.entityId &&
    left.counterpartyEntityId === right.counterpartyEntityId &&
    left.bookId === right.bookId &&
    left.accountingBasisId === right.accountingBasisId &&
    sameAccountingPeriod(left.accountingPeriod, right.accountingPeriod) &&
    left.accountId === right.accountId &&
    left.kind === right.kind &&
    left.balanceSide === right.balanceSide &&
    left.currencyCode === right.currencyCode &&
    left.accountingDate === right.accountingDate &&
    left.asOfDate === right.asOfDate &&
    left.originalAmount.currency.code === right.originalAmount.currency.code &&
    left.originalAmount.toMinorBigInt() === right.originalAmount.toMinorBigInt() &&
    sameProvenance(left.sourceReference, right.sourceReference) &&
    sameJournalLink(left.journalLink, right.journalLink) &&
    left.policy.id === right.policy.id &&
    left.policy.version === right.policy.version;
}

function sameImportedBalance(left: IntercompanyBalanceSnapshot, right: IntercompanyBalanceSnapshot): boolean {
  return sameBalanceBase(left, right) &&
    left.version === right.version &&
    left.outstandingAmount.currency.code === right.outstandingAmount.currency.code &&
    left.outstandingAmount.toMinorBigInt() === right.outstandingAmount.toMinorBigInt() &&
    left.settlements.length === right.settlements.length &&
    left.settlements.every((item, index) => {
      const candidate = right.settlements[index];
      return candidate !== undefined && sameSettlement(item, candidate);
    }) &&
    left.confirmations.length === right.confirmations.length &&
    left.confirmations.every((item, index) => {
      const candidate = right.confirmations[index];
      return candidate !== undefined && sameConfirmation(item, candidate);
    });
}

function isAppendOnlyBalanceUpdate(
  previous: IntercompanyBalanceSnapshot,
  next: IntercompanyBalanceSnapshot,
): boolean {
  return sameBalanceBase(previous, next) &&
    next.version > previous.version &&
    next.settlements.length >= previous.settlements.length &&
    previous.settlements.every((item, index) => {
      const candidate = next.settlements[index];
      return candidate !== undefined && sameSettlement(item, candidate);
    }) &&
    next.confirmations.length >= previous.confirmations.length &&
    previous.confirmations.every((item, index) => {
      const candidate = next.confirmations[index];
      return candidate !== undefined && sameConfirmation(item, candidate);
    });
}

/** Imports or advances one validated balance; successor history is append-only and identical replay is idempotent. */
export function recordIntercompanyBalance(
  ledger: IntercompanyLedgerSnapshot,
  balance: IntercompanyBalanceSnapshot,
): IntercompanyBalanceIngestionResult {
  const ledgerIssues = validateIntercompanyLedgerSnapshot(ledger);
  if (ledgerIssues.length > 0) throw new IntercompanyAccountingValidationError(ledgerIssues);
  const balanceIssues = validateIntercompanyBalanceSnapshot(balance);
  if (balanceIssues.length > 0) throw new IntercompanyAccountingValidationError(balanceIssues);
  if (
    balance.entityId !== ledger.entityId ||
    balance.bookId !== ledger.bookId ||
    balance.accountingBasisId !== ledger.accountingBasisId ||
    !sameAccountingPeriod(balance.accountingPeriod, ledger.accountingPeriod) ||
    balance.asOfDate !== ledger.asOfDate ||
    balance.currencyCode !== ledger.functionalCurrencyCode
  ) {
    throw new IntercompanyAccountingValidationError([{
      code: "inconsistent",
      path: "balance",
      message: "Balance must match the ledger entity, book, basis and exact accounting period.",
    }]);
  }
  const existingIndex = ledger.balances.findIndex((item) => item.id === balance.id);
  if (existingIndex >= 0) {
    const existing = ledger.balances[existingIndex];
    if (existing === undefined) {
      throw new IntercompanyAccountingValidationError([{
        code: "missing-reference",
        path: "ledger.balances[" + existingIndex + "]",
        message: "Existing ledger balance could not be resolved.",
      }]);
    }
    if (sameImportedBalance(existing, balance)) {
      return Object.freeze({ ledger: cloneLedger(ledger), outcome: "replayed" });
    }
    if (!isAppendOnlyBalanceUpdate(existing, balance)) {
      throw new AccountingConflictError("Intercompany balance ID was reused with altered source data or non-append-only history.", {
        ledgerId: ledger.id,
        balanceId: balance.id,
      });
    }
    if (ledger.version >= Number.MAX_SAFE_INTEGER) {
      throw new IntercompanyAccountingValidationError([{
        code: "out-of-range",
        path: "version",
        message: "Intercompany ledger version cannot be incremented safely.",
      }]);
    }
    const ledgerSnapshot = cloneLedger(ledger);
    const balances = ledger.balances.map((item, index) =>
      index === existingIndex ? cloneBalance(balance) : cloneBalance(item));
    return Object.freeze({
      ledger: Object.freeze({
        ...ledgerSnapshot,
        balances: Object.freeze(balances),
        version: ledger.version + 1,
      }),
      outcome: "updated",
    });
  }
  if (ledger.balances.some((item) => item.sourceReference.eventId === balance.sourceReference.eventId)) {
    throw new AccountingConflictError("Intercompany source event was already imported under another balance ID.", {
      ledgerId: ledger.id,
      eventId: balance.sourceReference.eventId,
    });
  }
  if (ledger.balances.length >= MAX_BALANCES || ledger.version >= Number.MAX_SAFE_INTEGER) {
    throw new IntercompanyAccountingValidationError([{
      code: "resource-limit",
      path: "balances",
      message: "Intercompany ledger balance or version limit has been reached.",
    }]);
  }
  return Object.freeze({
    ledger: Object.freeze({
      ...cloneLedger(ledger),
      balances: Object.freeze([...ledger.balances.map(cloneBalance), cloneBalance(balance)]),
      version: ledger.version + 1,
    }),
    outcome: "imported",
  });
}

function cloneLedger(ledger: IntercompanyLedgerSnapshot): IntercompanyLedgerSnapshot {
  return Object.freeze({
    ...ledger,
    accountingPeriod: cloneAndFreeze(ledger.accountingPeriod),
    balances: Object.freeze(ledger.balances.map(cloneBalance)),
  });
}

function latestConfirmation(
  balance: IntercompanyBalanceSnapshot,
): IntercompanyBalanceConfirmation | undefined {
  return balance.confirmations[balance.confirmations.length - 1];
}

/** Compares reciprocal balances without netting, translating currency, or hiding confirmation exceptions. */
export function matchIntercompanyBalances(
  left: IntercompanyBalanceSnapshot,
  right: IntercompanyBalanceSnapshot,
): IntercompanyBalanceMatch {
  const leftIssues = validateIntercompanyBalanceSnapshot(left);
  const rightIssues = validateIntercompanyBalanceSnapshot(right);
  if (leftIssues.length > 0 || rightIssues.length > 0) {
    throw new IntercompanyAccountingValidationError([...leftIssues, ...rightIssues]);
  }
  const exceptions: IntercompanyReconciliationException[] = [];
  let status: IntercompanyBalanceMatch["status"] = "matched";
  let varianceMinorUnits: string | undefined;

  const reciprocalContextMatches =
    left.entityId === right.counterpartyEntityId &&
    right.entityId === left.counterpartyEntityId &&
    left.transactionReference === right.transactionReference &&
    left.kind !== right.kind;
  const periodMatches =
    samePeriodWindow(left.accountingPeriod, right.accountingPeriod) &&
    left.asOfDate === right.asOfDate;
  const currencyMatches = left.currencyCode === right.currencyCode;

  if (!reciprocalContextMatches) {
    status = "context-mismatch";
    exceptions.push({
      code: "context-mismatch",
      message: "Balances must identify reciprocal entities, the same transaction reference, and opposite receivable/payable perspectives.",
    });
  }
  if (!periodMatches) {
    if (status === "matched") status = "period-mismatch";
    exceptions.push({
      code: "period-mismatch",
      message: "Reciprocal balances must use the same accounting-period date window and as-of date.",
    });
  }
  if (!currencyMatches) {
    if (status === "matched") status = "currency-mismatch";
    exceptions.push({
      code: "currency-mismatch",
      message: "Reciprocal balances in different currencies cannot be compared without an explicit translation process.",
    });
  }
  if (reciprocalContextMatches && periodMatches && currencyMatches) {
    const variance = right.outstandingAmount.toMinorBigInt() - left.outstandingAmount.toMinorBigInt();
    varianceMinorUnits = variance.toString();
    if (variance !== 0n) {
      status = "out-of-balance";
      exceptions.push({
        code: "out-of-balance",
        message: "Reciprocal outstanding amounts differ; the exact right-minus-left variance is retained.",
      });
    }
  }

  const leftConfirmation = latestConfirmation(left);
  const rightConfirmation = latestConfirmation(right);
  let confirmationStatus: IntercompanyBalanceMatch["confirmationStatus"] = "pending";
  if (leftConfirmation?.status === "disputed" || rightConfirmation?.status === "disputed") {
    confirmationStatus = "disputed";
    exceptions.push({
      code: "confirmation-disputed",
      message: "At least one counterparty confirmation disputes the recorded balance.",
    });
  } else if (leftConfirmation === undefined || rightConfirmation === undefined) {
    confirmationStatus = "pending";
    exceptions.push({
      code: "confirmation-pending",
      message: "Both reciprocal balance snapshots require a counterparty confirmation for this as-of date.",
    });
  } else {
    const leftMatches = leftConfirmation.confirmedAmount.currency.code === left.currencyCode &&
      leftConfirmation.confirmedAmount.toMinorBigInt() === left.outstandingAmount.toMinorBigInt();
    const rightMatches = rightConfirmation.confirmedAmount.currency.code === right.currencyCode &&
      rightConfirmation.confirmedAmount.toMinorBigInt() === right.outstandingAmount.toMinorBigInt();
    if (leftMatches && rightMatches) {
      confirmationStatus = "confirmed";
    } else {
      confirmationStatus = "mismatch";
      exceptions.push({
        code: "confirmation-mismatch",
        message: "One or both confirmed amounts do not equal the corresponding recorded outstanding balance.",
      });
    }
  }

  return Object.freeze({
    status,
    ...(varianceMinorUnits === undefined ? {} : { varianceMinorUnits }),
    confirmationStatus,
    exceptions: Object.freeze(exceptions.map((exception) => Object.freeze(exception))),
    left: cloneBalance(left),
    right: cloneBalance(right),
  });
}

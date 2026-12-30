import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue, AccountingCurrencyCode } from "../common/types.js";
import type {
  AccountingSubledgerDomain, OpenItemInput, OpenItemSnapshot, OpenItemAllocationInput,
  OpenItemAllocationResult, OpenItemAgingSummary, OpenItemAgingBuckets, SubledgerControlBalance,
} from "./types.js";
import { createSubledgerControlBalance, cloneSubledgerMoney, validateProvenance, validateSubledgerMoney } from "./factory.js";
import { SubledgerValidationError } from "./errors.js";

/** Maximum open items processed by one aging or control-balance calculation. */
export const MAX_OPEN_ITEMS = 100_000;

/** Creates an immutable receivable or payable open-item snapshot. */
export function createOpenItem<Domain extends "accounts-receivable" | "accounts-payable">(
  domain: Domain,
  input: OpenItemInput,
): OpenItemSnapshot<Domain> {
  const issues: AccountingValidationIssue[] = [];
  validateOpenItemInput(domain, input, issues);
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const originalAmount = cloneSubledgerMoney(input.amount);
  return Object.freeze({
    id: input.id.trim(),
    domain,
    bookId: input.bookId,
    entityId: input.entityId,
    accountingBasisId: input.accountingBasisId,
    controlAccountId: input.controlAccountId,
    partyReference: Object.freeze({ ...input.partyReference }),
    documentReference: input.documentReference.trim(),
    documentDate: input.documentDate,
    dueDate: input.dueDate,
    originalAmount,
    outstandingAmount: cloneSubledgerMoney(input.amount),
    currencyCode: input.amount.currency.code as AccountingCurrencyCode,
    status: "open",
    allocations: Object.freeze([]),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  }) as OpenItemSnapshot<Domain>;
}

/**
 * Applies a customer receipt or supplier payment allocation to an open item.
 *
 * An identical idempotency-key replay is accepted without changing the snapshot. Reusing
 * the same key with a different amount, date, source, or settlement reference is rejected.
 *
 * @param item Previously created immutable open-item snapshot.
 * @param allocation Caller-supplied settlement allocation and source event.
 * @returns Updated snapshot and whether the request was applied or replayed.
 */
export function allocateOpenItem<Domain extends "accounts-receivable" | "accounts-payable">(
  item: OpenItemSnapshot<Domain>,
  allocation: OpenItemAllocationInput,
): OpenItemAllocationResult<Domain> {
  const issues: AccountingValidationIssue[] = [];
  validateAllocation(item, allocation, issues);
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  const existing = item.allocations.find((entry) => entry.idempotencyKey === allocation.idempotencyKey);
  if (existing !== undefined) {
    const same = existing.id === allocation.id &&
      existing.amount.toMinorBigInt() === allocation.amount.toMinorBigInt() &&
      existing.settlementDate === allocation.settlementDate &&
      existing.settlementReference === allocation.settlementReference &&
      existing.provenance.sourceFingerprint === allocation.provenance.sourceFingerprint &&
      existing.provenance.eventId === allocation.provenance.eventId;
    if (!same) throw new SubledgerValidationError([issue("allocation.idempotencyKey", "Idempotency key was reused with a different settlement payload.")]);
    return Object.freeze({ item, outcome: "replayed" });
  }
  if (item.allocations.some((entry) => entry.id === allocation.id)) {
    throw new SubledgerValidationError([issue("allocation.id", "Allocation identifier is already used by another event.")]);
  }
  const remaining = item.outstandingAmount.toMinorBigInt() - allocation.amount.toMinorBigInt();
  if (remaining < 0n) throw new SubledgerValidationError([issue("allocation.amount", "Settlement allocation cannot exceed the outstanding item balance.")]);
  const nextAllocation = Object.freeze({
    id: allocation.id.trim(),
    idempotencyKey: allocation.idempotencyKey.trim(),
    amount: cloneSubledgerMoney(allocation.amount),
    settlementDate: allocation.settlementDate,
    settlementReference: allocation.settlementReference.trim(),
    provenance: Object.freeze({ ...allocation.provenance, source: Object.freeze({ ...allocation.provenance.source }), capturedBy: Object.freeze({ ...allocation.provenance.capturedBy }) }),
  });
  const next = Object.freeze({
    ...item,
    outstandingAmount: MajikMoney.fromMinor(remaining.toString(), item.currencyCode),
    status: remaining === 0n ? "settled" : "partially-settled",
    allocations: Object.freeze([...item.allocations, nextAllocation]),
    version: item.version + 1,
  }) as OpenItemSnapshot<Domain>;
  Object.freeze(next.outstandingAmount);
  return Object.freeze({ item: next, outcome: "allocated" });
}

/** Calculates deterministic aging buckets for open receivable or payable items. */
export function calculateOpenItemAging<Domain extends "accounts-receivable" | "accounts-payable">(
  items: readonly OpenItemSnapshot<Domain>[],
  asOfDate: OpenItemSnapshot<Domain>["documentDate"],
): readonly OpenItemAgingSummary[] {
  if (!isValidAccountingDate(asOfDate)) throw new SubledgerValidationError([issue("asOfDate", "Aging date must be a valid accounting date.")]);
  if (items.length > MAX_OPEN_ITEMS) throw new SubledgerValidationError([issue("items", "Aging calculation exceeds the supported item limit.")]);
  const grouped = new Map<string, { domain: Domain; currencyCode: AccountingCurrencyCode; totals: bigint[]; count: number }>();
  for (const [index, item] of items.entries()) {
    if (item.domain !== items[0]?.domain || item.currencyCode !== item.outstandingAmount.currency.code) {
      throw new SubledgerValidationError([issue(`items[${index}]`, "Aging input must contain one subledger domain and internally consistent currencies.")]);
    }
    if (item.documentDate > asOfDate) continue;
    const key = item.currencyCode;
    let group = grouped.get(key);
    if (group === undefined) {
      group = { domain: item.domain, currencyCode: item.currencyCode, totals: [0n, 0n, 0n, 0n, 0n], count: 0 };
      grouped.set(key, group);
    }
    const outstanding = item.outstandingAmount.toMinorBigInt();
    if (outstanding <= 0n) continue;
    const daysPastDue = calendarDayDifference(item.dueDate, asOfDate);
    const bucket = daysPastDue <= 0 ? 0 : daysPastDue <= 30 ? 1 : daysPastDue <= 60 ? 2 : daysPastDue <= 90 ? 3 : 4;
    const prior = group.totals[bucket];
    if (prior === undefined) throw new Error("Aging bucket index is outside the fixed bucket range.");
    group.totals[bucket] = prior + outstanding;
    group.count += 1;
  }
  const output: OpenItemAgingSummary[] = [...grouped.values()].sort((a, b) => a.currencyCode.localeCompare(b.currencyCode)).map((group) => {
    const money = (index: number) => MajikMoney.fromMinor((group.totals[index] ?? 0n).toString(), group.currencyCode);
    const buckets: OpenItemAgingBuckets = Object.freeze({
      notDue: money(0), days1To30: money(1), days31To60: money(2), days61To90: money(3), over90Days: money(4),
    });
    for (const amount of Object.values(buckets)) Object.freeze(amount);
    return Object.freeze({ domain: group.domain, currencyCode: group.currencyCode, buckets, openItemCount: group.count, asOfDate });
  });
  return Object.freeze(output);
}

/** Calculates signed debit-positive/credit-negative control balances from open items. */
export function calculateOpenItemControlBalances<Domain extends "accounts-receivable" | "accounts-payable">(
  items: readonly OpenItemSnapshot<Domain>[],
  asOfDate: OpenItemSnapshot<Domain>["documentDate"],
): readonly SubledgerControlBalance[] {
  if (!isValidAccountingDate(asOfDate)) throw new SubledgerValidationError([issue("asOfDate", "Control-balance date must be valid.")]);
  if (items.length > MAX_OPEN_ITEMS) throw new SubledgerValidationError([issue("items", "Control-balance calculation exceeds the supported item limit.")]);
  const grouped = new Map<string, { item: OpenItemSnapshot<Domain>; minor: bigint; refs: OpenItemSnapshot<Domain>["provenance"][] }>();
  for (const item of items) {
    if (item.domain !== items[0]?.domain) throw new SubledgerValidationError([issue("items", "A control-balance calculation must contain one subledger domain.")]);
    if (item.documentDate > asOfDate) continue;
    const key = [item.bookId, item.entityId, item.accountingBasisId, item.controlAccountId, item.currencyCode].join("\u0000");
    let group = grouped.get(key);
    if (group === undefined) {
      group = { item, minor: 0n, refs: [] };
      grouped.set(key, group);
    }
    const balance = item.outstandingAmount.toMinorBigInt();
    group.minor += item.domain === "accounts-receivable" ? balance : -balance;
    group.refs.push(item.provenance);
  }
  return Object.freeze([...grouped.entries()].map(([key, group]) => {
    const identity = key.split("\u0000");
    const refs = Object.freeze(group.refs);
    const fingerprint = refs.map((ref) => `${ref.recordId}:${ref.recordVersion}:${ref.sourceFingerprint}`).sort().join("|");
    const result = createSubledgerControlBalance({
      domain: group.item.domain,
      bookId: group.item.bookId,
      entityId: group.item.entityId,
      accountingBasisId: group.item.accountingBasisId,
      controlAccountId: group.item.controlAccountId,
      currencyCode: group.item.currencyCode,
      asOfDate,
      balanceMinorUnits: group.minor.toString(),
      sourceRecordCount: Math.max(1, refs.length),
      sourceFingerprint: fingerprint || identity.join(":"),
      sourceReferences: refs,
    });
    return result;
  }));
}

function validateOpenItemInput(domain: string, input: OpenItemInput, issues: AccountingValidationIssue[]): void {
  if (!isNonEmptyString(input.id, 256)) issues.push(issue("id", "Open-item identifier is required."));
  if (!isNonEmptyString(input.documentReference, 256)) issues.push(issue("documentReference", "Source document reference is required."));
  if (!isNonEmptyString(input.partyReference.system, 128) || !isNonEmptyString(input.partyReference.type, 128) || !isNonEmptyString(input.partyReference.identifier, 256)) issues.push(issue("partyReference", "Customer or supplier source reference is incomplete."));
  if (!isValidAccountingDate(input.documentDate)) issues.push(issue("documentDate", "Document date must be valid."));
  if (!isValidAccountingDate(input.dueDate)) issues.push(issue("dueDate", "Due date must be valid."));
  if (input.dueDate < input.documentDate) issues.push(issue("dueDate", "Due date cannot precede the document date."));
  validateSubledgerMoney(input.amount, undefined, "amount", issues);
  validateProvenance(input.provenance, "provenance", issues);
  if (domain !== "accounts-receivable" && domain !== "accounts-payable") issues.push(issue("domain", "Open item domain must be receivable or payable."));
}

function validateAllocation<Domain extends "accounts-receivable" | "accounts-payable">(
  item: OpenItemSnapshot<Domain>,
  allocation: OpenItemAllocationInput,
  issues: AccountingValidationIssue[],
): void {
  if (!isNonEmptyString(allocation.id, 256)) issues.push(issue("allocation.id", "Allocation identifier is required."));
  if (!isNonEmptyString(allocation.idempotencyKey, 256)) issues.push(issue("allocation.idempotencyKey", "Idempotency key is required."));
  if (!isNonEmptyString(allocation.settlementReference, 256)) issues.push(issue("allocation.settlementReference", "Settlement reference is required."));
  if (!isValidAccountingDate(allocation.settlementDate)) issues.push(issue("allocation.settlementDate", "Settlement date must be valid."));
  if (allocation.settlementDate < item.documentDate) issues.push(issue("allocation.settlementDate", "Settlement date cannot precede the source document date."));
  validateSubledgerMoney(allocation.amount, item.currencyCode, "allocation.amount", issues);
  validateProvenance(allocation.provenance, "allocation.provenance", issues);
  if (item.status === "settled") issues.push(issue("item.status", "A settled item cannot accept another allocation."));
}

function calendarDayDifference(dueDate: string, asOfDate: string): number {
  const from = Date.parse(`${dueDate}T00:00:00.000Z`);
  const to = Date.parse(`${asOfDate}T00:00:00.000Z`);
  return Math.floor((to - from) / 86_400_000);
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

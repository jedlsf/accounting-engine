import { MajikMoney } from "@thezelijah/majik-money";
import { isNonEmptyString, isPositiveSafeInteger, isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import { SubledgerValidationError } from "../subledger-accounting/errors.js";
import type { InventoryValuationSnapshot, InventoryValuationSnapshotInput, InventoryIssue, InventoryIssueInput } from "./types.js";

/** Maximum number of journal links attached to one inventory issue. */
export const MAX_INVENTORY_ISSUE_JOURNAL_LINKS = 10;

/** Creates an immutable inventory quantity/value snapshot from a source inventory system. */
export function createInventoryValuationSnapshot(input: InventoryValuationSnapshotInput): InventoryValuationSnapshot {
  const issues: AccountingValidationIssue[] = [];
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.itemReference, 256) || !isNonEmptyString(input.unitOfMeasure, 64)) issues.push(issue("id", "Snapshot, item, and unit identifiers are required."));
  if (!isPositiveDecimal(input.quantity)) issues.push(issue("quantity", "Quantity must be a positive decimal string with no more than six fractional digits."));
  if (!isValidAccountingDate(input.valuationDate)) issues.push(issue("valuationDate", "Valuation date must be valid."));
  if (!isNonEmptyString(input.valuationMethodCode, 128) || !isNonEmptyString(input.valuationPolicy.id, 128) || !isPositiveSafeInteger(input.valuationPolicy.version)) issues.push(issue("valuationPolicy", "Valuation method and exact policy version are required."));
  if (!(input.carryingValue instanceof MajikMoney) || input.carryingValue.toMinorBigInt() < 0n) issues.push(issue("carryingValue", "Carrying value must be a non-negative MajikMoney amount."));
  validateProvenance(input.provenance, "provenance", issues);
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return Object.freeze({
    ...input,
    carryingValue: cloneSubledgerMoney(input.carryingValue),
    valuationPolicy: Object.freeze({ ...input.valuationPolicy }),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

/**
 * Creates an inventory issue after validating source quantity, cost, and posted-journal links.
 *
 * Cost is supplied by the caller or an optional Costing Engine integration. The accounting
 * engine does not choose FIFO, weighted average, standard cost, or another valuation method.
 */
export function createInventoryIssue(
  snapshot: InventoryValuationSnapshot,
  input: InventoryIssueInput,
): InventoryIssue {
  const issues: AccountingValidationIssue[] = [];
  if (input.inventorySnapshotId !== snapshot.id || input.bookId !== snapshot.bookId || input.itemReference !== snapshot.itemReference ||
      input.inventoryControlAccountId !== snapshot.inventoryControlAccountId || input.unitOfMeasure !== snapshot.unitOfMeasure) {
    issues.push(issue("inventorySnapshotId", "Issue must reference the same book, item, unit, and inventory control account as its valuation snapshot."));
  }
  if (!isNonEmptyString(input.id, 256) || !isPositiveDecimal(input.quantity)) issues.push(issue("id", "Issue identifier and positive quantity are required."));
  if (input.inventoryControlAccountId === input.costOfGoodsSoldAccountId) issues.push(issue("costOfGoodsSoldAccountId", "Inventory control and cost-of-goods-sold accounts must be distinct."));
  if (!isValidAccountingDate(input.accountingDate) || input.accountingDate < snapshot.valuationDate) issues.push(issue("accountingDate", "Issue date must be valid and not precede the supplied valuation snapshot."));
  if (decimalToScaled(input.quantity) > decimalToScaled(snapshot.quantity)) issues.push(issue("quantity", "Issue quantity cannot exceed the supplied snapshot quantity."));
  if (!(input.totalCost instanceof MajikMoney) || input.totalCost.toMinorBigInt() <= 0n ||
      input.totalCost.currency.code !== snapshot.carryingValue.currency.code) {
    issues.push(issue("totalCost", "Issue cost must be positive MajikMoney in the valuation currency."));
  }
  validateProvenance(input.provenance, "provenance", issues);
  if (input.journalLinks.length !== 2 || input.journalLinks.length > MAX_INVENTORY_ISSUE_JOURNAL_LINKS) {
    issues.push(issue("journalLinks", "An inventory issue requires exactly two journal links: inventory credit and COGS debit."));
  } else {
    const inventoryLink = input.journalLinks.find((link) => link.accountId === input.inventoryControlAccountId && link.side === "credit");
    const cogsLink = input.journalLinks.find((link) => link.accountId === input.costOfGoodsSoldAccountId && link.side === "debit");
    if (inventoryLink === undefined || cogsLink === undefined) issues.push(issue("journalLinks", "Journal links must explicitly credit inventory and debit cost of goods sold."));
    else if (inventoryLink.domain !== "inventory-accounting" || cogsLink.domain !== "inventory-accounting" ||
        inventoryLink.bookId !== input.bookId || cogsLink.bookId !== input.bookId ||
        inventoryLink.amount.toMinorBigInt() !== input.totalCost.toMinorBigInt() ||
        cogsLink.amount.toMinorBigInt() !== input.totalCost.toMinorBigInt()) {
      issues.push(issue("journalLinks", "Inventory and COGS journal links must belong to this book/domain and equal the caller-supplied issue cost."));
    }
  }
  if (issues.length > 0) throw new SubledgerValidationError(issues);
  return Object.freeze({
    ...input,
    totalCost: cloneSubledgerMoney(input.totalCost),
    journalLinks: Object.freeze(input.journalLinks.map((link) => Object.freeze({ ...link }))),
    provenance: Object.freeze({ ...input.provenance, source: Object.freeze({ ...input.provenance.source }), capturedBy: Object.freeze({ ...input.provenance.capturedBy }) }),
    version: 1,
  });
}

function isPositiveDecimal(value: string): boolean {
  return /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value) && decimalToScaled(value) > 0n;
}

function decimalToScaled(value: string): bigint {
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole) * 1_000_000n + BigInt((fraction + "000000").slice(0, 6));
}

function issue(path: string, message: string): AccountingValidationIssue {
  return { code: "inconsistent", path, message };
}

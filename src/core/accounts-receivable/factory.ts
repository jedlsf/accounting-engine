import { createOpenItem, allocateOpenItem, calculateOpenItemAging, calculateOpenItemControlBalances } from "../subledger-accounting/open-items.js";
import type { OpenItemAllocationInput, OpenItemInput, OpenItemSnapshot, OpenItemAllocationResult, OpenItemAgingSummary, SubledgerControlBalance } from "../subledger-accounting/types.js";

/** Creates an immutable customer receivable balance from an externally owned source document. */
export function createReceivable(input: OpenItemInput): OpenItemSnapshot<"accounts-receivable"> {
  return createOpenItem("accounts-receivable", input);
}

/** Applies an idempotent receipt allocation without mutating the original receivable snapshot. */
export function allocateReceipt(
  item: OpenItemSnapshot<"accounts-receivable">,
  allocation: OpenItemAllocationInput,
): OpenItemAllocationResult<"accounts-receivable"> {
  return allocateOpenItem(item, allocation);
}

/** Calculates customer receivable aging using the caller's as-of date. */
export function calculateReceivableAging(
  items: readonly OpenItemSnapshot<"accounts-receivable">[],
  asOfDate: OpenItemInput["documentDate"],
): readonly OpenItemAgingSummary[] {
  return calculateOpenItemAging(items, asOfDate);
}

/** Calculates debit-positive open receivable positions by configured control account. */
export function calculateReceivableControlBalances(
  items: readonly OpenItemSnapshot<"accounts-receivable">[],
  asOfDate: OpenItemInput["documentDate"],
): readonly SubledgerControlBalance[] {
  return calculateOpenItemControlBalances(items, asOfDate);
}

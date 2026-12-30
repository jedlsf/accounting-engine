import { createOpenItem, allocateOpenItem, calculateOpenItemAging, calculateOpenItemControlBalances } from "../subledger-accounting/open-items.js";
import type { OpenItemAllocationInput, OpenItemInput, OpenItemSnapshot, OpenItemAllocationResult, OpenItemAgingSummary, SubledgerControlBalance } from "../subledger-accounting/types.js";

/** Creates an immutable supplier payable balance from an externally owned source document. */
export function createPayable(input: OpenItemInput): OpenItemSnapshot<"accounts-payable"> {
  return createOpenItem("accounts-payable", input);
}

/** Applies an idempotent payment allocation without mutating the original payable snapshot. */
export function allocatePayment(
  item: OpenItemSnapshot<"accounts-payable">,
  allocation: OpenItemAllocationInput,
): OpenItemAllocationResult<"accounts-payable"> {
  return allocateOpenItem(item, allocation);
}

/** Calculates supplier payable aging using the caller's as-of date. */
export function calculatePayableAging(
  items: readonly OpenItemSnapshot<"accounts-payable">[],
  asOfDate: OpenItemInput["documentDate"],
): readonly OpenItemAgingSummary[] {
  return calculateOpenItemAging(items, asOfDate);
}

/** Calculates credit-positive open payable positions by configured control account. */
export function calculatePayableControlBalances(
  items: readonly OpenItemSnapshot<"accounts-payable">[],
  asOfDate: OpenItemInput["documentDate"],
): readonly SubledgerControlBalance[] {
  return calculateOpenItemControlBalances(items, asOfDate);
}

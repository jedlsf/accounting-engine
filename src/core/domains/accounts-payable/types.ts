import type { OpenItemAllocationInput, OpenItemSnapshot, OpenItemInput, OpenItemAgingSummary, SubledgerControlBalance } from "../subledger-accounting/types.js";

/** Immutable accounting-side supplier payable item. */
export type PayableItem = OpenItemSnapshot<"accounts-payable">;
/** Caller input for creating a supplier payable accounting record. */
export type PayableItemInput = OpenItemInput;
/** Payment allocation applied to one supplier payable. */
export type PayablePaymentAllocationInput = OpenItemAllocationInput;
/** Supplier payable aging grouped by functional currency. */
export type PayableAgingSummary = OpenItemAgingSummary;
/** Control-account positions derived from open payable items. */
export type PayableControlBalance = SubledgerControlBalance;

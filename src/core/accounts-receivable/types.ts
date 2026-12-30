import type { OpenItemAllocationInput, OpenItemSnapshot, OpenItemInput, OpenItemAgingSummary, SubledgerControlBalance } from "../subledger-accounting/types.js";

/** Immutable accounting-side customer receivable item. */
export type ReceivableItem = OpenItemSnapshot<"accounts-receivable">;
/** Caller input for creating a customer receivable accounting record. */
export type ReceivableItemInput = OpenItemInput;
/** Receipt allocation applied to one customer receivable. */
export type ReceivableReceiptAllocationInput = OpenItemAllocationInput;
/** Customer receivable aging grouped by functional currency. */
export type ReceivableAgingSummary = OpenItemAgingSummary;
/** Control-account positions derived from open receivable items. */
export type ReceivableControlBalance = SubledgerControlBalance;

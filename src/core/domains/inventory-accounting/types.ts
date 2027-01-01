import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerProvenance, SubledgerJournalLink } from "../subledger-accounting/types.js";

/** Accounting-side snapshot of a quantity/value position from an external inventory system. */
export interface InventoryValuationSnapshot {
  /** Stable snapshot identifier. */
  readonly id: string;
  /** Ledger book represented by the valuation. */
  readonly bookId: LedgerBookId;
  /** Entity owning the inventory. */
  readonly entityId: AccountingEntityId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** GL account explicitly assigned to inventory control. */
  readonly inventoryControlAccountId: AccountingIdentifier<"account">;
  /** External inventory item reference. */
  readonly itemReference: string;
  /** Optional external warehouse, location, or stock-site reference. */
  readonly locationReference?: string;
  /** Positive decimal quantity as a string; no binary floating-point is used. */
  readonly quantity: string;
  /** Unit label supplied by the source inventory system. */
  readonly unitOfMeasure: string;
  /** Date on which the inventory quantity/value snapshot applies. */
  readonly valuationDate: AccountingDate;
  /** Total inventory carrying value calculated under an explicit caller policy. */
  readonly carryingValue: MajikMoney;
  /** Caller-selected valuation-method identifier. */
  readonly valuationMethodCode: string;
  /** Exact valuation policy reference and version. */
  readonly valuationPolicy: { readonly id: string; readonly version: number };
  /** Source snapshot provenance. */
  readonly provenance: SubledgerProvenance;
  /** Immutable source version. */
  readonly version: number;
}

/** Caller input for a valuation snapshot. */
export type InventoryValuationSnapshotInput = Omit<InventoryValuationSnapshot, "version">;

/** One issue from inventory with caller-supplied cost valuation and journal evidence. */
export interface InventoryIssue {
  /** Stable inventory issue identifier. */
  readonly id: string;
  /** Inventory valuation snapshot from which quantity is issued. */
  readonly inventorySnapshotId: string;
  /** Ledger book receiving the accounting effects. */
  readonly bookId: LedgerBookId;
  /** External item reference. */
  readonly itemReference: string;
  /** Positive decimal quantity issued. */
  readonly quantity: string;
  /** Unit label for the quantity. */
  readonly unitOfMeasure: string;
  /** Date of the inventory issue. */
  readonly accountingDate: AccountingDate;
  /** Inventory control account credited by the issue. */
  readonly inventoryControlAccountId: AccountingIdentifier<"account">;
  /** Cost-of-goods-sold account debited by the issue. */
  readonly costOfGoodsSoldAccountId: AccountingIdentifier<"account">;
  /** Cost amount supplied by the selected costing/valuation policy or source system. */
  readonly totalCost: MajikMoney;
  /** Journal links proving the inventory credit and COGS debit. */
  readonly journalLinks: readonly SubledgerJournalLink[];
  /** Source issue provenance. */
  readonly provenance: SubledgerProvenance;
  /** Immutable issue snapshot version. */
  readonly version: number;
}

/** Caller input for creating a posted inventory issue record. */
export type InventoryIssueInput = Omit<InventoryIssue, "version">;

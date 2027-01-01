import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Restriction classification supplied by the fund owner or an approved accounting process. */
export type FundRestrictionKind = "unrestricted" | "donor-restricted" | "statutory-restricted" | "board-designated";
/** Broad description of a source-backed movement; it does not determine journal treatment. */
export type FundMovementKind = "contribution" | "funded-expense" | "adjustment" | "transfer" | "release";
/** Explicit fund-balance direction; never inferred from the linked journal debit/credit side. */
export type FundMovementDirection = "increase" | "decrease";

/** Immutable fund definition bound to one entity, ledger book, basis and control account. */
export interface FundDefinition {
  /** Stable fund identifier in the source or consuming application. */
  readonly id: string;
  /** Legal entity that owns the fund. */
  readonly entityId: AccountingEntityId;
  /** Ledger book in which the fund is represented. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** General Ledger account used by the caller as the fund control account. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** Restriction class assigned by the caller. */
  readonly restriction: FundRestrictionKind;
  /** Non-negative opening position in the book's functional currency. */
  readonly openingBalance: MajikMoney;
  /** Date on which the opening position is stated. */
  readonly openingBalanceAsOfDate: AccountingDate;
  /** Source, grant, statute or board reference supporting a restricted designation. */
  readonly restrictionReference?: string;
  /** Approved, effective-dated policy for this fund accounting scope. */
  readonly policy: AccountingPolicyReference;
  /** Provenance for the fund definition and opening position. */
  readonly provenance: SubledgerProvenance;
}

/** One immutable, posted fund-balance movement with explicit direction and source lineage. */
export interface FundMovement {
  /** Stable accounting-side movement identifier. */
  readonly id: string;
  /** Fund to which the movement applies. */
  readonly fundId: string;
  /** High-level source event classification. */
  readonly kind: FundMovementKind;
  /** Explicit increase/decrease direction for the fund balance. */
  readonly direction: FundMovementDirection;
  /** Positive movement magnitude in the fund's functional currency. */
  readonly amount: MajikMoney;
  /** Accounting date of the already-posted movement. */
  readonly accountingDate: AccountingDate;
  /** Exact posted journal line that records the movement's fund-control effect. */
  readonly journalLink: SubledgerJournalLink;
  /** Source-system event provenance. */
  readonly sourceReference: SubledgerProvenance;
}

/** Immutable, date-pinned aggregation of a fund's opening position and posted movements. */
export interface FundBalanceProjection {
  /** Fund whose balance is projected. */
  readonly fundId: string;
  /** Legal entity owning the fund. */
  readonly entityId: AccountingEntityId;
  /** Ledger book containing the fund. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Fund control account selected by the caller. */
  readonly controlAccountId: AccountingIdentifier<"account">;
  /** Functional currency of the fund book. */
  readonly currencyCode: string;
  /** Date through which movements are included. */
  readonly asOfDate: AccountingDate;
  /** Opening balance retained from the fund definition. */
  readonly openingBalance: MajikMoney;
  /** Exact total of included increase movements. */
  readonly increases: MajikMoney;
  /** Exact total of included decrease movements. */
  readonly decreases: MajikMoney;
  /** Opening balance plus increases less decreases. */
  readonly closingBalance: MajikMoney;
  /** Included posted movements, retaining source and journal lineage. */
  readonly movements: readonly FundMovement[];
  /** Number of movements included in this projection. */
  readonly movementCount: number;
}

/** Resource limits for caller-supplied fund definitions and movement histories. */
export const FUND_ACCOUNTING_LIMITS = Object.freeze({
  maxIdentifierLength: 256,
  maxRestrictionReferenceLength: 512,
  maxMovementsPerProjection: 100_000,
});

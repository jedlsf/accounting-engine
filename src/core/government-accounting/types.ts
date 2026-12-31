import type { MajikMoney } from "@thezelijah/majik-money";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Government budget transaction categories; accounting treatment remains caller-owned. */
export type GovernmentAccountingEffectKind =
  | "appropriation"
  | "allotment"
  | "obligation"
  | "disbursement"
  | "adjustment"
  | "reversion";

/** Source-linked government accounting effect with exact posted journal evidence. */
export interface GovernmentAccountingEffect {
  /** Stable identifier for the recorded government accounting effect. */
  readonly id: string;
  /** Source-system transaction or control reference. */
  readonly transactionReference: string;
  /** Legal entity whose accounting book received the effect. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the accounting effect. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Caller-supplied budget transaction category. */
  readonly kind: GovernmentAccountingEffectKind;
  /** Positive posted amount represented by MajikMoney. */
  readonly amount: MajikMoney;
  /** Accounting date of the posted effect. */
  readonly accountingDate: AccountingDate;
  /** Authority, appropriation or other source instrument reference. */
  readonly authorityReference: string;
  /** General Ledger account affected by the posted line. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Approved, effective-dated policy governing the accounting scope. */
  readonly policy: AccountingPolicyReference;
  /** Exact posted journal-line evidence. */
  readonly journalLink: SubledgerJournalLink;
  /** Provenance for the government transaction or control record. */
  readonly sourceReference: SubledgerProvenance;
}

/** Caller-supplied, point-in-time public-budget control balances from an external source. */
export interface GovernmentBudgetControlSnapshot {
  /** Stable identifier for this control snapshot. */
  readonly id: string;
  /** Agency, authority or public-body reference supplied by the source. */
  readonly agencyReference: string;
  /** Legal entity to which the budget-control snapshot applies. */
  readonly entityId: AccountingEntityId;
  /** Ledger book to which the snapshot is reconciled by the caller. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the ledger book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Appropriation act, budget authority or other authority reference. */
  readonly authorityReference: string;
  /** Total appropriation or authorized budget amount. */
  readonly appropriation: MajikMoney;
  /** Total allotment or release made available for obligation. */
  readonly allotment: MajikMoney;
  /** Total obligations recorded against the allotment. */
  readonly obligation: MajikMoney;
  /** Total disbursements recorded against obligations. */
  readonly disbursement: MajikMoney;
  /** Date at which the supplied control balances are stated. */
  readonly asOfDate: AccountingDate;
  /** Approved policy reference effective at the snapshot date. */
  readonly policy: AccountingPolicyReference;
  /** Source-system provenance for the snapshot. */
  readonly sourceReference: SubledgerProvenance;
}

/** Exact arithmetic outputs for the budget-control balances at a snapshot date. */
export interface GovernmentBudgetAvailability {
  /** Appropriation not yet allotted. */
  readonly unobligatedAppropriation: MajikMoney;
  /** Allotment not yet obligated. */
  readonly unobligatedAllotment: MajikMoney;
  /** Obligations not yet disbursed. */
  readonly unpaidObligations: MajikMoney;
  /** Amount already disbursed. */
  readonly disbursed: MajikMoney;
}

/** Resource and length limits for government accounting evidence records. */
export const GOVERNMENT_ACCOUNTING_LIMITS = Object.freeze({
  /** Maximum length for domain record identifiers. */
  maxIdentifierLength: 256,
  /** Maximum length for an authority or budget instrument reference. */
  maxAuthorityReferenceLength: 512,
  /** Maximum length for a caller-supplied agency/public-body reference. */
  maxAgencyReferenceLength: 256,
});

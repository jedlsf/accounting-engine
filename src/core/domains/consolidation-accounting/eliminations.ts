import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreezeWithMoney } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { matchIntercompanyBalances } from "../intercompany-accounting/factory.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import { validateConsolidationScopeSnapshot } from "./factory.js";
import type { IntercompanyBalanceSnapshot } from "../intercompany-accounting/types.js";
import type { ConsolidationScopeSnapshot, ConsolidationEliminationEvidence } from "./types.js";
import { ConsolidationAccountingValidationError } from "./errors.js";

/** Consolidation elimination source category. */
export type ConsolidationEliminationKind =
  | "investment"
  | "intercompany"
  | "unrealized-profit"
  | "other";

/** One explicit debit/credit effect proposed for a consolidation journal. */
export interface ConsolidationJournalEffect {
  readonly id: string;
  readonly accountId: AccountingIdentifier<"account">;
  readonly side: "debit" | "credit";
  readonly amount: MajikMoney;
  /** Original posted line when this effect is a reversal. */
  readonly reversesJournalLineId?: string;
}

/** Balanced consolidation journal proposal; it is never posted by this module. */
export interface ConsolidationJournalProposal {
  readonly id: string;
  readonly kind: ConsolidationEliminationKind;
  readonly parentEntityId: ConsolidationScopeSnapshot["parentEntityId"];
  readonly consolidationBookId: ConsolidationScopeSnapshot["consolidationBookId"];
  readonly accountingBasisId: ConsolidationScopeSnapshot["consolidationBasisId"];
  readonly reportingCurrencyCode: string;
  readonly accountingDate: AccountingDate;
  /** Approved group policy governing this elimination. */
  readonly policy: ConsolidationScopeSnapshot["policy"];
  readonly sourceEntityIds: readonly ConsolidationScopeSnapshot["entities"][number]["entityId"][];
  readonly sourceReferences: readonly SubledgerProvenance[];
  readonly decisionReason: string;
  readonly provenance: SubledgerProvenance;
  readonly effects: readonly ConsolidationJournalEffect[];
  readonly debitTotalMinorUnits: string;
  readonly creditTotalMinorUnits: string;
  readonly reversesProposalId?: string;
}

/** Exact posted consolidation journal-line lineage for one proposal. */
export interface ConsolidationEliminationJournalLineage {
  readonly proposal: ConsolidationJournalProposal;
  readonly journalLinks: readonly SubledgerJournalLink[];
  readonly eliminationEvidence: readonly ConsolidationEliminationEvidence[];
}

/** Policy decision required when reciprocal balances lack mutual confirmation. */
export type IntercompanyEliminationConfirmationDecision =
  | "require-confirmed"
  | "accept-with-documented-exception";

/** Generate/review elimination for an exactly matched reciprocal intercompany pair. */
export interface IntercompanyEliminationInput {
  readonly scope: ConsolidationScopeSnapshot;
  readonly id: string;
  readonly accountingDate: AccountingDate;
  readonly left: IntercompanyBalanceSnapshot;
  readonly right: IntercompanyBalanceSnapshot;
  readonly receivableEliminationAccountId: AccountingIdentifier<"account">;
  readonly payableEliminationAccountId: AccountingIdentifier<"account">;
  readonly confirmationDecision: IntercompanyEliminationConfirmationDecision;
  readonly decisionReason: string;
  readonly provenance: SubledgerProvenance;
}

/** Create a balanced, source-backed journal proposal for a consolidation elimination. */
export function createConsolidationEliminationProposal(input: {
  readonly scope: ConsolidationScopeSnapshot;
  readonly id: string;
  readonly kind: ConsolidationEliminationKind;
  readonly accountingDate: AccountingDate;
  readonly sourceEntityIds: readonly ConsolidationScopeSnapshot["entities"][number]["entityId"][];
  readonly sourceReferences: readonly SubledgerProvenance[];
  readonly decisionReason: string;
  readonly provenance: SubledgerProvenance;
  readonly effects: readonly ConsolidationJournalEffect[];
}): ConsolidationJournalProposal {
  const scope = input.scope;
  const scopeIssues = validateConsolidationScopeSnapshot(scope);
  if (scopeIssues.length > 0) throw new ConsolidationAccountingValidationError(scopeIssues);
  if (!input.id || input.id.length > 256 || !isValidAccountingDate(input.accountingDate) ||
      input.accountingDate < scope.periodStartDateInclusive ||
      input.accountingDate >= scope.periodEndDateExclusive ||
      input.accountingDate > scope.asOfDate) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "accountingDate", message: "Elimination ID and accounting date must be bounded and within the selected group reporting period." }]);
  }
  try {
    resolveAccountingPolicyReference([scope.policy], {
      entityId: scope.parentEntityId,
      bookId: scope.consolidationBookId,
      accountingBasisId: scope.consolidationBasisId,
      kind: scope.policy.kind,
      subjectCode: "consolidation-accounting",
      asOfDate: input.accountingDate,
    });
  } catch {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "scope.policy", message: "The approved group policy must be effective on the elimination accounting date." }]);
  }
  if (!input.decisionReason || input.decisionReason.length > 4_000 ||
      !input.provenance ||
      input.sourceEntityIds.length === 0 || input.sourceEntityIds.length > 10_000 ||
      input.sourceReferences.length === 0 || input.sourceReferences.length > 10_000) {
    throw new ConsolidationAccountingValidationError([{ code: "required", path: "sourceReferences", message: "A caller decision reason, in-scope source entities and source provenance are required." }]);
  }
  const members = new Set(scope.entities.map((member) => member.entityId));
  if (input.sourceEntityIds.some((entityId) => !members.has(entityId)) ||
      new Set(input.sourceEntityIds).size !== input.sourceEntityIds.length) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "sourceEntityIds", message: "Elimination source entities must be unique members of the exact consolidation scope." }]);
  }
  if (!Array.isArray(input.effects) || input.effects.length < 2 || input.effects.length > 10_000) {
    throw new ConsolidationAccountingValidationError([{ code: "resource-limit", path: "effects", message: "An elimination journal requires between 2 and 10,000 effects." }]);
  }
  let debits = 0n;
  let credits = 0n;
  const effectIds = new Set<string>();
  for (const [index, effect] of input.effects.entries()) {
    if (!effect.id || effect.id.length > 256 || effectIds.has(effect.id) ||
        !effect.accountId || !(effect.amount instanceof MajikMoney) ||
        effect.amount.toMinorBigInt() <= 0n ||
        effect.amount.currency.code !== scope.reportingCurrencyCode) {
      throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "effects[" + index + "]", message: "Elimination effects require unique IDs, caller-selected accounts and positive reporting-currency MajikMoney amounts." }]);
    }
    effectIds.add(effect.id);
    if (effect.side === "debit") debits += effect.amount.toMinorBigInt();
    else if (effect.side === "credit") credits += effect.amount.toMinorBigInt();
    else throw new ConsolidationAccountingValidationError([{ code: "unsupported-value", path: "effects[" + index + "].side", message: "Elimination side must be debit or credit." }]);
  }
  if (debits !== credits) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "effects", message: "Elimination proposal must balance exactly in the consolidation reporting currency." }]);
  }
  return cloneAndFreezeWithMoney({
    id: input.id,
    kind: input.kind,
    parentEntityId: scope.parentEntityId,
    consolidationBookId: scope.consolidationBookId,
    accountingBasisId: scope.consolidationBasisId,
    reportingCurrencyCode: scope.reportingCurrencyCode,
    accountingDate: input.accountingDate,
    policy: scope.policy,
    sourceEntityIds: input.sourceEntityIds,
    sourceReferences: input.sourceReferences,
    decisionReason: input.decisionReason,
    provenance: input.provenance,
    effects: input.effects,
    debitTotalMinorUnits: debits.toString(),
    creditTotalMinorUnits: credits.toString(),
  });
}

/** Match reciprocal ledger balances and propose the elimination of the in-scope receivable/payable. */
export function createIntercompanyEliminationProposal(
  input: IntercompanyEliminationInput,
): ConsolidationJournalProposal {
  const { scope, left, right } = input;
  const match = matchIntercompanyBalances(left, right);
  if (match.status !== "matched") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "intercompanyBalances", message: "Only exactly matched reciprocal intercompany balances can be auto-proposed for elimination; inspect the retained reconciliation exceptions first." }]);
  }
  if (input.confirmationDecision !== "require-confirmed" &&
      input.confirmationDecision !== "accept-with-documented-exception") {
    throw new ConsolidationAccountingValidationError([{ code: "unsupported-value", path: "confirmationDecision", message: "A supported confirmation or documented-exception decision is required." }]);
  }
  if (match.confirmationStatus !== "confirmed" && input.confirmationDecision !== "accept-with-documented-exception") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "confirmationDecision", message: "Mutual counterparty confirmation is required unless the caller records an explicit documented exception." }]);
  }
  if (!input.decisionReason || input.decisionReason.length > 4_000) {
    throw new ConsolidationAccountingValidationError([{ code: "required", path: "decisionReason", message: "The caller must record why the reciprocal balance is accepted for elimination." }]);
  }
  if (left.currencyCode !== scope.reportingCurrencyCode ||
      right.currencyCode !== scope.reportingCurrencyCode ||
      left.outstandingAmount.currency.code !== scope.reportingCurrencyCode ||
      right.outstandingAmount.currency.code !== scope.reportingCurrencyCode) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "currencyCode", message: "Intercompany elimination requires balances already expressed in the group's reporting currency; translate them with explicit FX evidence first." }]);
  }
  const receivable = left.kind === "receivable" ? left : right;
  const payable = left.kind === "payable" ? left : right;
  if (receivable.kind !== "receivable" || payable.kind !== "payable" ||
      receivable.outstandingAmount.toMinorBigInt() !== payable.outstandingAmount.toMinorBigInt()) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "intercompanyBalances", message: "A matched receivable and payable with equal positive outstanding amounts are required." }]);
  }
  const amount = receivable.outstandingAmount;
  return createConsolidationEliminationProposal({
    scope,
    id: input.id,
    kind: "intercompany",
    accountingDate: input.accountingDate,
    sourceEntityIds: [receivable.entityId, payable.entityId],
    sourceReferences: [receivable.sourceReference, payable.sourceReference],
    decisionReason: input.decisionReason + (match.confirmationStatus === "confirmed" ? "" : " (counterparty confirmation accepted with documented exception)"),
    provenance: input.provenance,
    effects: [
      { id: input.id + ":payable", accountId: input.payableEliminationAccountId, side: "debit", amount, },
      { id: input.id + ":receivable", accountId: input.receivableEliminationAccountId, side: "credit", amount, },
    ],
  });
}

/** Validate one proposal against the complete set of posted General Ledger links. */
export function recordConsolidationEliminationLineage(
  scope: ConsolidationScopeSnapshot,
  proposal: ConsolidationJournalProposal,
  journalLinks: readonly SubledgerJournalLink[],
): ConsolidationEliminationJournalLineage {
  const scopeIssues = validateConsolidationScopeSnapshot(scope);
  if (scopeIssues.length > 0) throw new ConsolidationAccountingValidationError(scopeIssues);
  if (!proposal || !Array.isArray(journalLinks) || journalLinks.length !== proposal.effects.length) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "Exactly one posted journal link is required per elimination effect." }]);
  }
  if (proposal.parentEntityId !== scope.parentEntityId ||
      proposal.consolidationBookId !== scope.consolidationBookId ||
      proposal.accountingBasisId !== scope.consolidationBasisId ||
      proposal.reportingCurrencyCode !== scope.reportingCurrencyCode ||
      proposal.policy.id !== scope.policy.id ||
      proposal.policy.version !== scope.policy.version) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "proposal", message: "Elimination proposal must match the exact parent consolidation book, basis and reporting currency." }]);
  }
  const firstLink = journalLinks[0];
  if (firstLink === undefined || journalLinks.some((link) =>
    link.journal.journalId !== firstLink.journal.journalId ||
    link.journal.postingBatchId !== firstLink.journal.postingBatchId
  )) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "Every elimination proposal effect must belong to one posted journal and posting batch." }]);
  }
  const unmatched = [...journalLinks];
  const evidence: ConsolidationEliminationEvidence[] = [];
  for (const [index, effect] of proposal.effects.entries()) {
    const found = unmatched.findIndex((link) =>
      link.domain === "consolidation-accounting" &&
      link.entityId === proposal.parentEntityId &&
      link.bookId === proposal.consolidationBookId &&
      link.accountingBasisId === proposal.accountingBasisId &&
      link.accountId === effect.accountId &&
      link.side === effect.side &&
      link.currencyCode === proposal.reportingCurrencyCode &&
      link.accountingDate === proposal.accountingDate &&
      link.amount instanceof MajikMoney &&
      link.amount.toMinorBigInt() === effect.amount.toMinorBigInt() &&
      link.provenance.eventId === proposal.provenance.eventId
    );
    if (found < 0) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "journalLinks[" + index + "]", message: "Posted elimination line differs from the proposal's exact account, side, amount, date, group scope or source event." }]);
    }
    const link = unmatched[found];
    if (link === undefined) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "journalLinks[" + index + "]", message: "Posted elimination link lookup was inconsistent with the unmatched set." }]);
    }
    unmatched.splice(found, 1);
    evidence.push(cloneAndFreezeWithMoney({
      id: proposal.id + ":" + effect.id,
      kind: proposal.kind,
      consolidationAccountId: effect.accountId,
      amount: effect.amount,
      side: effect.side,
      accountingDate: proposal.accountingDate,
      sourceEntityIds: proposal.sourceEntityIds,
      sourceReference: proposal.provenance,
      journalLink: link,
    }));
  }
  const lineIds = new Set(journalLinks.map((link) => link.journal.journalLineId));
  if (lineIds.size !== journalLinks.length) {
    throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "journalLinks", message: "Posted elimination journal-line IDs must be unique." }]);
  }
  return cloneAndFreezeWithMoney({ proposal, journalLinks, eliminationEvidence: evidence });
}

/** Generate an exact opposite-side reversal of a previously posted elimination proposal. */
export function reverseConsolidationElimination(
  input: {
    readonly scope: ConsolidationScopeSnapshot;
    readonly original: ConsolidationEliminationJournalLineage;
    readonly reversalId: string;
    readonly reversalDate: AccountingDate;
    readonly reason: string;
    readonly provenance: SubledgerProvenance;
  },
): ConsolidationJournalProposal {
  if (!input.original || input.original.journalLinks.length !== input.original.proposal.effects.length) {
    throw new ConsolidationAccountingValidationError([{ code: "required", path: "original", message: "A previously posted and fully linked elimination is required for reversal." }]);
  }
  const original = input.original.proposal;
  if (!isValidAccountingDate(input.reversalDate) || input.reversalDate < original.accountingDate ||
      !input.reversalId || input.reversalId.length > 256 || !input.reason || input.reason.length > 4_000) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "reversalDate", message: "A bounded reversal identifier, reason and date not earlier than the original elimination are required." }]);
  }
  recordConsolidationEliminationLineage(input.scope, original, input.original.journalLinks);
  const unmatched = [...input.original.journalLinks];
  const reversalEffects: ConsolidationJournalEffect[] = original.effects.map((effect) => {
    const linkIndex = unmatched.findIndex((candidate) =>
      candidate.accountId === effect.accountId &&
      candidate.side === effect.side &&
      candidate.amount.currency.code === effect.amount.currency.code &&
      candidate.amount.toMinorBigInt() === effect.amount.toMinorBigInt()
    );
    if (linkIndex < 0) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "original.journalLinks", message: "Original posted elimination lineage is incomplete or does not match its proposal." }]);
    }
    const link = unmatched.splice(linkIndex, 1)[0];
    if (link === undefined) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "original.journalLinks", message: "Original posted elimination journal link is missing." }]);
    }
    return {
      id: input.reversalId + ":" + effect.id,
      accountId: effect.accountId,
      side: effect.side === "debit" ? "credit" : "debit",
      amount: effect.amount,
      reversesJournalLineId: link.journal.journalLineId,
    };
  });
  const proposal = createConsolidationEliminationProposal({
    scope: input.scope,
    id: input.reversalId,
    kind: original.kind,
    accountingDate: input.reversalDate,
    sourceEntityIds: original.sourceEntityIds,
    sourceReferences: original.sourceReferences,
    decisionReason: input.reason,
    provenance: input.provenance,
    effects: reversalEffects,
  });
  return cloneAndFreezeWithMoney({ ...proposal, reversesProposalId: original.id });

}

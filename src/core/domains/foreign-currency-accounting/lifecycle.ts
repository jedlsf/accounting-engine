import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreezeWithMoney } from "../common/immutable.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import {
  calculateForeignCurrencyRemeasurement,
  convertForeignCurrencyAmount,
  createForeignCurrencyPosition,
} from "./factory.js";
import type {
  ForeignCurrencyConversion,
  ForeignCurrencyExchangeRateQuote,
  ForeignCurrencyPosition,
  ForeignCurrencyRemeasurement,
  ForeignCurrencyRoundingMode,
} from "./types.js";
import { ForeignCurrencyAccountingValidationError } from "./errors.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Classification of a proposed accounting effect in an FX journal. */
export type ForeignCurrencyJournalRole =
  | "foreign-currency-position"
  | "settlement-cash"
  | "initial-recognition-offset"
  | "exchange-gain"
  | "exchange-loss"
  | "translation-reserve";

/** One caller-mapped, positive-magnitude debit or credit proposed by an FX workflow. */
export interface ForeignCurrencyJournalEffect {
  /** Caller-selected account receiving the effect. */
  readonly accountId: AccountingIdentifier<"account">;
  /** Posting side. */
  readonly side: "debit" | "credit";
  /** Positive amount in the functional or presentation currency. */
  readonly amount: MajikMoney;
  /** Semantic purpose of the effect. */
  readonly role: ForeignCurrencyJournalRole;
  /** Optional caller-authored journal description. */
  readonly description?: string;
}

/** Balanced but unposted journal request generated from a source-backed FX event. */
export interface ForeignCurrencyJournalProposal {
  /** Stable proposal identifier. */
  readonly id: string;
  /** Legal entity owning the journal book. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the journal. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Accounting date selected by the caller. */
  readonly accountingDate: AccountingDate;
  /** Exact approved policy decision governing this proposal. */
  readonly policy: AccountingPolicyReference;
  /** Currency in which all proposed effects are expressed. */
  readonly currencyCode: string;
  /** Source event retained by every posted journal link. */
  readonly provenance: SubledgerProvenance;
  /** Exact debit/credit effects in caller-selected accounts. */
  readonly effects: readonly ForeignCurrencyJournalEffect[];
  /** Equal debit total in exact minor units. */
  readonly debitTotalMinorUnits: string;
  /** Equal credit total in exact minor units. */
  readonly creditTotalMinorUnits: string;
}

/** Posted journal-line lineage attached to one previously generated FX proposal. */
export interface ForeignCurrencyPostedJournalLineage {
  /** Proposal whose exact requested effects were posted. */
  readonly proposal: ForeignCurrencyJournalProposal;
  /** One immutable posted link for every proposal effect. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Account mapping supplied by the consuming application for initial recognition. */
export interface ForeignCurrencyInitialRecognitionAccounts {
  /** Position control account for the foreign-currency asset or liability. */
  readonly positionAccountId: AccountingIdentifier<"account">;
  /** Caller-selected offset account for the transaction's other side. */
  readonly offsetAccountId: AccountingIdentifier<"account">;
}

/** Caller-owned initial-recognition facts and decisions for a foreign-currency item. */
export interface ForeignCurrencyInitialRecognitionInput {
  /** Stable identity of the recognized monetary item. */
  readonly id: string;
  /** Legal entity owning the accounting record. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the recognition journal. */
  readonly bookId: LedgerBookId;
  /** Accounting basis assigned to the book. */
  readonly accountingBasisId: AccountingBasisId;
  /** Currency selected by the caller as the functional currency. */
  readonly functionalCurrencyCode: string;
  /** Original amount in the transaction currency. */
  readonly foreignAmount: MajikMoney;
  /** Caller-selected asset/liability classification. */
  readonly itemSide: "asset" | "liability";
  /** Transaction date used for initial recognition. */
  readonly transactionDate: AccountingDate;
  /** Exact caller-selected spot quote for initial recognition. */
  readonly spotQuote: ForeignCurrencyExchangeRateQuote;
  /** Explicit rounding policy for the initial translated amount. */
  readonly roundingMode: ForeignCurrencyRoundingMode;
  /** Approved recognition policy selected by the accounting owner. */
  readonly recognitionPolicy: AccountingPolicyReference;
  /** Caller-selected accounts; no chart lookup or account inference occurs. */
  readonly accounts: ForeignCurrencyInitialRecognitionAccounts;
  /** Source record and decision provenance. */
  readonly provenance: SubledgerProvenance;
}

/** Immutable initial-recognition result, including the unposted journal proposal. */
export interface ForeignCurrencyInitialRecognition {
  /** Stable recognized-item identity. */
  readonly id: string;
  /** Exact transaction-date conversion. */
  readonly conversion: ForeignCurrencyConversion;
  /** Foreign-currency position initialized from the selected spot quote. */
  readonly position: ForeignCurrencyPosition;
  /** Approved recognition policy retained with the decision. */
  readonly recognitionPolicy: AccountingPolicyReference;
  /** Balanced journal request; the consumer remains responsible for posting it. */
  readonly journalProposal: ForeignCurrencyJournalProposal;
  /** Source event retained independently of the quote evidence. */
  readonly provenance: SubledgerProvenance;
}

/** One posted-or-proposed partial or full settlement of a recognized monetary item. */
export interface ForeignCurrencySettlement {
  /** Stable settlement event identity. */
  readonly id: string;
  /** Caller-defined retry key. */
  readonly idempotencyKey: string;
  /** Foreign-currency amount extinguished by this settlement. */
  readonly foreignAmount: MajikMoney;
  /** Functional-currency cash/consideration amount translated at settlement. */
  readonly functionalSettlementAmount: MajikMoney;
  /** Carrying amount derecognized from the item. */
  readonly carryingAmountDerecognized: MajikMoney;
  /** Realized difference, always a non-negative magnitude. */
  readonly exchangeDifference: MajikMoney;
  /** Caller-selected recognition destination retained with the realized difference. */
  readonly recognitionClassification: ForeignCurrencyRemeasurement["recognitionClassification"];
  /** Caller-selected outcome classification. */
  readonly outcome: "gain" | "loss" | "no-difference";
  /** Exact caller-selected settlement-date quote. */
  readonly quote: ForeignCurrencyExchangeRateQuote;
  /** Settlement date. */
  readonly settlementDate: AccountingDate;
  /** Balanced, unposted journal proposal. */
  readonly journalProposal: ForeignCurrencyJournalProposal;
  /** Caller-selected accounts and rounding decisions are retained for replay comparison. */
  readonly accounts: ForeignCurrencySettlementAccounts;
  readonly roundingMode: ForeignCurrencyRoundingMode;
  readonly carryingAllocationRoundingMode: ForeignCurrencyRoundingMode;
  /** Source settlement event. */
  readonly provenance: SubledgerProvenance;
}

/** Immutable, source-linked remeasurement event applied to an open FX position. */
export interface ForeignCurrencyRecordedRemeasurement {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly remeasurement: ForeignCurrencyRemeasurement;
  readonly journalProposal?: ForeignCurrencyJournalProposal;
  readonly roundingMode: ForeignCurrencyRoundingMode;
  readonly recognitionClassification: ForeignCurrencyRemeasurement["recognitionClassification"];
  readonly accounts: {
    readonly positionAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossGainAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossLossAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeGainAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeLossAccountId: AccountingIdentifier<"account">;
  };
}

/** Immutable roll-forward of one initially recognized foreign-currency item. */
export interface ForeignCurrencyOpenItemSnapshot {
  /** Original recognized foreign-currency position. */
  readonly position: ForeignCurrencyPosition;
  /** Remaining foreign-currency principal after posted/proposed settlements. */
  readonly outstandingForeignAmount: MajikMoney;
  /** Remaining functional-currency carrying amount after derecognition allocations. */
  readonly outstandingFunctionalCarryingAmount: MajikMoney;
  /** Date of the latest settlement or remeasurement included in the carrying amount. */
  readonly lastMeasurementDate: AccountingDate;
  /** Append-only remeasurement events applied to the remaining open item. */
  readonly remeasurements: readonly ForeignCurrencyRecordedRemeasurement[];
  /** Append-only settlement events. */
  readonly settlements: readonly ForeignCurrencySettlement[];
  /** Monotonic snapshot version. */
  readonly version: number;
}

/** Caller-supplied accounts used to propose a settlement journal. */
export interface ForeignCurrencySettlementAccounts {
  /** Position control account to derecognize. */
  readonly positionAccountId: AccountingIdentifier<"account">;
  /** Cash/bank account selected for settlement. */
  readonly cashAccountId: AccountingIdentifier<"account">;
  /** Caller-selected realized gain account when recognized in profit or loss. */
  readonly profitOrLossGainAccountId: AccountingIdentifier<"account">;
  /** Caller-selected realized loss account when recognized in profit or loss. */
  readonly profitOrLossLossAccountId: AccountingIdentifier<"account">;
  /** Caller-selected realized gain account when recognized in other comprehensive income. */
  readonly otherComprehensiveIncomeGainAccountId: AccountingIdentifier<"account">;
  /** Caller-selected realized loss account when recognized in other comprehensive income. */
  readonly otherComprehensiveIncomeLossAccountId: AccountingIdentifier<"account">;
}

/** Input to an append-only FX settlement. */
export interface ForeignCurrencySettlementInput {
  /** Stable settlement event identifier. */
  readonly id: string;
  /** Caller-supplied idempotency key. */
  readonly idempotencyKey: string;
  /** Amount of the foreign-currency position being settled. */
  readonly foreignAmount: MajikMoney;
  /** Settlement date. */
  readonly settlementDate: AccountingDate;
  /** Exact settlement-date conversion quote. */
  readonly quote: ForeignCurrencyExchangeRateQuote;
  /** Explicit quote rounding mode. */
  readonly roundingMode: ForeignCurrencyRoundingMode;
  /** Caller-selected recognition destination for any realized difference. */
  readonly recognitionClassification: ForeignCurrencyRemeasurement["recognitionClassification"];
  /** Rounding mode for allocating historical carrying value to a partial settlement. */
  readonly carryingAllocationRoundingMode: ForeignCurrencyRoundingMode;
  /** Caller-selected settlement accounts. */
  readonly accounts: ForeignCurrencySettlementAccounts;
  /** Source settlement record and event evidence. */
  readonly provenance: SubledgerProvenance;
}

/** Source trial-balance component supplied for foreign-operation translation. */
export interface ForeignCurrencyOperationComponentInput {
  /** Stable source component identity. */
  readonly id: string;
  /** Source account to be mapped by the caller into the presentation book. */
  readonly sourceAccountId: AccountingIdentifier<"account">;
  /** Caller-mapped account in the presentation/consolidation chart. */
  readonly presentationAccountId: AccountingIdentifier<"account">;
  /** Positive source-currency balance magnitude. */
  readonly amount: MajikMoney;
  /** Source trial-balance side. */
  readonly side: "debit" | "credit";
  /** Caller-classified translation basis for this component. */
  readonly translationBasis: "closing" | "average" | "historical";
  /** Exact quote selected for this component and translation basis. */
  readonly quote: ForeignCurrencyExchangeRateQuote;
  /** Explicit conversion rounding mode. */
  readonly roundingMode: ForeignCurrencyRoundingMode;
  /** Evidence for the source balance and translation classification. */
  readonly provenance: SubledgerProvenance;
}

/** Input for translating a caller-attested foreign operation into a presentation currency. */
export interface ForeignCurrencyOperationTranslationInput {
  /** Stable translation run identity. */
  readonly id: string;
  /** Foreign operation legal entity. */
  readonly entityId: AccountingEntityId;
  /** Source ledger book. */
  readonly bookId: LedgerBookId;
  /** Source accounting basis. */
  readonly accountingBasisId: AccountingBasisId;
  /** Source functional currency. */
  readonly functionalCurrencyCode: string;
  /** Presentation currency selected by the reporting owner. */
  readonly presentationCurrencyCode: string;
  /** Entity that owns the presentation/consolidation journal book. */
  readonly presentationEntityId: AccountingEntityId;
  /** Presentation/consolidation journal book, distinct from the foreign source book. */
  readonly presentationBookId: LedgerBookId;
  /** Accounting basis of the presentation/consolidation book. */
  readonly presentationAccountingBasisId: AccountingBasisId;
  /** Translation cut-off. */
  readonly asOfDate: AccountingDate;
  /** Complete source trial-balance components, including opening/period facts as required by the caller. */
  readonly components: readonly ForeignCurrencyOperationComponentInput[];
  /** Caller-selected translation reserve account. */
  readonly translationReserveAccountId: AccountingIdentifier<"account">;
  /** Approved FX translation policy for the foreign operation's source book. */
  readonly policy: AccountingPolicyReference;
  /** Approved FX translation policy for the presentation/consolidation book. */
  readonly presentationPolicy: AccountingPolicyReference;
  /** Complete-source snapshot provenance. */
  readonly provenance: SubledgerProvenance;
}

/** One exact translated component, retaining original rate and source evidence. */
export interface ForeignCurrencyOperationTranslatedComponent {
  /** Original source component. */
  readonly source: ForeignCurrencyOperationComponentInput;
  /** Converted presentation-currency amount. */
  readonly translatedAmount: MajikMoney;
}

/** Output of foreign-operation translation including its explicit CTA balancing amount. */
export interface ForeignCurrencyOperationTranslation {
  /** Translation run identifier. */
  readonly id: string;
  /** Source and presentation currencies. */
  readonly functionalCurrencyCode: string;
  readonly presentationCurrencyCode: string;
  readonly presentationEntityId: AccountingEntityId;
  readonly presentationBookId: LedgerBookId;
  readonly presentationAccountingBasisId: AccountingBasisId;
  /** Translation cut-off. */
  readonly asOfDate: AccountingDate;
  /** Independently translated component balances. */
  readonly components: readonly ForeignCurrencyOperationTranslatedComponent[];
  /** Positive CTA magnitude; zero when the translated balance remains balanced. */
  readonly cumulativeTranslationAdjustment: MajikMoney;
  /** Side on which the translation reserve is posted; absent for zero CTA. */
  readonly translationReserveSide?: "debit" | "credit";
  /** Balanced journal proposal for the translation worksheet. */
  readonly journalProposal: ForeignCurrencyJournalProposal;
  /** Approved policy and source provenance for both source and presentation books. */
  readonly policy: AccountingPolicyReference;
  readonly presentationPolicy: AccountingPolicyReference;
  readonly provenance: SubledgerProvenance;
}

/** Build an immutable FX journal proposal from positive, same-currency effects. */
function createJournalProposal(input: Omit<ForeignCurrencyJournalProposal, "debitTotalMinorUnits" | "creditTotalMinorUnits">): ForeignCurrencyJournalProposal {
  if (!Array.isArray(input.effects) || input.effects.length < 2 || input.effects.length > 10_000) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "resource-limit", path: "effects", message: "A journal proposal must contain between two and 10,000 effects." }]);
  }
  let debits = 0n;
  let credits = 0n;
  for (const [index, effect] of input.effects.entries()) {
    if (!(effect.amount instanceof MajikMoney) || effect.amount.toMinorBigInt() <= 0n || effect.amount.currency.code !== input.currencyCode) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "effects[" + index + "].amount", message: "Every journal effect must be a positive MajikMoney amount in the proposal currency." }]);
    }
    if (!effect.accountId) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "required", path: "effects[" + index + "].accountId", message: "Every journal effect requires a caller-selected account." }]);
    }
    if (effect.side === "debit") debits += effect.amount.toMinorBigInt();
    else credits += effect.amount.toMinorBigInt();
  }
  if (debits !== credits) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "effects", message: "Generated FX journal proposal is not balanced in exact minor units." }]);
  }
  const cloneEffects = input.effects.map((effect) => ({
    ...effect,
    amount: MajikMoney.fromMinor(effect.amount.toMinorString(), effect.amount.currency.code),
  }));
  for (const effect of cloneEffects) Object.freeze(effect.amount);
  return cloneAndFreezeWithMoney({
    ...input,
    effects: cloneEffects,
    debitTotalMinorUnits: debits.toString(),
    creditTotalMinorUnits: credits.toString(),
  });
}

/** Resolve and enforce the exact approved FX policy scope selected by the caller. */
function assertFxPolicy(
  policy: AccountingPolicyReference,
  context: { entityId: AccountingEntityId; bookId: LedgerBookId; accountingBasisId: AccountingBasisId },
  kind: "recognition" | "measurement",
  asOfDate: AccountingDate,
  path = "policy",
): void {
  try {
    resolveAccountingPolicyReference([policy], {
      ...context,
      kind,
      subjectCode: "foreign-currency-accounting",
      asOfDate,
    });
  } catch {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path, message: "An approved, effective-dated foreign-currency policy for the exact entity/book/basis is required." }]);
  }
}

/** Allocate a signed integer ratio using an explicit rounding rule. */
function divideRounded(numerator: bigint, denominator: bigint, mode: ForeignCurrencyRoundingMode): bigint {
  if (denominator <= 0n) throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "denominator", message: "A positive denominator is required." }]);
  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator < 0n ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  const roundUp = mode === "up" ? remainder !== 0n : mode === "half-up" ? remainder * 2n >= denominator : false;
  return sign * (roundUp ? quotient + 1n : quotient);
}

/** Create source-backed initial recognition and a balanced, unposted journal proposal. */
export function createForeignCurrencyInitialRecognition(
  input: ForeignCurrencyInitialRecognitionInput,
): ForeignCurrencyInitialRecognition {
  if (!input || typeof input !== "object" || !input.id || input.id.length > 256) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "required", path: "id", message: "A bounded monetary-item identifier is required." }]);
  }
  if (!(input.foreignAmount instanceof MajikMoney) || input.foreignAmount.toMinorBigInt() <= 0n) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "foreignAmount", message: "Initial foreign amount must be a positive MajikMoney magnitude." }]);
  }
  if (input.spotQuote.kind !== "spot" || input.spotQuote.sourceCurrencyCode !== input.foreignAmount.currency.code ||
      input.spotQuote.targetCurrencyCode !== input.functionalCurrencyCode || input.spotQuote.rateDate !== input.transactionDate) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "spotQuote", message: "Initial recognition requires the caller-selected spot quote in the exact foreign-to-functional direction and transaction date." }]);
  }
  assertFxPolicy(input.recognitionPolicy, input, "recognition", input.transactionDate, "recognitionPolicy");
  const conversion = convertForeignCurrencyAmount(input.foreignAmount, input.spotQuote, input.roundingMode, input.transactionDate);
  const position = createForeignCurrencyPosition({
    id: input.id,
    entityId: input.entityId,
    bookId: input.bookId,
    accountingBasisId: input.accountingBasisId,
    foreignAmount: input.foreignAmount,
    functionalCarryingAmount: conversion.targetAmount,
    measurementDate: input.transactionDate,
    itemSide: input.itemSide,
    sourceReference: input.provenance,
  });
  const positionSide = input.itemSide === "asset" ? "debit" : "credit";
  const offsetSide = positionSide === "debit" ? "credit" : "debit";
  const journalProposal = createJournalProposal({
    id: input.id + ":initial-recognition",
    entityId: input.entityId,
    bookId: input.bookId,
    accountingBasisId: input.accountingBasisId,
    accountingDate: input.transactionDate,
    policy: input.recognitionPolicy,
    currencyCode: input.functionalCurrencyCode,
    provenance: cloneAndFreezeWithMoney(input.provenance),
    effects: [
      { accountId: input.accounts.positionAccountId, side: positionSide, amount: conversion.targetAmount, role: "foreign-currency-position" },
      { accountId: input.accounts.offsetAccountId, side: offsetSide, amount: conversion.targetAmount, role: "initial-recognition-offset" },
    ],
  });
  return cloneAndFreezeWithMoney({
    id: input.id,
    conversion,
    position,
    recognitionPolicy: input.recognitionPolicy,
    journalProposal,
    provenance: input.provenance,
  });
}

/** Initialize the outstanding foreign-currency roll-forward from initial recognition. */
export function createForeignCurrencyOpenItemSnapshot(
  recognition: ForeignCurrencyInitialRecognition,
): ForeignCurrencyOpenItemSnapshot {
  if (!recognition || typeof recognition !== "object") {
    throw new ForeignCurrencyAccountingValidationError([{ code: "required", path: "recognition", message: "Initial recognition evidence is required." }]);
  }
  return cloneAndFreezeWithMoney({
    position: recognition.position,
    outstandingForeignAmount: recognition.position.foreignAmount,
    outstandingFunctionalCarryingAmount: recognition.position.functionalCarryingAmount,
    lastMeasurementDate: recognition.position.measurementDate,
    remeasurements: [],
    settlements: [],
    version: 1,
  });
}

/** Input for recording a source-backed remeasurement against the remaining open position. */
export interface ForeignCurrencyOpenItemRemeasurementInput {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly quote: ForeignCurrencyExchangeRateQuote;
  readonly roundingMode: ForeignCurrencyRoundingMode;
  readonly recognitionClassification: ForeignCurrencyRemeasurement["recognitionClassification"];
  readonly asOfDate: AccountingDate;
  readonly accounts: {
    readonly positionAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossGainAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossLossAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeGainAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeLossAccountId: AccountingIdentifier<"account">;
  };
  readonly provenance: SubledgerProvenance;
}

/** Apply an idempotent carrying-value remeasurement before the next settlement. */
export function recordForeignCurrencyRemeasurement(
  snapshot: ForeignCurrencyOpenItemSnapshot,
  input: ForeignCurrencyOpenItemRemeasurementInput,
): ForeignCurrencyOpenItemSnapshot {
  if (!snapshot || !Number.isSafeInteger(snapshot.version) || snapshot.version < 1 ||
      !input.id || input.id.length > 256 || !input.idempotencyKey || input.idempotencyKey.length > 256) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "snapshot", message: "A versioned open item and bounded remeasurement identifiers are required." }]);
  }
  const replay = snapshot.remeasurements.find((item) => item.idempotencyKey === input.idempotencyKey);
  if (replay) {
    const sameAccounts = replay.accounts.positionAccountId === input.accounts.positionAccountId &&
      replay.accounts.profitOrLossGainAccountId === input.accounts.profitOrLossGainAccountId &&
      replay.accounts.profitOrLossLossAccountId === input.accounts.profitOrLossLossAccountId &&
      replay.accounts.otherComprehensiveIncomeGainAccountId === input.accounts.otherComprehensiveIncomeGainAccountId &&
      replay.accounts.otherComprehensiveIncomeLossAccountId === input.accounts.otherComprehensiveIncomeLossAccountId;
    if (replay.id === input.id && replay.remeasurement.asOfDate === input.asOfDate &&
        replay.remeasurement.quote.id === input.quote.id &&
        replay.roundingMode === input.roundingMode &&
        replay.recognitionClassification === input.recognitionClassification &&
        replay.remeasurement.provenance.eventId === input.provenance.eventId &&
        sameAccounts) return snapshot;
    throw new ForeignCurrencyAccountingValidationError([{ code: "duplicate", path: "idempotencyKey", message: "An FX remeasurement key was reused with different event content." }]);
  }
  if (snapshot.remeasurements.some((event) => event.id === input.id) ||
      snapshot.settlements.some((event) => event.id === input.id || event.provenance.eventId === input.provenance.eventId) ||
      snapshot.remeasurements.some((event) => event.remeasurement.provenance.eventId === input.provenance.eventId)) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "duplicate", path: "id", message: "Remeasurement IDs and source event IDs must be unique within the open item." }]);
  }
  const lastSettlement = snapshot.settlements[snapshot.settlements.length - 1];
  const latestEventDate = lastSettlement !== undefined && lastSettlement.settlementDate > snapshot.lastMeasurementDate
    ? lastSettlement.settlementDate
    : snapshot.lastMeasurementDate;
  if (snapshot.outstandingForeignAmount.toMinorBigInt() <= 0n ||
      !isValidAccountingDate(input.asOfDate) || input.asOfDate < latestEventDate ||
      snapshot.remeasurements.some((event) => event.remeasurement.asOfDate === input.asOfDate) ||
      input.quote.kind !== "closing" || input.quote.rateDate !== input.asOfDate) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "asOfDate", message: "Remeasurement requires a positive open foreign balance and a later valid accounting date." }]);
  }
  const position = createForeignCurrencyPosition({
    id: snapshot.position.id,
    entityId: snapshot.position.entityId,
    bookId: snapshot.position.bookId,
    accountingBasisId: snapshot.position.accountingBasisId,
    foreignAmount: snapshot.outstandingForeignAmount,
    functionalCarryingAmount: snapshot.outstandingFunctionalCarryingAmount,
    measurementDate: snapshot.lastMeasurementDate,
    itemSide: snapshot.position.itemSide,
    sourceReference: snapshot.position.sourceReference,
  });
  const result = calculateForeignCurrencyRemeasurementProposal({
    position,
    proposalId: input.id + ":remeasurement",
    quote: input.quote,
    roundingMode: input.roundingMode,
    recognitionClassification: input.recognitionClassification,
    asOfDate: input.asOfDate,
    accounts: input.accounts,
    provenance: input.provenance,
  });
  const event: ForeignCurrencyRecordedRemeasurement = cloneAndFreezeWithMoney({
    id: input.id,
    idempotencyKey: input.idempotencyKey,
    remeasurement: result.remeasurement,
    ...(result.journalProposal === undefined ? {} : { journalProposal: result.journalProposal }),
    roundingMode: input.roundingMode,
    recognitionClassification: input.recognitionClassification,
    accounts: input.accounts,
  });
  return cloneAndFreezeWithMoney({
    ...snapshot,
    outstandingFunctionalCarryingAmount: result.remeasurement.newTranslatedAmount,
    lastMeasurementDate: input.asOfDate,
    remeasurements: [...snapshot.remeasurements, event],
    version: snapshot.version + 1,
  });
}

/** Apply an idempotent, exact foreign-currency settlement to an open monetary item. */
export function recordForeignCurrencySettlement(
  snapshot: ForeignCurrencyOpenItemSnapshot,
  input: ForeignCurrencySettlementInput,
): ForeignCurrencyOpenItemSnapshot {
  if (!snapshot || typeof snapshot !== "object" || !Number.isSafeInteger(snapshot.version) || snapshot.version < 1) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "snapshot", message: "A valid versioned FX open-item snapshot is required." }]);
  }
  if (!input.id || !input.idempotencyKey || input.id.length > 256 || input.idempotencyKey.length > 256) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "required", path: "idempotencyKey", message: "Settlement and idempotency identifiers are required and bounded." }]);
  }
  const existing = snapshot.settlements.find((item) => item.idempotencyKey === input.idempotencyKey);
  if (existing) {
    const sameAccounts =
      existing.accounts.positionAccountId === input.accounts.positionAccountId &&
      existing.accounts.cashAccountId === input.accounts.cashAccountId &&
      existing.accounts.profitOrLossGainAccountId === input.accounts.profitOrLossGainAccountId &&
      existing.accounts.profitOrLossLossAccountId === input.accounts.profitOrLossLossAccountId &&
      existing.accounts.otherComprehensiveIncomeGainAccountId === input.accounts.otherComprehensiveIncomeGainAccountId &&
      existing.accounts.otherComprehensiveIncomeLossAccountId === input.accounts.otherComprehensiveIncomeLossAccountId;
    if (existing.id === input.id && existing.foreignAmount.currency.code === input.foreignAmount.currency.code &&
        existing.foreignAmount.toMinorBigInt() === input.foreignAmount.toMinorBigInt() &&
        existing.settlementDate === input.settlementDate &&
        existing.quote.id === input.quote.id &&
        existing.roundingMode === input.roundingMode &&
        existing.recognitionClassification === input.recognitionClassification &&
        existing.carryingAllocationRoundingMode === input.carryingAllocationRoundingMode &&
        sameAccounts &&
        existing.provenance.eventId === input.provenance.eventId) return snapshot;
    throw new ForeignCurrencyAccountingValidationError([{ code: "duplicate", path: "idempotencyKey", message: "An FX settlement idempotency key was reused with different event content." }]);
  }
  if (snapshot.settlements.some((item) => item.id === input.id || item.provenance.eventId === input.provenance.eventId) ||
      snapshot.remeasurements.some((item) => item.id === input.id || item.remeasurement.provenance.eventId === input.provenance.eventId)) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "duplicate", path: "id", message: "Settlement IDs and source event IDs must be unique within the open item." }]);
  }
  if (!(input.foreignAmount instanceof MajikMoney) || input.foreignAmount.toMinorBigInt() <= 0n ||
      input.foreignAmount.currency.code !== snapshot.position.foreignAmount.currency.code ||
      input.foreignAmount.toMinorBigInt() > snapshot.outstandingForeignAmount.toMinorBigInt()) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "out-of-range", path: "foreignAmount", message: "Settlement must be a positive amount in the item's currency and cannot exceed the outstanding foreign balance." }]);
  }
  const lastSettlement = snapshot.settlements[snapshot.settlements.length - 1];
  if (input.settlementDate < snapshot.lastMeasurementDate ||
      (lastSettlement !== undefined && input.settlementDate < lastSettlement.settlementDate) ||
      input.quote.rateDate !== input.settlementDate ||
      input.quote.kind !== "spot" ||
      input.quote.sourceCurrencyCode !== snapshot.position.foreignAmount.currency.code ||
      input.quote.targetCurrencyCode !== snapshot.position.functionalCarryingAmount.currency.code) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "settlementDate", message: "Settlement date and spot quote direction must match the recognized foreign-currency item." }]);
  }
  assertFxPolicy(input.quote.policy, snapshot.position, "measurement", input.settlementDate, "quote.policy");
  const settlementConversion = convertForeignCurrencyAmount(input.foreignAmount, input.quote, input.roundingMode, input.settlementDate);
  const outstandingForeign = snapshot.outstandingForeignAmount.toMinorBigInt();
  const settledForeign = input.foreignAmount.toMinorBigInt();
  const carryingOutstanding = snapshot.outstandingFunctionalCarryingAmount.toMinorBigInt();
  const carryingAllocated = settledForeign === outstandingForeign
    ? carryingOutstanding
    : divideRounded(carryingOutstanding * settledForeign, outstandingForeign, input.carryingAllocationRoundingMode);
  const difference = settlementConversion.targetAmount.toMinorBigInt() - carryingAllocated;
  const absoluteDifference = difference < 0n ? -difference : difference;
  const gain = snapshot.position.itemSide === "asset" ? difference > 0n : difference < 0n;
  const outcome = difference === 0n ? "no-difference" : gain ? "gain" : "loss";
  const currencyCode = snapshot.position.functionalCarryingAmount.currency.code;
  const carryingAmount = MajikMoney.fromMinor(carryingAllocated.toString(), currencyCode);
  const exchangeDifference = MajikMoney.fromMinor(absoluteDifference.toString(), currencyCode);
  Object.freeze(carryingAmount);
  Object.freeze(exchangeDifference);
  const effects: ForeignCurrencyJournalEffect[] = [];
  if (snapshot.position.itemSide === "asset") {
    effects.push({ accountId: input.accounts.cashAccountId, side: "debit", amount: settlementConversion.targetAmount, role: "settlement-cash" });
    effects.push({ accountId: input.accounts.positionAccountId, side: "credit", amount: carryingAmount, role: "foreign-currency-position" });
  } else {
    effects.push({ accountId: input.accounts.positionAccountId, side: "debit", amount: carryingAmount, role: "foreign-currency-position" });
    effects.push({ accountId: input.accounts.cashAccountId, side: "credit", amount: settlementConversion.targetAmount, role: "settlement-cash" });
  }
  if (absoluteDifference > 0n) {
    const useGain = outcome === "gain";
    const differenceSide = snapshot.position.itemSide === "asset"
      ? (useGain ? "credit" : "debit")
      : (useGain ? "credit" : "debit");
    const differenceAccountId = input.recognitionClassification === "other-comprehensive-income"
      ? (useGain ? input.accounts.otherComprehensiveIncomeGainAccountId : input.accounts.otherComprehensiveIncomeLossAccountId)
      : (useGain ? input.accounts.profitOrLossGainAccountId : input.accounts.profitOrLossLossAccountId);
    effects.push({
      accountId: differenceAccountId,
      side: differenceSide,
      amount: exchangeDifference,
      role: useGain ? "exchange-gain" : "exchange-loss",
    });
  }
  const journalProposal = createJournalProposal({
    id: input.id + ":settlement",
    entityId: snapshot.position.entityId,
    bookId: snapshot.position.bookId,
    accountingBasisId: snapshot.position.accountingBasisId,
    accountingDate: input.settlementDate,
    policy: input.quote.policy,
    currencyCode,
    provenance: cloneAndFreezeWithMoney(input.provenance),
    effects,
  });
  const settlement: ForeignCurrencySettlement = cloneAndFreezeWithMoney({
    id: input.id,
    idempotencyKey: input.idempotencyKey,
    foreignAmount: input.foreignAmount,
    functionalSettlementAmount: settlementConversion.targetAmount,
    carryingAmountDerecognized: carryingAmount,
    exchangeDifference,
    outcome,
    recognitionClassification: input.recognitionClassification,
    quote: input.quote,
    settlementDate: input.settlementDate,
    journalProposal,
    accounts: input.accounts,
    roundingMode: input.roundingMode,
    carryingAllocationRoundingMode: input.carryingAllocationRoundingMode,
    provenance: input.provenance,
  });
  const remainingForeign = outstandingForeign - settledForeign;
  const remainingCarrying = carryingOutstanding - carryingAllocated;
  return cloneAndFreezeWithMoney({
    ...snapshot,
    outstandingForeignAmount: MajikMoney.fromMinor(remainingForeign.toString(), snapshot.position.foreignAmount.currency.code),
    outstandingFunctionalCarryingAmount: MajikMoney.fromMinor(remainingCarrying.toString(), currencyCode),
    lastMeasurementDate: snapshot.lastMeasurementDate,
    settlements: [...snapshot.settlements, settlement],
    version: snapshot.version + 1,
  });
}

/** Validate posted GL links against every exact effect in an FX journal proposal. */
export function recordForeignCurrencyJournalLineage(
  proposal: ForeignCurrencyJournalProposal,
  journalLinks: readonly SubledgerJournalLink[],
): ForeignCurrencyPostedJournalLineage {
  if (!proposal || !Array.isArray(journalLinks) || journalLinks.length !== proposal.effects.length) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "One posted journal link is required for every proposed FX effect." }]);
  }
  if (proposal.policy.kind !== "recognition" && proposal.policy.kind !== "measurement") {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "proposal.policy", message: "An approved FX recognition or measurement policy is required for posted journal lineage." }]);
  }
  assertFxPolicy(proposal.policy, proposal, proposal.policy.kind, proposal.accountingDate, "proposal.policy");
  const firstLink = journalLinks[0];
  if (firstLink === undefined || journalLinks.some((link) =>
    link.journal.journalId !== firstLink.journal.journalId ||
    link.journal.postingBatchId !== firstLink.journal.postingBatchId
  )) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "Every proposal effect must belong to one posted journal and posting batch." }]);
  }
  const unmatched = [...journalLinks];
  for (const [index, effect] of proposal.effects.entries()) {
    const matchIndex = unmatched.findIndex((link) =>
      link.domain === "foreign-currency-accounting" &&
      link.entityId === proposal.entityId &&
      link.bookId === proposal.bookId &&
      link.accountingBasisId === proposal.accountingBasisId &&
      link.accountId === effect.accountId &&
      link.side === effect.side &&
      link.currencyCode === proposal.currencyCode &&
      link.accountingDate === proposal.accountingDate &&
      link.amount instanceof MajikMoney &&
      link.amount.toMinorBigInt() === effect.amount.toMinorBigInt() &&
      link.provenance.eventId === proposal.provenance.eventId
    );
    if (matchIndex < 0) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "journalLinks[" + index + "]", message: "Posted FX journal link does not match an exact proposed account, side, currency, amount, date, scope or source event." }]);
    }
    unmatched.splice(matchIndex, 1);
  }
  const lineIds = new Set(journalLinks.map((link) => link.journal.journalLineId));
  if (lineIds.size !== journalLinks.length) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "duplicate", path: "journalLinks", message: "Posted FX journal line identifiers must be unique." }]);
  }
  return cloneAndFreezeWithMoney({ proposal, journalLinks });
}

/** Calculate a remeasurement and propose the exact exchange-difference journal. */
export function calculateForeignCurrencyRemeasurementProposal(input: {
  /** Source monetary item. */
  readonly position: ForeignCurrencyPosition;
  /** Optional stable event-specific proposal identifier. */
  readonly proposalId?: string;
  /** Caller-selected quote for the remeasurement date. */
  readonly quote: ForeignCurrencyExchangeRateQuote;
  /** Explicit conversion rounding. */
  readonly roundingMode: ForeignCurrencyRoundingMode;
  /** Caller-owned recognition classification. */
  readonly recognitionClassification: ForeignCurrencyRemeasurement["recognitionClassification"];
  /** Remeasurement date. */
  readonly asOfDate: AccountingDate;
  /** Caller-selected account roles. */
  readonly accounts: {
    readonly positionAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossGainAccountId: AccountingIdentifier<"account">;
    readonly profitOrLossLossAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeGainAccountId: AccountingIdentifier<"account">;
    readonly otherComprehensiveIncomeLossAccountId: AccountingIdentifier<"account">;
  };
  /** Source of the remeasurement request. */
  readonly provenance: SubledgerProvenance;
}): { readonly remeasurement: ForeignCurrencyRemeasurement; readonly journalProposal?: ForeignCurrencyJournalProposal } {
  if (input.quote.kind !== "closing" || input.quote.rateDate !== input.asOfDate) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "quote", message: "Open-item remeasurement requires a caller-selected closing quote dated exactly at the remeasurement cut-off." }]);
  }
  if (input.quote.kind !== "closing" || input.quote.rateDate !== input.asOfDate) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "quote", message: "FX remeasurement requires an explicitly selected closing quote dated exactly at the remeasurement cut-off." }]);
  }
  assertFxPolicy(input.quote.policy, input.position, "measurement", input.asOfDate, "quote.policy");
  const conversion = convertForeignCurrencyAmount(input.position.foreignAmount, input.quote, input.roundingMode, input.asOfDate);
  const remeasurement = calculateForeignCurrencyRemeasurement(
    input.position,
    conversion,
    input.recognitionClassification,
    input.asOfDate,
    input.provenance,
  );
  const differenceMinor = remeasurement.differenceAmount.toMinorBigInt();
  if (differenceMinor === 0n) return cloneAndFreezeWithMoney({ remeasurement });
  const gain = remeasurement.outcome === "gain";
  const recognitionClassification = input.recognitionClassification;
  const differenceAccountId = recognitionClassification === "other-comprehensive-income"
    ? (gain ? input.accounts.otherComprehensiveIncomeGainAccountId : input.accounts.otherComprehensiveIncomeLossAccountId)
    : (gain ? input.accounts.profitOrLossGainAccountId : input.accounts.profitOrLossLossAccountId);
  const positionSide = input.position.itemSide === "asset"
    ? (gain ? "debit" : "credit")
    : (gain ? "debit" : "credit");
  const exchangeSide = positionSide === "debit" ? "credit" : "debit";
  const journalProposal = createJournalProposal({
    id: input.proposalId ?? input.position.id + ":remeasurement:" + input.asOfDate,
    entityId: input.position.entityId,
    bookId: input.position.bookId,
    accountingBasisId: input.position.accountingBasisId,
    accountingDate: input.asOfDate,
    policy: input.quote.policy,
    currencyCode: input.position.functionalCarryingAmount.currency.code,
    provenance: cloneAndFreezeWithMoney(input.provenance),
    effects: [
      {
        accountId: input.accounts.positionAccountId,
        side: positionSide,
        amount: remeasurement.differenceAmount,
        role: "foreign-currency-position",
      },
      {
        accountId: differenceAccountId,
        side: exchangeSide,
        amount: remeasurement.differenceAmount,
        role: gain ? "exchange-gain" : "exchange-loss",
      },
    ],
  });
  return cloneAndFreezeWithMoney({ remeasurement, journalProposal });
}

/** Translate a complete caller-attested foreign-operation trial balance and calculate CTA. */
export function translateForeignOperation(
  input: ForeignCurrencyOperationTranslationInput,
): ForeignCurrencyOperationTranslation {
  if (!input || typeof input !== "object" || !input.id || input.id.length > 256) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "required", path: "id", message: "A bounded translation identifier is required." }]);
  }
  if (!Array.isArray(input.components) || input.components.length === 0 || input.components.length > 5_000) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "resource-limit", path: "components", message: "A non-empty source trial balance of at most 5,000 components is required." }]);
  }
  if (input.functionalCurrencyCode === input.presentationCurrencyCode) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "presentationCurrencyCode", message: "Foreign-operation translation requires distinct functional and presentation currencies." }]);
  }
  assertFxPolicy(input.policy, input, "measurement", input.asOfDate);
  assertFxPolicy(input.presentationPolicy, {
    entityId: input.presentationEntityId,
    bookId: input.presentationBookId,
    accountingBasisId: input.presentationAccountingBasisId,
  }, "measurement", input.asOfDate, "presentationPolicy");
  const componentIds = new Set<string>();
  let sourceDebits = 0n;
  let sourceCredits = 0n;
  let translatedDebits = 0n;
  let translatedCredits = 0n;
  const translated = input.components.map((component, index) => {
    if (!component.id || componentIds.has(component.id) || !(component.amount instanceof MajikMoney) ||
        component.amount.toMinorBigInt() <= 0n || component.amount.currency.code !== input.functionalCurrencyCode) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "invalid-value", path: "components[" + index + "]", message: "Translation components require unique IDs and positive amounts in the foreign operation's functional currency." }]);
    }
    componentIds.add(component.id);
    const expectedKind = component.translationBasis;
    if (component.quote.kind !== expectedKind ||
        component.quote.sourceCurrencyCode !== input.functionalCurrencyCode ||
        component.quote.targetCurrencyCode !== input.presentationCurrencyCode ||
        component.quote.policy.entityId !== input.entityId ||
        component.quote.policy.bookId !== input.bookId ||
        component.quote.policy.accountingBasisId !== input.accountingBasisId) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "components[" + index + "].quote", message: "Each component requires an explicitly selected quote with matching direction and translation-basis kind." }]);
    }
    const conversionDate = component.translationBasis === "closing" ? input.asOfDate : component.quote.rateDate;
    assertFxPolicy(component.quote.policy, input, "measurement", conversionDate, "components[" + index + "].quote.policy");
    if (component.translationBasis === "closing" && component.quote.rateDate !== input.asOfDate) {
      throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "components[" + index + "].quote.rateDate", message: "Closing-rate components require a quote dated exactly at the translation cut-off." }]);
    }
    const conversion = convertForeignCurrencyAmount(component.amount, component.quote, component.roundingMode, conversionDate);
    if (component.side === "debit") {
      sourceDebits += component.amount.toMinorBigInt();
      translatedDebits += conversion.targetAmount.toMinorBigInt();
    } else {
      sourceCredits += component.amount.toMinorBigInt();
      translatedCredits += conversion.targetAmount.toMinorBigInt();
    }
    return cloneAndFreezeWithMoney({ source: component, translatedAmount: conversion.targetAmount });
  });
  if (sourceDebits !== sourceCredits) {
    throw new ForeignCurrencyAccountingValidationError([{ code: "inconsistent", path: "components", message: "The caller-attested source trial balance must balance before foreign-operation translation." }]);
  }
  const ctaSigned = translatedDebits - translatedCredits;
  const ctaMinor = ctaSigned < 0n ? -ctaSigned : ctaSigned;
  const cta = MajikMoney.fromMinor(ctaMinor.toString(), input.presentationCurrencyCode);
  Object.freeze(cta);
  const reserveSide = ctaSigned > 0n ? "credit" : ctaSigned < 0n ? "debit" : undefined;
  const effects: ForeignCurrencyJournalEffect[] = translated.map((component) => ({
    accountId: component.source.presentationAccountId,
    side: component.source.side,
    amount: component.translatedAmount,
    role: "foreign-currency-position",
  }));
  if (reserveSide !== undefined) {
    effects.push({
      accountId: input.translationReserveAccountId,
      side: reserveSide,
      amount: cta,
      role: "translation-reserve",
    });
  }
  const journalProposal = createJournalProposal({
    id: input.id + ":translation",
    entityId: input.presentationEntityId,
    bookId: input.presentationBookId,
    accountingBasisId: input.presentationAccountingBasisId,
    accountingDate: input.asOfDate,
    policy: input.presentationPolicy,
    currencyCode: input.presentationCurrencyCode,
    provenance: cloneAndFreezeWithMoney(input.provenance),
    effects,
  });
  return cloneAndFreezeWithMoney({
    id: input.id,
    functionalCurrencyCode: input.functionalCurrencyCode,
    presentationCurrencyCode: input.presentationCurrencyCode,
    presentationEntityId: input.presentationEntityId,
    presentationBookId: input.presentationBookId,
    presentationAccountingBasisId: input.presentationAccountingBasisId,
    asOfDate: input.asOfDate,
    components: translated,
    cumulativeTranslationAdjustment: cta,
    ...(reserveSide === undefined ? {} : { translationReserveSide: reserveSide }),
    journalProposal,
    policy: input.policy,
    presentationPolicy: input.presentationPolicy,
    provenance: input.provenance,
  });
}

import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isValidAccountingDate } from "../common/validation.js";
import { parseAccountingDate } from "../common/dates.js";
import type { AccountingCurrencyCode, AccountingDate, AccountingIdentifier, AccountingValidationIssue } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import { SpecializedAccountingValidationError } from "./errors.js";

const invalid = (path: string, message: string): AccountingValidationIssue => ({ code: "invalid-value", path, message });
const cloneMoney = (value: MajikMoney): MajikMoney => cloneSubledgerMoney(value);
const assertPolicy = (policy: AccountingPolicyReference, date: string, scopeCode: string): void => {
  resolveAccountingPolicyReference([policy], {
    entityId: policy.entityId,
    bookId: policy.bookId,
    accountingBasisId: policy.accountingBasisId,
    subjectCode: scopeCode,
    kind: policy.kind,
    asOfDate: date as AccountingDate,
  });
};

const assertProvenance = (provenance: SubledgerProvenance, path: string): void => {
  const issues: AccountingValidationIssue[] = [];
  validateProvenance(provenance, path, issues);
  if (issues.length > 0) throw new SpecializedAccountingValidationError(issues);
};

/** Explicit rational FX quote, expressed as target minor units per source minor unit. */
export interface ForeignCurrencyExchangeRateQuote {
  readonly id: string; readonly sourceCurrencyCode: AccountingCurrencyCode; readonly targetCurrencyCode: AccountingCurrencyCode;
  readonly rateDate: string; readonly kind: "spot" | "closing" | "average" | "historical" | "contractual";
  readonly targetMinorNumerator: string; readonly sourceMinorDenominator: string;
  readonly policy: AccountingPolicyReference; readonly provenance: SubledgerProvenance;
}
/** Caller-selected rounding for an FX conversion. */
export type ForeignCurrencyRoundingMode = "half-up" | "down" | "up";
/** Immutable conversion result with exact rounding evidence. */
export interface ForeignCurrencyConversion {
  readonly sourceAmount: MajikMoney; readonly targetAmount: MajikMoney; readonly quote: ForeignCurrencyExchangeRateQuote;
  readonly roundingMode: ForeignCurrencyRoundingMode; readonly roundingRemainderNumerator: string;
}
/** Monetary position retained in foreign and functional currency. */
export interface ForeignCurrencyPosition {
  readonly id: string; readonly foreignAmount: MajikMoney; readonly functionalCarryingAmount: MajikMoney;
  readonly measurementDate: string; readonly itemSide: "asset" | "liability"; readonly sourceReference: SubledgerProvenance;
}
/** Explicit remeasurement difference and P&L/OCI classification. */
export interface ForeignCurrencyRemeasurement {
  readonly position: ForeignCurrencyPosition; readonly newTranslatedAmount: MajikMoney; readonly differenceAmount: MajikMoney;
  readonly outcome: "gain" | "loss" | "no-difference"; readonly recognitionClassification: "profit-or-loss" | "other-comprehensive-income";
  readonly quote: ForeignCurrencyExchangeRateQuote; readonly asOfDate: string; readonly provenance: SubledgerProvenance;
}

/** Creates a source-backed FX quote with an exact rational convention. */
export function createForeignCurrencyExchangeRateQuote(input: ForeignCurrencyExchangeRateQuote): ForeignCurrencyExchangeRateQuote {
  if (!isNonEmptyString(input.id, 256) || input.sourceCurrencyCode === input.targetCurrencyCode ||
      !isValidAccountingDate(input.rateDate) || !/^[1-9]\d*$/.test(input.targetMinorNumerator) ||
      !/^[1-9]\d*$/.test(input.sourceMinorDenominator) || input.targetMinorNumerator.length > 80 ||
      input.sourceMinorDenominator.length > 80) throw new SpecializedAccountingValidationError([invalid("quote", "FX quote identity, currencies, date and positive rational rate are required.")]);
  assertProvenance(input.provenance, "provenance");
  assertPolicy(input.policy, input.rateDate, "foreign-currency-accounting");
  return cloneAndFreeze(input);
}

/** Converts an amount using exact BigInt arithmetic and caller-selected rounding. */
export function convertForeignCurrencyAmount(amount: MajikMoney, quote: ForeignCurrencyExchangeRateQuote, mode: ForeignCurrencyRoundingMode): ForeignCurrencyConversion {
  if (!(amount instanceof MajikMoney) || amount.toMinorBigInt() <= 0n || amount.currency.code !== quote.sourceCurrencyCode) {
    throw new SpecializedAccountingValidationError([invalid("amount", "Positive source amount must match FX quote currency.")]);
  }
  if (!["half-up", "down", "up"].includes(mode)) throw new SpecializedAccountingValidationError([invalid("roundingMode", "Unsupported rounding mode.")]);
  const numerator = amount.toMinorBigInt() * BigInt(quote.targetMinorNumerator);
  const denominator = BigInt(quote.sourceMinorDenominator);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const roundUp = mode === "up" ? remainder !== 0n : mode === "half-up" ? remainder * 2n >= denominator : false;
  const rounded = roundUp ? quotient + 1n : quotient;
  const target = MajikMoney.fromMinor(rounded.toString(), quote.targetCurrencyCode);
  Object.freeze(target);
  return Object.freeze({ sourceAmount: cloneMoney(amount), targetAmount: target, quote: cloneAndFreeze(quote), roundingMode: mode, roundingRemainderNumerator: (numerator - rounded * denominator).toString() });
}

/** Calculates an exchange difference from supplied translation inputs; it never selects a rate. */
export function calculateForeignCurrencyRemeasurement(position: ForeignCurrencyPosition, conversion: ForeignCurrencyConversion,
  classification: ForeignCurrencyRemeasurement["recognitionClassification"], asOfDate: string, provenance: SubledgerProvenance): ForeignCurrencyRemeasurement {
  if (conversion.sourceAmount.currency.code !== position.foreignAmount.currency.code ||
      conversion.sourceAmount.toMinorBigInt() !== position.foreignAmount.toMinorBigInt() ||
      conversion.targetAmount.currency.code !== position.functionalCarryingAmount.currency.code ||
      !isValidAccountingDate(asOfDate) || asOfDate < position.measurementDate) {
    throw new SpecializedAccountingValidationError([invalid("remeasurement", "Conversion must match the position amount/currencies and valid as-of date.")]);
  }
  assertProvenance(provenance, "provenance");
  const delta = conversion.targetAmount.toMinorBigInt() - position.functionalCarryingAmount.toMinorBigInt();
  const absolute = delta < 0n ? -delta : delta;
  const isGain = position.itemSide === "asset" ? delta > 0n : delta < 0n;
  const amount = MajikMoney.fromMinor(absolute.toString(), position.functionalCarryingAmount.currency.code);
  Object.freeze(amount);
  return Object.freeze({ position: Object.freeze({...position,foreignAmount:cloneMoney(position.foreignAmount),functionalCarryingAmount:cloneMoney(position.functionalCarryingAmount),sourceReference:cloneAndFreeze(position.sourceReference)}), newTranslatedAmount: cloneMoney(conversion.targetAmount), differenceAmount: amount,
    outcome: delta === 0n ? "no-difference" : isGain ? "gain" : "loss", recognitionClassification: classification,
    quote: cloneAndFreeze(conversion.quote), asOfDate, provenance: cloneAndFreeze(provenance) });
}

/** Caller-valued lease schedule line. */
export interface LeaseScheduleLine {
  readonly id: string; readonly accountingDate: string; readonly cashPayment: MajikMoney; readonly principalReduction: MajikMoney;
  readonly interestExpense: MajikMoney; readonly rightOfUseDepreciation: MajikMoney; readonly recognized: boolean;
  readonly journalLinks: readonly SubledgerJournalLink[];
}
/** Accounting-side lease snapshot. */
export interface LeaseAccountingRecord {
  readonly id: string; readonly entityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly contractReference: string; readonly commencementDate: string; readonly terminationDateExclusive: string;
  readonly rightOfUseAssetInitialAmount: MajikMoney; readonly leaseLiabilityInitialAmount: MajikMoney;
  readonly accounts: { readonly leaseLiability: AccountingIdentifier<"account">; readonly cash: AccountingIdentifier<"account">;
    readonly interestExpense: AccountingIdentifier<"account">; readonly depreciationExpense: AccountingIdentifier<"account">;
    readonly accumulatedDepreciation: AccountingIdentifier<"account">; };
  readonly policy: AccountingPolicyReference; readonly schedule: readonly LeaseScheduleLine[];
  readonly provenance: SubledgerProvenance; readonly version: number;
}

/** Creates a validated lease record from caller-valued terms and schedule. */
export function createLeaseAccountingRecord(input: Omit<LeaseAccountingRecord, "version" | "schedule"> & { readonly schedule: readonly Omit<LeaseScheduleLine, "recognized" | "journalLinks">[] }): LeaseAccountingRecord {
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.contractReference, 256) ||
      !isValidAccountingDate(input.commencementDate) || !isValidAccountingDate(input.terminationDateExclusive) ||
      input.terminationDateExclusive <= input.commencementDate || !input.schedule.length || input.schedule.length > 1200 ||
      !(input.rightOfUseAssetInitialAmount instanceof MajikMoney) || !(input.leaseLiabilityInitialAmount instanceof MajikMoney) ||
      input.rightOfUseAssetInitialAmount.toMinorBigInt() <= 0n || input.leaseLiabilityInitialAmount.toMinorBigInt() <= 0n ||
      input.rightOfUseAssetInitialAmount.currency.code !== input.leaseLiabilityInitialAmount.currency.code) {
    throw new SpecializedAccountingValidationError([invalid("lease", "Lease identity, term, initial amounts and bounded schedule are required.")]);
  }
  if (input.policy.entityId !== input.entityId || input.policy.bookId !== input.bookId || input.policy.accountingBasisId !== input.accountingBasisId) {
    throw new SpecializedAccountingValidationError([invalid("policy", "Lease policy must match the entity, book and accounting basis.")]);
  }
  assertPolicy(input.policy, input.commencementDate, "lease-accounting");
  assertProvenance(input.provenance, "provenance");
  const currency = input.leaseLiabilityInitialAmount.currency.code;
  const ids = new Set<string>();
  let prior = "";
  const schedule: LeaseScheduleLine[] = input.schedule.map((line, i) => {
    if (!isNonEmptyString(line.id, 256) || ids.has(line.id) || !isValidAccountingDate(line.accountingDate) ||
        line.accountingDate < input.commencementDate || line.accountingDate >= input.terminationDateExclusive ||
        (prior !== "" && line.accountingDate < prior)) throw new SpecializedAccountingValidationError([invalid(`schedule[${i}]`, "Lease line ID/date is invalid or unordered.")]);
    ids.add(line.id); prior = line.accountingDate;
    const amounts = [line.cashPayment, line.principalReduction, line.interestExpense, line.rightOfUseDepreciation];
    if (amounts.some(m => !(m instanceof MajikMoney) || m.currency.code !== currency || m.toMinorBigInt() < 0n) ||
        line.cashPayment.toMinorBigInt() !== line.principalReduction.toMinorBigInt() + line.interestExpense.toMinorBigInt()) {
      throw new SpecializedAccountingValidationError([invalid(`schedule[${i}].amounts`, "Lease values must be non-negative same-currency amounts and cash must equal principal plus interest.")]);
    }
    return Object.freeze({ ...line, cashPayment: cloneMoney(line.cashPayment), principalReduction: cloneMoney(line.principalReduction),
      interestExpense: cloneMoney(line.interestExpense), rightOfUseDepreciation: cloneMoney(line.rightOfUseDepreciation), recognized: false, journalLinks: Object.freeze([]) });
  });
  return Object.freeze({ ...input, rightOfUseAssetInitialAmount: cloneMoney(input.rightOfUseAssetInitialAmount),
    leaseLiabilityInitialAmount: cloneMoney(input.leaseLiabilityInitialAmount), accounts: Object.freeze({ ...input.accounts }),
    policy: cloneAndFreeze(input.policy), schedule: Object.freeze(schedule), provenance: cloneAndFreeze(input.provenance), version: 1 });
}

/** Records a lease schedule line only with matching posted journal links for every non-zero effect. */
export function recordLeaseScheduleRecognition(record: LeaseAccountingRecord, event: { readonly eventId: string; readonly scheduleLineId: string; readonly journalLinks: readonly SubledgerJournalLink[] }): LeaseAccountingRecord {
  const index = record.schedule.findIndex(x => x.id === event.scheduleLineId);
  const line = record.schedule[index];
  if (!line || line.recognized) throw new SpecializedAccountingValidationError([invalid("scheduleLineId", "Lease line is missing or already recognized.")]);
  const expected = [
    [record.accounts.leaseLiability, "debit", line.principalReduction],
    [record.accounts.cash, "credit", line.cashPayment],
    [record.accounts.interestExpense, "debit", line.interestExpense],
    [record.accounts.depreciationExpense, "debit", line.rightOfUseDepreciation],
    [record.accounts.accumulatedDepreciation, "credit", line.rightOfUseDepreciation],
  ] as const;
  const links = event.journalLinks.filter(l => l.domain === "lease-accounting" && l.entityId === record.entityId && l.bookId === record.bookId &&
    l.accountingBasisId === record.accountingBasisId && l.provenance.eventId === event.eventId);
  const required = expected.filter(([, , amount]) => amount.toMinorBigInt() > 0n);
  if (links.length !== required.length || links.length !== event.journalLinks.length ||
      required.some(([accountId, side, amount]) => !links.some(l => l.accountId === accountId && l.side === side &&
        l.amount.currency.code === amount.currency.code && l.amount.toMinorBigInt() === amount.toMinorBigInt()))) {
    throw new SpecializedAccountingValidationError([invalid("journalLinks", "Lease recognition links do not match expected posted account/side/amounts.")]);
  }
  const schedule = record.schedule.map((x, i) => i === index ? Object.freeze({ ...x, recognized: true, journalLinks: Object.freeze(links.map(cloneJournalLinkSnapshot)) }) : x);
  return Object.freeze({ ...record, schedule: Object.freeze(schedule), version: record.version + 1 });
}

/** Intercompany balance side. */
export type IntercompanyBalanceKind = "receivable" | "payable";
/** Immutable source-side reciprocal balance. */
export interface IntercompanyBalanceSnapshot { readonly id: string; readonly transactionReference: string; readonly entityId: AccountingEntityId;
  readonly counterpartyEntityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly kind: IntercompanyBalanceKind; readonly amount: MajikMoney; readonly accountingDate: string; readonly sourceReference: SubledgerProvenance; }
/** Reciprocal matching result. */
export interface IntercompanyBalanceMatch { readonly status: "matched" | "out-of-balance" | "context-mismatch" | "currency-mismatch"; readonly varianceMinorUnits?: string; readonly left: IntercompanyBalanceSnapshot; readonly right: IntercompanyBalanceSnapshot; }
/** Creates a source-side intercompany balance. */
export function createIntercompanyBalanceSnapshot(input: IntercompanyBalanceSnapshot): IntercompanyBalanceSnapshot {
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.transactionReference, 256) || input.entityId === input.counterpartyEntityId ||
      !isValidAccountingDate(input.accountingDate) || !(input.amount instanceof MajikMoney) || input.amount.toMinorBigInt() <= 0n) {
    throw new SpecializedAccountingValidationError([invalid("balance", "Intercompany ID, reciprocal entities, date and positive amount are required.")]);
  }
  assertProvenance(input.sourceReference, "sourceReference");
  return Object.freeze({ ...input, amount: cloneMoney(input.amount), sourceReference: cloneAndFreeze(input.sourceReference) });
}
/** Matches only reciprocal parties, transaction ID, opposite balance direction and same currency. */
export function matchIntercompanyBalances(left: IntercompanyBalanceSnapshot, right: IntercompanyBalanceSnapshot): IntercompanyBalanceMatch {
  const base = {
    left: Object.freeze({ ...left, amount: cloneMoney(left.amount), sourceReference: cloneAndFreeze(left.sourceReference) }),
    right: Object.freeze({ ...right, amount: cloneMoney(right.amount), sourceReference: cloneAndFreeze(right.sourceReference) }),
  };
  if (left.entityId !== right.counterpartyEntityId || right.entityId !== left.counterpartyEntityId ||
      left.transactionReference !== right.transactionReference || left.kind === right.kind) return Object.freeze({ ...base, status: "context-mismatch" });
  if (left.amount.currency.code !== right.amount.currency.code) return Object.freeze({ ...base, status: "currency-mismatch" });
  const variance = right.amount.toMinorBigInt() - left.amount.toMinorBigInt();
  return Object.freeze({ ...base, status: variance === 0n ? "matched" : "out-of-balance", varianceMinorUnits: variance.toString() });
}

/** Method already applied by the consumer to a subsidiary balance before projection. */
export type ConsolidationScopeMethod = "full" | "proportionate" | "equity";

/** Effective-dated entity/book membership in a caller-approved consolidation scope. */
export interface ConsolidationEntityScope {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly method: ConsolidationScopeMethod;
  readonly ownershipPercentageBasisPoints: number;
  readonly effectiveFrom: string;
  readonly effectiveToExclusive?: string;
  readonly sourceReference: SubledgerProvenance;
}

/** Explicit reporting context and pre-resolved consolidation membership. */
export interface ConsolidationScope {
  readonly id: string;
  readonly parentEntityId: AccountingEntityId;
  readonly consolidationBookId: LedgerBookId;
  readonly consolidationBasisId: AccountingBasisId;
  readonly reportingCurrencyCode: AccountingCurrencyCode;
  readonly periodStartDateInclusive: string;
  readonly periodEndDateExclusive: string;
  readonly asOfDate: string;
  readonly entities: readonly ConsolidationEntityScope[];
  readonly policy: AccountingPolicyReference;
  readonly provenance: SubledgerProvenance;
}

/** Creates a bounded scope snapshot from caller-supplied legal/control determinations. */
export function createConsolidationScope(input: ConsolidationScope): ConsolidationScope {
  if (
    !isNonEmptyString(input.id, 256) ||
    !isValidAccountingDate(input.periodStartDateInclusive) ||
    !isValidAccountingDate(input.periodEndDateExclusive) ||
    !isValidAccountingDate(input.asOfDate) ||
    input.periodStartDateInclusive >= input.periodEndDateExclusive ||
    input.asOfDate < input.periodStartDateInclusive ||
    input.asOfDate >= input.periodEndDateExclusive ||
    input.entities.length === 0 ||
    input.entities.length > 10_000
  ) {
    throw new SpecializedAccountingValidationError([invalid("consolidationScope", "Scope identity, reporting period, as-of date and bounded entity membership are required.")]);
  }
  const seen = new Set<string>();
  const entities = input.entities.map((entity, index) => {
    if (
      seen.has(entity.entityId) ||
      !["full", "proportionate", "equity"].includes(entity.method) ||
      !Number.isSafeInteger(entity.ownershipPercentageBasisPoints) ||
      entity.ownershipPercentageBasisPoints <= 0 ||
      entity.ownershipPercentageBasisPoints > 10_000 ||
      !isValidAccountingDate(entity.effectiveFrom) ||
      (entity.effectiveToExclusive !== undefined &&
        (!isValidAccountingDate(entity.effectiveToExclusive) || entity.effectiveToExclusive <= entity.effectiveFrom)) ||
      entity.effectiveFrom > input.asOfDate ||
      (entity.effectiveToExclusive !== undefined && input.asOfDate >= entity.effectiveToExclusive)
    ) {
      throw new SpecializedAccountingValidationError([invalid(`entities[${index}]`, "Consolidation membership must be unique, effective at the as-of date and have a valid method/ownership percentage.")]);
    }
    seen.add(entity.entityId);
    assertProvenance(entity.sourceReference, `entities[${index}].sourceReference`);
    return cloneAndFreeze(entity);
  });
  const parent = entities.find((entity) => entity.entityId === input.parentEntityId);
  if (
    parent === undefined ||
    parent.bookId !== input.consolidationBookId ||
    parent.accountingBasisId !== input.consolidationBasisId
  ) {
    throw new SpecializedAccountingValidationError([invalid("parentEntityId", "The parent must be included with the consolidation book and basis.")]);
  }
  if (
    input.policy.entityId !== input.parentEntityId ||
    input.policy.bookId !== input.consolidationBookId ||
    input.policy.accountingBasisId !== input.consolidationBasisId
  ) {
    throw new SpecializedAccountingValidationError([invalid("policy", "Consolidation policy must match the parent entity, consolidation book and basis.")]);
  }
  assertPolicy(input.policy, input.asOfDate, "consolidation-accounting");
  assertProvenance(input.provenance, "provenance");
  return cloneAndFreeze({ ...input, entities, policy: cloneAndFreeze(input.policy), provenance: cloneAndFreeze(input.provenance) });
}

/** Pre-translated balance supplied by an entity ledger adapter after scope method application. */
export interface ConsolidationBalanceComponent {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly sourceBookId: LedgerBookId;
  readonly sourceBasisId: AccountingBasisId;
  readonly sourceAccountId: AccountingIdentifier<"account">;
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  readonly sourceCurrencyCode: AccountingCurrencyCode;
  readonly sourceBalanceMinorUnits: string;
  readonly reportingCurrencyCode: AccountingCurrencyCode;
  readonly translatedBalanceMinorUnits: string;
  readonly scopeMethodApplied: boolean;
  readonly accountingDate: string;
  readonly sourceReference: SubledgerProvenance;
}

/** Posted elimination evidence supplied by the consolidation journal owner. */
export interface ConsolidationEliminationEvidence {
  readonly id: string;
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  readonly signedAmountMinorUnits: string;
  readonly sourceEntityIds: readonly AccountingEntityId[];
  readonly sourceReference: SubledgerProvenance;
  readonly journalLink: SubledgerJournalLink;
}

/** Net account balance and the component/elimination evidence that produced it. */
export interface ConsolidatedBalanceProjection {
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  readonly consolidatedBalanceMinorUnits: string;
  readonly componentSources: readonly ConsolidationBalanceComponent[];
  readonly eliminationSources: readonly ConsolidationEliminationEvidence[];
}

/** Projects pre-translated components and externally posted eliminations without mutating entity ledgers. */
export function projectConsolidatedBalances(
  scope: ConsolidationScope,
  components: readonly ConsolidationBalanceComponent[],
  eliminations: readonly ConsolidationEliminationEvidence[],
): readonly ConsolidatedBalanceProjection[] {
  if (components.length > 100_000 || eliminations.length > 100_000) {
    throw new SpecializedAccountingValidationError([invalid("components", "Consolidation projection exceeds the supported source count.")]);
  }
  const groups = new Map<string, { total: bigint; components: ConsolidationBalanceComponent[]; eliminations: ConsolidationEliminationEvidence[] }>();
  const componentIds = new Set<string>();
  const eliminationIds = new Set<string>();
  for (const [index, component] of components.entries()) {
    const member = scope.entities.find((entity) =>
      entity.entityId === component.entityId &&
      entity.bookId === component.sourceBookId &&
      entity.accountingBasisId === component.sourceBasisId &&
      entity.effectiveFrom <= component.accountingDate &&
      (entity.effectiveToExclusive === undefined || component.accountingDate < entity.effectiveToExclusive));
    if (
      !isNonEmptyString(component.id, 256) ||
      componentIds.has(component.id) ||
      member === undefined ||
      !component.scopeMethodApplied ||
      component.reportingCurrencyCode !== scope.reportingCurrencyCode ||
      !isValidAccountingDate(component.accountingDate) ||
      component.accountingDate < scope.periodStartDateInclusive ||
      component.accountingDate >= scope.periodEndDateExclusive ||
      component.accountingDate > scope.asOfDate ||
      !/^(?:0|-?[1-9]\d*)$/.test(component.sourceBalanceMinorUnits) ||
      !/^(?:0|-?[1-9]\d*)$/.test(component.translatedBalanceMinorUnits)
    ) {
      throw new SpecializedAccountingValidationError([invalid(`components[${index}]`, "Consolidation component must belong to the effective scope, be pre-translated/method-applied and contain canonical amounts within the reporting period.")]);
    }
    componentIds.add(component.id);
    assertProvenance(component.sourceReference, `components[${index}].sourceReference`);
    let group = groups.get(component.consolidationAccountId);
    if (group === undefined) {
      group = { total: 0n, components: [], eliminations: [] };
      groups.set(component.consolidationAccountId, group);
    }
    group.total += BigInt(component.translatedBalanceMinorUnits);
    group.components.push(cloneAndFreeze(component));
  }
  for (const [index, elimination] of eliminations.entries()) {
    const signed = /^-?(?:0|[1-9]\d*)$/.test(elimination.signedAmountMinorUnits)
      ? BigInt(elimination.signedAmountMinorUnits)
      : null;
    const absolute = signed === null ? 0n : signed < 0n ? -signed : signed;
    const link = elimination.journalLink;
    const sourceEntities = new Set(elimination.sourceEntityIds);
    if (
      !isNonEmptyString(elimination.id, 256) ||
      eliminationIds.has(elimination.id) ||
      signed === null ||
      signed === 0n ||
      elimination.sourceEntityIds.length < 2 ||
      sourceEntities.size !== elimination.sourceEntityIds.length ||
      elimination.sourceEntityIds.some((entityId) => !scope.entities.some((member) => member.entityId === entityId)) ||
      link.domain !== "consolidation-accounting" ||
      link.entityId !== scope.parentEntityId ||
      link.bookId !== scope.consolidationBookId ||
      link.accountingBasisId !== scope.consolidationBasisId ||
      link.accountId !== elimination.consolidationAccountId ||
      link.amount.currency.code !== scope.reportingCurrencyCode ||
      link.amount.toMinorBigInt() !== absolute ||
      link.side !== (signed < 0n ? "credit" : "debit") ||
      link.provenance.eventId !== elimination.sourceReference.eventId
    ) {
      throw new SpecializedAccountingValidationError([invalid(`eliminations[${index}]`, "Elimination must identify in-scope entities and match its posted consolidation journal context, side and amount.")]);
    }
    eliminationIds.add(elimination.id);
    assertProvenance(elimination.sourceReference, `eliminations[${index}].sourceReference`);
    let group = groups.get(elimination.consolidationAccountId);
    if (group === undefined) {
      group = { total: 0n, components: [], eliminations: [] };
      groups.set(elimination.consolidationAccountId, group);
    }
    group.total += signed;
    group.eliminations.push(Object.freeze({
      ...elimination,
      sourceEntityIds: Object.freeze([...elimination.sourceEntityIds]),
      sourceReference: cloneAndFreeze(elimination.sourceReference),
      journalLink: cloneJournalLinkSnapshot(elimination.journalLink),
    }));
  }
  return Object.freeze([...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([accountId, group]) => Object.freeze({
      consolidationAccountId: accountId as AccountingIdentifier<"account">,
      consolidatedBalanceMinorUnits: group.total.toString(),
      componentSources: Object.freeze(group.components),
      eliminationSources: Object.freeze(group.eliminations),
    })));
}

/** Fund restriction kind. */
export type FundRestrictionKind = "unrestricted" | "donor-restricted" | "statutory-restricted" | "board-designated";
/** Immutable fund definition. */
export interface FundDefinition { readonly id: string; readonly entityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly controlAccountId: AccountingIdentifier<"account">; readonly restriction: FundRestrictionKind; readonly openingBalance: MajikMoney;
  readonly restrictionReference?: string; readonly policy: AccountingPolicyReference; readonly provenance: SubledgerProvenance; }
/** Creates a fund definition with source and policy metadata. */
export function createFundDefinition(input: FundDefinition): FundDefinition {
  if (!isNonEmptyString(input.id, 256) || !(input.openingBalance instanceof MajikMoney) || input.openingBalance.toMinorBigInt() < 0n ||
      (input.restriction !== "unrestricted" && !isNonEmptyString(input.restrictionReference ?? "", 512))) throw new SpecializedAccountingValidationError([invalid("fund", "Fund ID, non-negative opening balance and restriction source are required.")]);
  if (input.policy.entityId !== input.entityId || input.policy.bookId !== input.bookId || input.policy.accountingBasisId !== input.accountingBasisId) {
    throw new SpecializedAccountingValidationError([invalid("policy", "Fund policy must match the entity, book and accounting basis.")]);
  }
  assertPolicy(input.policy, input.policy.effectiveFrom, "fund-accounting");
  assertProvenance(input.provenance, "provenance");
  return Object.freeze({ ...input, openingBalance: cloneMoney(input.openingBalance), policy:cloneAndFreeze(input.policy),provenance:cloneAndFreeze(input.provenance) });
}
/** Exact fund closing balance from source-backed posted movements. */
export function calculateFundBalance(fund: FundDefinition, movements: readonly { readonly id: string; readonly kind: "contribution" | "transfer-in" | "transfer-out" | "funded-expense" | "restriction-release"; readonly amount: MajikMoney; readonly accountingDate: string; readonly journalLink: SubledgerJournalLink; readonly sourceReference: SubledgerProvenance }[], asOfDate: string): { readonly closingBalanceMinorUnits: string; readonly increasesMinorUnits: string; readonly decreasesMinorUnits: string } {
  if (!isValidAccountingDate(asOfDate) || movements.length > 100000) throw new SpecializedAccountingValidationError([invalid("movements", "Fund movement date/count is invalid.")]);
  let up = 0n, down = 0n;
  const ids = new Set<string>();
  for (const [i,m] of movements.entries()) {
    if (m.accountingDate > asOfDate) continue;
    if (!isNonEmptyString(m.id,256) || ids.has(m.id) || !(m.amount instanceof MajikMoney) || m.amount.toMinorBigInt() <= 0n || m.amount.currency.code !== fund.openingBalance.currency.code) throw new SpecializedAccountingValidationError([invalid(`movements[${i}]`, "Fund movement ID/amount/currency is invalid.")]);
    ids.add(m.id);
    const l=m.journalLink;
    if(l.domain!=="fund-accounting"||l.entityId!==fund.entityId||l.bookId!==fund.bookId||l.accountingBasisId!==fund.accountingBasisId||l.accountId!==fund.controlAccountId||l.amount.toMinorBigInt()!==m.amount.toMinorBigInt()||l.amount.currency.code!==m.amount.currency.code||l.provenance.eventId!==m.sourceReference.eventId)throw new SpecializedAccountingValidationError([invalid(`movements[${i}].journalLink`,"Fund movement requires an exact posted journal context/source link.")]);
    if(m.kind==="contribution"||m.kind==="transfer-in")up+=m.amount.toMinorBigInt();else down+=m.amount.toMinorBigInt();
  }
  const closing=fund.openingBalance.toMinorBigInt()+up-down;
  if(closing<0n)throw new SpecializedAccountingValidationError([invalid("closingBalance","Fund balance cannot fall below zero.")]);
  return Object.freeze({closingBalanceMinorUnits:closing.toString(),increasesMinorUnits:up.toString(),decreasesMinorUnits:down.toString()});
}

/** Framework profile metadata-only status. */
export type SpecializedFrameworkDateModel = "single-date" | "source-specific-dates" | "publication-and-filing-dependent" | "standard-specific";
/** Specialized framework profile source record. */
export interface SpecializedFrameworkProfile { readonly id: string; readonly authority: string; readonly title: string; readonly jurisdictionCode: string; readonly effectiveDateModel: SpecializedFrameworkDateModel; readonly issuedOn?: string; readonly sourceReferences: readonly string[]; readonly limitations: readonly string[]; readonly implementationStatus: "metadata-only"; }
/** Regulatory overlay source record, separate from framework profiles. */
export interface RegulatoryOverlayProfile { readonly id: string; readonly authority: string; readonly title: string; readonly jurisdictionCode: string; readonly kind: "prudential-reporting" | "statutory-filing" | "recordkeeping" | "electronic-invoicing" | "sector-reportorial"; readonly issuedOn?: string; readonly publishedOn?: string; readonly sourceAsOfDate?: string; readonly effectiveFrom?: string; readonly earlyApplicationFrom?: string; readonly complianceDeadline?: string; readonly commencementDate?: string; readonly sourceReferences: readonly string[]; readonly limitations: readonly string[]; readonly implementationStatus: "metadata-only"; }
/** Source review date for the specialized accounting catalogue. */
export const SPECIALIZED_ACCOUNTING_SOURCE_REVIEW_DATE = parseAccountingDate("2026-12-30");
/** Metadata-only specialized framework catalogue. */
export const SPECIALIZED_FRAMEWORK_PROFILES: readonly SpecializedFrameworkProfile[] = Object.freeze([
 {id:"PH-COOP-PFRF-2022-25",authority:"CDA",title:"Amended Philippine Financial Reporting Framework for Cooperatives",jurisdictionCode:"PH",issuedOn:"2022-09-05",effectiveDateModel:"publication-and-filing-dependent",sourceReferences:["https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf"],limitations:["Effectivity depends on Official Gazette publication and ONAR filing.","Cooperative banks, insurance cooperatives and electric cooperatives are excluded and use PFRS.","No cooperative framework rules are implemented."],implementationStatus:"metadata-only"},
 {id:"PH-IPSAS-PAG-COA-2021-004",authority:"COA",title:"IPSAS with Philippine Application Guidance (COA Circular 2021-004)",jurisdictionCode:"PH",issuedOn:"2021-07-21",effectiveDateModel:"source-specific-dates",sourceReferences:["https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/"],limitations:["Renaming/PAG source only; not a full government accounting implementation."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-IPSAS-HANDBOOK-2026",authority:"IPSASB",title:"2026 Handbook of IPSASB Pronouncements",jurisdictionCode:"GLOBAL",issuedOn:"2026-08-17",effectiveDateModel:"standard-specific",sourceReferences:["https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements"],limitations:["Handbook issue date is not each standard's effective date.","Not a local adoption."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-US-GAAP-ASC",authority:"FASB",title:"Accounting Standards Codification",jurisdictionCode:"US",effectiveDateModel:"standard-specific",sourceReferences:["https://fasb.org/Page/PageContent?PageId=%2Fstaticpages%2Fstandards.html"],limitations:["No topic, transition or disclosure rules implemented."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-IFRS-ISSUED-STANDARDS",authority:"IASB",title:"IFRS Standards issued by IASB",jurisdictionCode:"GLOBAL",effectiveDateModel:"standard-specific",sourceReferences:["https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/","https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/","https://www.ifrs.org/issued-standards/list-of-standards/ifrs-17-insurance-contracts/"],limitations:["Standards and local adoptions have individual effective dates and scope.","No compliance rules implemented."],implementationStatus:"metadata-only"}
]);
/** Exact-ID framework lookup. */
export function findSpecializedFrameworkProfile(id:string):SpecializedFrameworkProfile|undefined{return SPECIALIZED_FRAMEWORK_PROFILES.find(x=>x.id===id);}
/** Metadata-only Philippine regulatory source overlays. */
export const REGULATORY_OVERLAY_PROFILES:readonly RegulatoryOverlayProfile[]=Object.freeze([
 {id:"PH-IC-CL-2025-04-PFRS17-AFS",authority:"Insurance Commission",title:"IC CL 2025-04 PFRS 17 AFS/reportorial requirements",jurisdictionCode:"PH",kind:"sector-reportorial",issuedOn:"2025-03-10",effectiveFrom:"2027-01-01",earlyApplicationFrom:"2025-01-01",sourceReferences:["https://www.insurance.gov.ph/wp-content/uploads/2025/03/IC-Circular-Letter-No.-2025-04_Application-of-Philippine-Financial-Reporting-Standard-17-Insurance-Contracts-in-the-AFS-and-Preparation-of-IC-Reportorial-Requirements.pdf"],limitations:["IC CL 2025-05 separately addresses HMO reporting.","No actuarial/PFRS17 schedule rules implemented."],implementationStatus:"metadata-only"},
 {id:"PH-BSP-CL-2026-002-FRP-MOA",authority:"BSP",title:"CL-2026-002 Bank FRP Manual of Accounts",jurisdictionCode:"PH",kind:"prudential-reporting",issuedOn:"2026-01-23",sourceAsOfDate:"2025-12-31",sourceReferences:["https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf","https://www.bsp.gov.ph/Regulations/FRPReportFormatsAndSchedules/FRP_MoA.pdf"],limitations:["2025-12-31 is source-as-of date, not universal effective-from date.","No FRP report generation."],implementationStatus:"metadata-only"},
 {id:"PH-SEC-MC-2026-22",authority:"SEC",title:"MC 22, Series 2026 PFRS/PIC adoptions",jurisdictionCode:"PH",kind:"statutory-filing",issuedOn:"2026-07-15",publishedOn:"2026-07-23",sourceReferences:["https://www.sec.gov.ph/wp-content/uploads/2026/07/2026MC_SEC-MC-No.-22-S.-of-2026-Adoption-of-PFRSs-and-PIC-QAs.pdf"],limitations:["Pronouncement effective dates and issuer scope differ.","No SEC filing checks implemented."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMO-2021-09",authority:"BIR",title:"RMO 9-2021 computerized accounting system records",jurisdictionCode:"PH",kind:"recordkeeping",issuedOn:"2021-01-26",sourceReferences:["https://bir-cdn.bir.gov.ph/local/pdf/RMO%20No.%209-2021.pdf"],limitations:["Recordkeeping is not a financial reporting framework.","No BIR registration."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMC-65-2025",authority:"BIR",title:"RMC 65-2025 Books of Accounts",jurisdictionCode:"PH",kind:"recordkeeping",issuedOn:"2025-07-02",sourceReferences:["https://www.bir.gov.ph/2025-Revenue-Memorandum-Circulars"],limitations:["Taxpayer applicability and registration rules need current review."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMC-123-2026",authority:"BIR",title:"RMC 123-2026 e-invoice deadline extension",jurisdictionCode:"PH",kind:"electronic-invoicing",issuedOn:"2026-12-18",complianceDeadline:"2027-04-30",commencementDate:"2027-05-01",sourceReferences:["https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%20123-2026-redacted.pdf"],limitations:["Only for taxpayers within the cited rules and exceptions.","No e-invoice issue or BIR registration."],implementationStatus:"metadata-only"}
]);
/** Exact-ID regulatory overlay lookup. */
export function findRegulatoryOverlayProfile(id:string):RegulatoryOverlayProfile|undefined{return REGULATORY_OVERLAY_PROFILES.find(x=>x.id===id);}

/** Output report artifact manifest. */
export interface ReportingArtifactManifest {readonly id:string;readonly kind:"financial-statement"|"management-report"|"regulatory-schedule"|"books-of-accounts-export"|"reconciliation"|"other";readonly artifactSystem:string;readonly artifactReference:string;readonly mediaType:string;readonly contentFingerprint:string;readonly jurisdictionCode:string;readonly periodStartDateInclusive:string;readonly periodEndDateExclusive:string;readonly asOfDate:string;readonly generatedAt:string;readonly frameworkProfileId?:string;readonly regulatoryOverlayId?:string;readonly policyReferences:readonly string[];readonly sourceReferences:readonly SubledgerProvenance[];readonly status:"prepared"|"reviewed-by-consumer"|"submitted-by-consumer";readonly evidenceReference?:string;readonly limitations:readonly string[];}
/** Creates an immutable report artifact evidence manifest; status is consumer-owned, not regulator acceptance. */
export function createReportingArtifactManifest(input:ReportingArtifactManifest):ReportingArtifactManifest {
 if(!isNonEmptyString(input.id,256)||!isNonEmptyString(input.artifactSystem,128)||!isNonEmptyString(input.artifactReference,512)||!isNonEmptyString(input.mediaType,128)||!isNonEmptyString(input.contentFingerprint,256)||
 !isValidAccountingDate(input.periodStartDateInclusive)||!isValidAccountingDate(input.periodEndDateExclusive)||!isValidAccountingDate(input.asOfDate)||input.periodStartDateInclusive>=input.periodEndDateExclusive||input.asOfDate<input.periodStartDateInclusive||input.asOfDate>=input.periodEndDateExclusive||
 !input.limitations.length||input.sourceReferences.length>100000||(input.status!=="prepared"&&!isNonEmptyString(input.evidenceReference??"",512)))throw new SpecializedAccountingValidationError([invalid("manifest","Artifact identifiers, fingerprint, valid period, sources, limitations and external status evidence are required.")]);
 for(const [i,s]of input.sourceReferences.entries())assertProvenance(s,`sourceReferences[${i}]`);
 return cloneAndFreeze(input);
}

/** Kind of externally determined assessment result recorded by the accounting layer. */
export type TaxAssessmentKind = "current-income" | "deferred-income" | "withholding" | "other";

/**
 * Source-owned tax assessment facts supplied by an external tax engine or qualified adviser.
 * This contract records the assessed expense and context; it does not calculate tax or interpret tax law.
 */
export interface TaxAssessmentResult {
  /** Stable result identifier from the assessment owner. */
  readonly id: string;
  /** Jurisdiction whose tax assessment is being recorded. */
  readonly jurisdictionCode: string;
  /** High-level tax category supplied by the assessment owner. */
  readonly taxType: TaxAssessmentKind;
  /** Inclusive beginning of the assessment period. */
  readonly periodStartDateInclusive: string;
  /** Exclusive end of the assessment period. */
  readonly periodEndDateExclusive: string;
  /** Accounting date on which the result is to be recorded. */
  readonly accountingDate: string;
  /** Entity owning the assessment. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the posting. */
  readonly bookId: LedgerBookId;
  /** Accounting basis for the posting. */
  readonly accountingBasisId: AccountingBasisId;
  /** Positive assessed tax expense in the book's functional currency. */
  readonly taxExpense: MajikMoney;
  /** Stable fingerprint of the external assessment result. */
  readonly resultFingerprint: string;
  /** Provenance of the external tax assessment. */
  readonly sourceReference: SubledgerProvenance;
}

/** Records an externally calculated tax assessment only against balanced, matching posted journal links. */
export function recordTaxAssessmentResult(
  assessment: TaxAssessmentResult,
  event: { readonly eventId: string; readonly journalLinks: readonly SubledgerJournalLink[] },
  recordedAt: string,
): { readonly assessment: TaxAssessmentResult; readonly journalLinks: readonly SubledgerJournalLink[]; readonly recordedAt: string } {
  if (
    !isNonEmptyString(assessment.id, 256) ||
    !isNonEmptyString(assessment.jurisdictionCode, 32) ||
    !["current-income", "deferred-income", "withholding", "other"].includes(assessment.taxType) ||
    !isValidAccountingDate(assessment.periodStartDateInclusive) ||
    !isValidAccountingDate(assessment.periodEndDateExclusive) ||
    assessment.periodStartDateInclusive >= assessment.periodEndDateExclusive ||
    !isValidAccountingDate(assessment.accountingDate) ||
    assessment.accountingDate < assessment.periodStartDateInclusive ||
    assessment.accountingDate >= assessment.periodEndDateExclusive ||
    !isValidAccountingDate(recordedAt) ||
    recordedAt < assessment.accountingDate ||
    !isNonEmptyString(assessment.resultFingerprint, 256) ||
    !(assessment.taxExpense instanceof MajikMoney) ||
    assessment.taxExpense.toMinorBigInt() <= 0n ||
    !isNonEmptyString(event.eventId, 256) ||
    event.journalLinks.length === 0 ||
    event.journalLinks.length > 50
  ) {
    throw new SpecializedAccountingValidationError([invalid("taxAssessment", "Assessment identity, period, positive expense, fingerprint, event and recording date are required.")]);
  }
  assertProvenance(assessment.sourceReference, "sourceReference");
  let debits = 0n;
  let credits = 0n;
  for (const [index, link] of event.journalLinks.entries()) {
    if (
      link.domain !== "tax-accounting" ||
      link.entityId !== assessment.entityId ||
      link.bookId !== assessment.bookId ||
      link.accountingBasisId !== assessment.accountingBasisId ||
      link.amount.currency.code !== assessment.taxExpense.currency.code ||
      link.amount.toMinorBigInt() <= 0n ||
      link.provenance.eventId !== event.eventId
    ) {
      throw new SpecializedAccountingValidationError([invalid(`journalLinks[${index}]`, "Tax journal link context, currency, amount or event differs from assessment.")]);
    }
    if (link.side === "debit") debits += link.amount.toMinorBigInt();
    else credits += link.amount.toMinorBigInt();
  }
  if (debits !== assessment.taxExpense.toMinorBigInt() || credits !== debits) {
    throw new SpecializedAccountingValidationError([invalid("journalLinks", "Tax journal links must balance and debit the assessed tax expense exactly.")]);
  }
  return Object.freeze({
    assessment: Object.freeze({ ...assessment, taxExpense: cloneMoney(assessment.taxExpense), sourceReference: cloneAndFreeze(assessment.sourceReference) }),
    journalLinks: Object.freeze(event.journalLinks.map(cloneJournalLinkSnapshot)),
    recordedAt,
  });
}

/** Source-linked government accounting effect. */
export interface GovernmentAccountingEffect {readonly id:string;readonly transactionReference:string;readonly entityId:AccountingEntityId;readonly bookId:LedgerBookId;readonly accountingBasisId:AccountingBasisId;readonly kind:"appropriation"|"allotment"|"obligation"|"disbursement"|"adjustment"|"reversion";readonly amount:MajikMoney;readonly accountingDate:string;readonly authorityReference:string;readonly accountId:AccountingIdentifier<"account">;readonly journalLink:SubledgerJournalLink;readonly sourceReference:SubledgerProvenance;}
/** Validates a government transaction against the journal line that posted its accounting effect. */
export function createGovernmentAccountingEffect(x:GovernmentAccountingEffect):GovernmentAccountingEffect{
 const l=x.journalLink;if(!isNonEmptyString(x.id,256)||!isNonEmptyString(x.transactionReference,256)||!isNonEmptyString(x.authorityReference,512)||!isValidAccountingDate(x.accountingDate)||!(x.amount instanceof MajikMoney)||x.amount.toMinorBigInt()<=0n||l.domain!=="government-accounting"||l.entityId!==x.entityId||l.bookId!==x.bookId||l.accountingBasisId!==x.accountingBasisId||l.accountId!==x.accountId||l.amount.currency.code!==x.amount.currency.code||l.amount.toMinorBigInt()!==x.amount.toMinorBigInt()||l.provenance.eventId!==x.sourceReference.eventId)throw new SpecializedAccountingValidationError([invalid("governmentEffect","Government effect must match authority, source and posted journal context.")]);
 assertProvenance(x.sourceReference,"sourceReference");return Object.freeze({...x,amount:cloneMoney(x.amount),journalLink:cloneJournalLinkSnapshot(x.journalLink),sourceReference:cloneAndFreeze(x.sourceReference)});
}

/** Supported broad industry families for caller-supplied measurement facts. */
export type SpecializedIndustrySector = "banking" | "insurance" | "agriculture" | "extractives" | "utilities";

/** Broad monetary fact category; no sector-specific accounting treatment is inferred. */
export type SpecializedIndustryFactKind = "asset" | "liability" | "revenue" | "expense" | "capital" | "other";

/** Source-linked monetary measurement supplied by a specialist system or adviser. */
export interface SpecializedIndustryMeasurement {
  /** Stable measurement identifier. */
  readonly id: string;
  /** Legal entity to which the measurement belongs. */
  readonly entityId: AccountingEntityId;
  /** Industry family selected by the caller. */
  readonly sector: SpecializedIndustrySector;
  /** Broad fact category selected by the caller. */
  readonly factKind: SpecializedIndustryFactKind;
  /** Caller-valued monetary amount; signs are preserved without interpretation. */
  readonly measuredAmount: MajikMoney;
  /** Date on which the measurement applies. */
  readonly measurementDate: string;
  /** Source evidence for the measurement. */
  readonly sourceReference: SubledgerProvenance;
}

/** Caller-supplied government budget-control balances from an authoritative external source. */
export interface GovernmentBudgetControlSnapshot {
  readonly id: string;
  readonly agencyReference: string;
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly authorityReference: string;
  readonly appropriation: MajikMoney;
  readonly allotment: MajikMoney;
  readonly obligation: MajikMoney;
  readonly disbursement: MajikMoney;
  readonly asOfDate: string;
  readonly policy: AccountingPolicyReference;
  readonly sourceReference: SubledgerProvenance;
}

/** Creates a bounded snapshot after validating the supplied budget-control sequence and provenance. */
export function createGovernmentBudgetControlSnapshot(input: GovernmentBudgetControlSnapshot): GovernmentBudgetControlSnapshot {
  const amounts = [input.appropriation, input.allotment, input.obligation, input.disbursement];
  if (
    !isNonEmptyString(input.id, 256) ||
    !isNonEmptyString(input.agencyReference, 256) ||
    !isNonEmptyString(input.authorityReference, 512) ||
    !isValidAccountingDate(input.asOfDate) ||
    amounts.some((amount) => !(amount instanceof MajikMoney) || amount.toMinorBigInt() < 0n) ||
    amounts.some((amount) => amount.currency.code !== input.appropriation.currency.code) ||
    input.allotment.toMinorBigInt() > input.appropriation.toMinorBigInt() ||
    input.obligation.toMinorBigInt() > input.allotment.toMinorBigInt() ||
    input.disbursement.toMinorBigInt() > input.obligation.toMinorBigInt()
  ) {
    throw new SpecializedAccountingValidationError([invalid("budgetControl", "Budget-control identity, source, date and same-currency appropriation/allotment/obligation/disbursement sequence are required.")]);
  }
  if (
    input.policy.entityId !== input.entityId ||
    input.policy.bookId !== input.bookId ||
    input.policy.accountingBasisId !== input.accountingBasisId
  ) {
    throw new SpecializedAccountingValidationError([invalid("policy", "Government budget policy must match the entity, book and accounting basis.")]);
  }
  assertPolicy(input.policy, input.asOfDate, "government-accounting");
  assertProvenance(input.sourceReference, "sourceReference");
  return Object.freeze({
    ...input,
    appropriation: cloneMoney(input.appropriation),
    allotment: cloneMoney(input.allotment),
    obligation: cloneMoney(input.obligation),
    disbursement: cloneMoney(input.disbursement),
    policy: cloneAndFreeze(input.policy),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

/** Exact arithmetic over a caller-supplied, validated government budget-control snapshot. */
export function calculateGovernmentBudgetAvailability(snapshot: GovernmentBudgetControlSnapshot): {
  readonly unobligatedAppropriationMinorUnits: string;
  readonly unobligatedAllotmentMinorUnits: string;
  readonly unpaidObligationsMinorUnits: string;
  readonly disbursedMinorUnits: string;
} {
  return Object.freeze({
    unobligatedAppropriationMinorUnits: (snapshot.appropriation.toMinorBigInt() - snapshot.allotment.toMinorBigInt()).toString(),
    unobligatedAllotmentMinorUnits: (snapshot.allotment.toMinorBigInt() - snapshot.obligation.toMinorBigInt()).toString(),
    unpaidObligationsMinorUnits: (snapshot.obligation.toMinorBigInt() - snapshot.disbursement.toMinorBigInt()).toString(),
    disbursedMinorUnits: snapshot.disbursement.toMinorBigInt().toString(),
  });
}

/** Groups caller-valued monetary facts by entity, sector, fact kind and currency. */
export function summarizeSpecializedIndustryMeasurements(
  items: readonly SpecializedIndustryMeasurement[],
): readonly {
  readonly entityId: AccountingEntityId;
  readonly sector: SpecializedIndustrySector;
  readonly factKind: SpecializedIndustryFactKind;
  readonly currencyCode: string;
  readonly totalMinorUnits: string;
  readonly sources: readonly SpecializedIndustryMeasurement[];
}[] {
  if (!Array.isArray(items) || items.length > 100_000) {
    throw new SpecializedAccountingValidationError([invalid("items", "Specialist measurement count exceeds the supported limit.")]);
  }
  const groups = new Map<string, { first: SpecializedIndustryMeasurement; total: bigint; sources: SpecializedIndustryMeasurement[] }>();
  const ids = new Set<string>();
  for (const [index, item] of items.entries()) {
    if (
      !isNonEmptyString(item.id, 256) ||
      ids.has(item.id) ||
      !["banking", "insurance", "agriculture", "extractives", "utilities"].includes(item.sector) ||
      !["asset", "liability", "revenue", "expense", "capital", "other"].includes(item.factKind) ||
      !(item.measuredAmount instanceof MajikMoney) ||
      !isValidAccountingDate(item.measurementDate)
    ) {
      throw new SpecializedAccountingValidationError([invalid(`items[${index}]`, "Industry measurement identity, sector, fact kind, monetary value and date are required.")]);
    }
    ids.add(item.id);
    assertProvenance(item.sourceReference, `items[${index}].sourceReference`);
    const key = [item.entityId, item.sector, item.factKind, item.measuredAmount.currency.code].join("|");
    let group = groups.get(key);
    if (group === undefined) {
      group = { first: item, total: 0n, sources: [] };
      groups.set(key, group);
    }
    group.total += item.measuredAmount.toMinorBigInt();
    group.sources.push(Object.freeze({ ...item, measuredAmount: cloneMoney(item.measuredAmount), sourceReference: cloneAndFreeze(item.sourceReference) }));
  }
  return Object.freeze([...groups.values()].map((group) => Object.freeze({
    entityId: group.first.entityId,
    sector: group.first.sector,
    factKind: group.first.factKind,
    currencyCode: group.first.measuredAmount.currency.code,
    totalMinorUnits: group.total.toString(),
    sources: Object.freeze(group.sources),
  })));
}

/** Metadata-only framework sources included in the Wave D catalogue. */
export const SPECIALIZED_ACCOUNTING_SOURCE_REGISTER = Object.freeze({
 reviewDate: SPECIALIZED_ACCOUNTING_SOURCE_REVIEW_DATE,
 frameworkIds: Object.freeze(SPECIALIZED_FRAMEWORK_PROFILES.map(x=>x.id)),
 overlayIds: Object.freeze(REGULATORY_OVERLAY_PROFILES.map(x=>x.id)),
});

function cloneJournalLinkSnapshot(link:SubledgerJournalLink):SubledgerJournalLink{return Object.freeze({...link,amount:cloneMoney(link.amount),journal:Object.freeze({...link.journal}),provenance:cloneAndFreeze(link.provenance),postedBy:Object.freeze({...link.postedBy})});}

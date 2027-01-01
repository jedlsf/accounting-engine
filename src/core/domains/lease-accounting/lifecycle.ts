import { MajikMoney } from "@thezelijah/majik-money";
import { CashFlowSeries, QuantiFiDecimal, TimeValueOfMoney } from "@thezelijah/quanti-fi";
import { cloneAndFreezeWithMoney } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import type { LeaseAccountingRecord, LeaseDiscountRateEvidence, LeaseLiabilityPayment } from "./types.js";
import { LeaseAccountingValidationError } from "./errors.js";

/** Semantic role for one caller-mapped lease journal effect. */
export type LeaseJournalRole =
  | "right-of-use-asset"
  | "lease-liability"
  | "cash"
  | "restoration-provision"
  | "interest-expense"
  | "depreciation-expense"
  | "accumulated-depreciation"
  | "impairment-loss"
  | "modification-gain"
  | "modification-loss"
  | "termination-gain"
  | "termination-loss";

/** Positive magnitude posting effect in a caller-selected account. */
export interface LeaseJournalEffect {
  readonly accountId: AccountingIdentifier<"account">;
  readonly side: "debit" | "credit";
  readonly amount: MajikMoney;
  readonly role: LeaseJournalRole;
}

/** Balanced unposted journal proposal with its exact lease source event. */
export interface LeaseJournalProposal {
  readonly id: string;
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly accountingDate: AccountingDate;
  /** Approved lease measurement policy retained with the posting request. */
  readonly policy: LeaseAccountingRecord["policy"];
  readonly currencyCode: string;
  readonly provenance: SubledgerProvenance;
  readonly effects: readonly LeaseJournalEffect[];
  readonly debitTotalMinorUnits: string;
  readonly creditTotalMinorUnits: string;
}

/** Posted journal links validated against a lease proposal. */
export interface LeasePostedJournalLineage {
  readonly proposal: LeaseJournalProposal;
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Account roles required to propose the commencement entry. */
export interface LeaseInitialRecognitionAccounts {
  readonly rightOfUseAsset: AccountingIdentifier<"account">;
  readonly leaseLiability: AccountingIdentifier<"account">;
  readonly cash: AccountingIdentifier<"account">;
  readonly restorationProvision: AccountingIdentifier<"account">;
}

/** Accounts for period-effective interest recognition. */
export interface LeaseInterestAccounts {
  readonly leaseLiability: AccountingIdentifier<"account">;
  readonly interestExpense: AccountingIdentifier<"account">;
  readonly cash: AccountingIdentifier<"account">;
}

/** Caller-selected per-period rate and cash evidence for an effective-interest schedule. */
export interface LeaseEffectiveInterestPeriodInput {
  readonly id: string;
  readonly accountingDate: AccountingDate;
  /** Non-negative effective rate numerator for this period. */
  readonly effectiveRateNumerator: string;
  /** Positive effective rate denominator for this period. */
  readonly effectiveRateDenominator: string;
  readonly cashPayment: MajikMoney;
  readonly paymentIds: readonly string[];
  readonly roundingMode: "half-up" | "down" | "up";
  readonly provenance: SubledgerProvenance;
}

/** One exact effective-interest calculation, retaining source and rounding evidence. */
export interface LeaseEffectiveInterestPeriod {
  readonly id: string;
  readonly accountingDate: AccountingDate;
  readonly openingLiability: MajikMoney;
  readonly interestAccretion: MajikMoney;
  readonly cashPayment: MajikMoney;
  readonly principalReduction: MajikMoney;
  readonly closingLiability: MajikMoney;
  readonly effectiveRateNumerator: string;
  readonly effectiveRateDenominator: string;
  readonly roundingMode: "half-up" | "down" | "up";
  readonly paymentIds: readonly string[];
  readonly provenance: SubledgerProvenance;
  readonly journalProposal?: LeaseJournalProposal;
}

/** Complete effective-interest schedule built from explicit per-period rate evidence. */
export interface LeaseEffectiveInterestSchedule {
  readonly leaseId: string;
  readonly asOfDate: AccountingDate;
  readonly periods: readonly LeaseEffectiveInterestPeriod[];
  readonly closingLiability: MajikMoney;
  readonly sourceRecordVersion: number;
}

/** Accounts for ROU depreciation. */
export interface LeaseDepreciationAccounts {
  readonly depreciationExpense: AccountingIdentifier<"account">;
  readonly accumulatedDepreciation: AccountingIdentifier<"account">;
}

/** Caller-defined useful-life allocation period. */
export interface LeaseDepreciationPeriodInput {
  readonly id: string;
  readonly accountingDate: AccountingDate;
  readonly unitsOfUse?: string;
  readonly provenance: SubledgerProvenance;
}

/** Depreciation allocation for one accounting period. */
export interface LeaseDepreciationPeriod {
  readonly id: string;
  readonly accountingDate: AccountingDate;
  readonly depreciationAmount: MajikMoney;
  readonly accumulatedDepreciation: MajikMoney;
  readonly carryingAmount: MajikMoney;
  readonly provenance: SubledgerProvenance;
  readonly journalProposal?: LeaseJournalProposal;
}

/** Supported caller-selected ROU depreciation allocation methods. */
export type LeaseDepreciationMethod = "straight-line" | "units-of-production";

/** Input for creating a deterministically rounded ROU depreciation schedule. */
export interface LeaseDepreciationScheduleInput {
  readonly lease: LeaseAccountingRecord;
  readonly asOfDate: AccountingDate;
  readonly method: LeaseDepreciationMethod;
  /** Caller-supplied residual value retained in the ROU asset. */
  readonly residualAmount: MajikMoney;
  /** Straight-line periods: the number of periods over which depreciable value is allocated. */
  readonly usefulLifePeriods?: number;
  /** Units-of-production: caller-provided total expected units. */
  readonly totalExpectedUnits?: string;
  readonly periods: readonly LeaseDepreciationPeriodInput[];
  readonly accounts: LeaseDepreciationAccounts;
}

/** Immutable depreciation schedule with original estimate/source lineage. */
export interface LeaseDepreciationSchedule {
  readonly leaseId: string;
  readonly method: LeaseDepreciationMethod;
  readonly depreciableAmount: MajikMoney;
  readonly totalExpectedUnits?: string;
  readonly periods: readonly LeaseDepreciationPeriod[];
  readonly sourceRecordVersion: number;
}

/** Caller-selected accounting treatment for a modification or reassessment. */
export type LeaseRemeasurementDecision =
  | "remeasure-existing-lease"
  | "separate-lease"
  | "no-remeasurement";

/** Future cash flows selected by the caller for a lease remeasurement. */
export interface LeaseRemeasurementInput {
  readonly lease: LeaseAccountingRecord;
  readonly eventId: string;
  readonly eventDate: AccountingDate;
  readonly eventType: "modification" | "reassessment" | "index-or-rate-reset";
  readonly decision: LeaseRemeasurementDecision;
  /** Latest carrying liability at the event date; do not infer it from commencement. */
  readonly currentLiabilityCarryingAmount: MajikMoney;
  readonly futurePayments: readonly LeaseLiabilityPayment[];
  readonly discountRate: LeaseDiscountRateEvidence;
  readonly rightOfUseAssetAdjustmentMinorUnits: string;
  readonly accounts: {
    readonly rightOfUseAsset: AccountingIdentifier<"account">;
    readonly leaseLiability: AccountingIdentifier<"account">;
    readonly gainAccount: AccountingIdentifier<"account">;
    readonly lossAccount: AccountingIdentifier<"account">;
  };
  readonly provenance: SubledgerProvenance;
}

/** Output of remeasuring an existing lease or retaining an alternative decision. */
export interface LeaseRemeasurementResult {
  readonly leaseId: string;
  readonly eventId: string;
  readonly eventType: LeaseRemeasurementInput["eventType"];
  readonly decision: LeaseRemeasurementDecision;
  readonly previousLiability: MajikMoney;
  readonly remeasuredLiability: MajikMoney;
  readonly liabilityChange: MajikMoney;
  /** Signed liability change in exact minor units; positive increases the liability. */
  readonly liabilityChangeMinorUnits: string;
  readonly rightOfUseAssetAdjustment: MajikMoney;
  /** Signed ROU adjustment in exact minor units; positive increases the asset. */
  readonly rightOfUseAssetAdjustmentMinorUnits: string;
  readonly journalProposal?: LeaseJournalProposal;
  readonly effectiveDiscountRate: LeaseDiscountRateEvidence;
  readonly provenance: SubledgerProvenance;
}

/** Explicit impairment inputs and caller-selected accounts. */
export interface LeaseImpairmentInput {
  readonly lease: LeaseAccountingRecord;
  readonly eventId: string;
  readonly accountingDate: AccountingDate;
  readonly rightOfUseCarryingAmount: MajikMoney;
  readonly recoverableAmount: MajikMoney;
  readonly impairmentLossAccount: AccountingIdentifier<"account">;
  readonly rightOfUseAssetOrAllowanceAccount: AccountingIdentifier<"account">;
  readonly provenance: SubledgerProvenance;
}

/** Impairment result with caller-provided recoverable amount and journal proposal. */
export interface LeaseImpairmentResult {
  readonly leaseId: string;
  readonly eventId: string;
  readonly preImpairmentCarryingAmount: MajikMoney;
  readonly callerSuppliedRecoverableAmount: MajikMoney;
  readonly impairmentLoss: MajikMoney;
  readonly postImpairmentCarryingAmount: MajikMoney;
  readonly journalProposal?: LeaseJournalProposal;
  readonly provenance: SubledgerProvenance;
}

/** Termination inputs; all derecognition and settlement amounts are caller-supplied. */
export interface LeaseTerminationInput {
  readonly lease: LeaseAccountingRecord;
  readonly eventId: string;
  readonly terminationDate: AccountingDate;
  readonly leaseLiabilityCarryingAmount: MajikMoney;
  readonly rightOfUseCarryingAmount: MajikMoney;
  readonly terminationConsideration: MajikMoney;
  readonly accounts: {
    readonly leaseLiability: AccountingIdentifier<"account">;
    readonly rightOfUseAssetOrAllowance: AccountingIdentifier<"account">;
    readonly cash: AccountingIdentifier<"account">;
    readonly gainAccount: AccountingIdentifier<"account">;
    readonly lossAccount: AccountingIdentifier<"account">;
  };
  readonly provenance: SubledgerProvenance;
}

/** Derecognition and termination result with exact net gain/loss calculation. */
export interface LeaseTerminationResult {
  readonly leaseId: string;
  readonly eventId: string;
  readonly leaseLiabilityDerecognized: MajikMoney;
  readonly rightOfUseAssetDerecognized: MajikMoney;
  readonly terminationConsideration: MajikMoney;
  readonly outcome: "gain" | "loss" | "no-difference";
  readonly gainOrLoss: MajikMoney;
  readonly journalProposal: LeaseJournalProposal;
  readonly provenance: SubledgerProvenance;
}

/** Maturity bucket supplied by the disclosure/reporting owner. */
export interface LeaseMaturityBucketInput {
  readonly id: string;
  readonly label: string;
  readonly fromDateInclusive: AccountingDate;
  readonly toDateExclusive?: AccountingDate;
}

/** Caller-maintained disclosure coverage and review decision. */
export interface LeaseDisclosureAssessment {
  readonly status: "not-assessed" | "partial" | "complete";
  readonly requirementSetReference: string;
  readonly requirementSetVersion: string;
  readonly assessedBy: string;
  readonly assessedAt: string;
  readonly exceptions: readonly string[];
  readonly provenance: SubledgerProvenance;
}

/** One undiscounted contractual cash flow maturity bucket. */
export interface LeaseMaturityBucket {
  readonly id: string;
  readonly label: string;
  readonly undiscountedPayments: MajikMoney;
  readonly paymentIds: readonly string[];
}

/** Source-backed lease disclosure data, not a generated statutory note. */
export interface LeaseDisclosureSnapshot {
  readonly leaseId: string;
  readonly asOfDate: AccountingDate;
  readonly leaseLiabilityCarryingAmount: MajikMoney;
  readonly rightOfUseCarryingAmount: MajikMoney;
  readonly undiscountedFuturePayments: MajikMoney;
  readonly maturityBuckets: readonly LeaseMaturityBucket[];
  readonly discountRateEvidence: LeaseDiscountRateEvidence;
  readonly policyReferenceId: string;
  readonly policyReferenceVersion: number;
  readonly sourceRecordVersion: number;
  readonly assessment: LeaseDisclosureAssessment;
  readonly provenance: SubledgerProvenance;
}

/** Clone exact monetary value into an immutable MajikMoney instance. */
function cloneMoney(amount: MajikMoney): MajikMoney {
  const value = MajikMoney.fromMinor(amount.toMinorString(), amount.currency.code);
  Object.freeze(value);
  return value;
}

/** Divide an integer ratio with a caller-selected rounding mode. */
function divideRounded(numerator: bigint, denominator: bigint, mode: "half-up" | "down" | "up"): bigint {
  if (denominator <= 0n) throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "denominator", message: "A positive denominator is required." }]);
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const quotient = magnitude / denominator;
  const remainder = magnitude % denominator;
  const increment = mode === "up" ? remainder > 0n : mode === "half-up" ? remainder * 2n >= denominator : false;
  const result = increment ? quotient + 1n : quotient;
  return negative ? -result : result;
}

/** Create a same-currency, exactly balanced journal proposal. */
function createJournalProposal(input: Omit<LeaseJournalProposal, "debitTotalMinorUnits" | "creditTotalMinorUnits">): LeaseJournalProposal {
  if (input.effects.length < 2 || input.effects.length > 10_000) {
    throw new LeaseAccountingValidationError([{ code: "resource-limit", path: "effects", message: "A lease journal proposal requires 2 to 10,000 effects." }]);
  }
  let debits = 0n;
  let credits = 0n;
  for (const [index, effect] of input.effects.entries()) {
    if (!effect.accountId || !(effect.amount instanceof MajikMoney) || effect.amount.toMinorBigInt() <= 0n ||
        effect.amount.currency.code !== input.currencyCode) {
      throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "effects[" + index + "]", message: "Every effect requires a selected account and positive same-currency MajikMoney amount." }]);
    }
    if (effect.side === "debit") debits += effect.amount.toMinorBigInt();
    else credits += effect.amount.toMinorBigInt();
  }
  if (debits !== credits) {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "effects", message: "Lease journal proposal is not balanced in exact minor units." }]);
  }
  return cloneAndFreezeWithMoney({
    ...input,
    effects: input.effects.map((effect) => ({ ...effect, amount: cloneMoney(effect.amount) })),
    debitTotalMinorUnits: debits.toString(),
    creditTotalMinorUnits: credits.toString(),
  });
}

function proposalContext(
  lease: LeaseAccountingRecord,
  id: string,
  date: AccountingDate,
  provenance: SubledgerProvenance,
  effects: readonly LeaseJournalEffect[],
): LeaseJournalProposal {
  try {
    resolveAccountingPolicyReference([lease.policy], {
      entityId: lease.entityId,
      bookId: lease.bookId,
      accountingBasisId: lease.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: date,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "lease.policy", message: "The approved lease measurement policy must be effective on each journal proposal date." }]);
  }
  return createJournalProposal({
    id,
    entityId: lease.entityId,
    bookId: lease.bookId,
    accountingBasisId: lease.accountingBasisId,
    accountingDate: date,
    policy: lease.policy,
    currencyCode: lease.functionalCurrencyCode,
    provenance,
    effects,
  });
}

/** Build the commencement recognition entry from the supplied measured ROU/liability inputs. */
export function createLeaseInitialRecognitionProposal(input: {
  readonly lease: LeaseAccountingRecord;
  readonly accounts: LeaseInitialRecognitionAccounts;
  readonly cashIncentiveAccount: AccountingIdentifier<"account">;
}): LeaseJournalProposal {
  const lease = input.lease;
  const currency = lease.functionalCurrencyCode;
  const adjustments = lease.adjustments;
  const effects: LeaseJournalEffect[] = [
    { accountId: input.accounts.rightOfUseAsset, side: "debit", amount: lease.initialMeasurement.rightOfUseAssetInitialAmount, role: "right-of-use-asset" },
    { accountId: input.accounts.leaseLiability, side: "credit", amount: lease.initialMeasurement.leaseLiabilityInitialAmount, role: "lease-liability" },
  ];
  const prepaid = adjustments.prepaidLeasePayments.toMinorBigInt();
  const directCosts = adjustments.initialDirectCosts.toMinorBigInt();
  const restoration = adjustments.restorationCostPresentValue.toMinorBigInt();
  const incentives = adjustments.leaseIncentivesReceived.toMinorBigInt();
  if (prepaid + directCosts > 0n) {
    effects.push({ accountId: input.accounts.cash, side: "credit", amount: MajikMoney.fromMinor((prepaid + directCosts).toString(), currency), role: "cash" });
  }
  if (restoration > 0n) {
    effects.push({ accountId: input.accounts.restorationProvision, side: "credit", amount: MajikMoney.fromMinor(restoration.toString(), currency), role: "restoration-provision" });
  }
  if (incentives > 0n) {
    effects.push({ accountId: input.cashIncentiveAccount, side: "debit", amount: MajikMoney.fromMinor(incentives.toString(), currency), role: "cash" });
  }
  return proposalContext(lease, lease.id + ":initial-recognition", lease.commencementDate, lease.provenance, effects);
}

/** Generate an exact effective-interest schedule from caller-selected per-period rates. */
export function generateLeaseEffectiveInterestSchedule(input: {
  readonly lease: LeaseAccountingRecord;
  readonly asOfDate: AccountingDate;
  /** Latest liability carrying amount at the schedule start, defaulting to commencement measurement. */
  readonly openingLiability?: MajikMoney;
  readonly periods: readonly LeaseEffectiveInterestPeriodInput[];
  readonly accounts: LeaseInterestAccounts;
}): LeaseEffectiveInterestSchedule {
  const { lease } = input;
  if (!isValidAccountingDate(input.asOfDate) || input.asOfDate < lease.commencementDate || input.asOfDate >= lease.terminationDateExclusive) {
    throw new LeaseAccountingValidationError([{ code: "invalid-format", path: "asOfDate", message: "Schedule as-of date must be valid and not precede commencement." }]);
  }
  if (!Array.isArray(input.periods) || input.periods.length === 0 || input.periods.length > 1_200) {
    throw new LeaseAccountingValidationError([{ code: "resource-limit", path: "periods", message: "A schedule requires between 1 and 1,200 periods." }]);
  }
  const openingAmount = input.openingLiability ?? lease.initialMeasurement.leaseLiabilityInitialAmount;
  if (!(openingAmount instanceof MajikMoney) || openingAmount.currency.code !== lease.functionalCurrencyCode || openingAmount.toMinorBigInt() < 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "openingLiability", message: "Opening liability must be non-negative MajikMoney in the lease functional currency." }]);
  }
  let opening = openingAmount.toMinorBigInt();
  const currency = lease.functionalCurrencyCode;
  const seenIds = new Set<string>();
  const seenPayments = new Set<string>();
  let previousDate = lease.commencementDate;
  const periods = input.periods.map((period, index) => {
    if (!period.id || seenIds.has(period.id) || !isValidAccountingDate(period.accountingDate) ||
        period.accountingDate <= previousDate || period.accountingDate > input.asOfDate) {
      throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "periods[" + index + "]", message: "Period IDs must be unique and dates strictly increasing after commencement and no later than the as-of date." }]);
    }
    seenIds.add(period.id);
    previousDate = period.accountingDate;
    if (!/^(0|[1-9]\d*)$/.test(period.effectiveRateNumerator) ||
        !/^[1-9]\d*$/.test(period.effectiveRateDenominator) ||
        period.effectiveRateNumerator.length > 80 || period.effectiveRateDenominator.length > 80) {
      throw new LeaseAccountingValidationError([{ code: "invalid-format", path: "periods[" + index + "].effectiveRate", message: "Effective-rate numerator and denominator must be bounded non-negative/positive integers." }]);
    }
    if (!(period.cashPayment instanceof MajikMoney) || period.cashPayment.toMinorBigInt() < 0n ||
        period.cashPayment.currency.code !== currency) {
      throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "periods[" + index + "].cashPayment", message: "Cash payment must be a non-negative amount in the lease functional currency." }]);
    }
    if (!Array.isArray(period.paymentIds) || period.paymentIds.some((id: string) => !lease.payments.some((payment) => payment.id === id))) {
      throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "periods[" + index + "].paymentIds", message: "Payment references must point to selected lease payments." }]);
    }
    let selectedCash = 0n;
    for (const paymentId of period.paymentIds) {
      if (seenPayments.has(paymentId)) throw new LeaseAccountingValidationError([{ code: "duplicate", path: "periods[" + index + "].paymentIds", message: "A selected lease payment may be allocated only once." }]);
      seenPayments.add(paymentId);
      const payment = lease.payments.find((candidate) => candidate.id === paymentId);
      if (payment === undefined || payment.paymentDate !== period.accountingDate) {
        throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "periods[" + index + "].paymentIds", message: "A scheduled cash flow must be allocated on its source payment date." }]);
      }
      selectedCash += payment.amount.toMinorBigInt();
    }
    if (selectedCash !== period.cashPayment.toMinorBigInt()) {
      throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "periods[" + index + "].cashPayment", message: "Period cash payment must equal the exact total of its selected source payments." }]);
    }
    const interestMinor = divideRounded(
      opening * BigInt(period.effectiveRateNumerator),
      BigInt(period.effectiveRateDenominator),
      period.roundingMode,
    );
    const closingBeforeCash = opening + interestMinor;
    const cashMinor = period.cashPayment.toMinorBigInt();
    if (cashMinor > closingBeforeCash) {
      throw new LeaseAccountingValidationError([{ code: "out-of-range", path: "periods[" + index + "].cashPayment", message: "Cash payment cannot exceed the liability after effective-interest accretion." }]);
    }
    const principalMinor = cashMinor - interestMinor;
    const closing = closingBeforeCash - cashMinor;
    const openingMoney = MajikMoney.fromMinor(opening.toString(), currency);
    const interestMoney = MajikMoney.fromMinor(interestMinor.toString(), currency);
    const principalMoney = MajikMoney.fromMinor(principalMinor.toString(), currency);
    const closingMoney = MajikMoney.fromMinor(closing.toString(), currency);
    const effects: LeaseJournalEffect[] = [];
    if (interestMinor > 0n) {
      effects.push({ accountId: input.accounts.interestExpense, side: "debit", amount: interestMoney, role: "interest-expense" });
      effects.push({ accountId: input.accounts.leaseLiability, side: "credit", amount: interestMoney, role: "lease-liability" });
    } else if (interestMinor < 0n) {
      effects.push({ accountId: input.accounts.leaseLiability, side: "debit", amount: MajikMoney.fromMinor((-interestMinor).toString(), currency), role: "lease-liability" });
      effects.push({ accountId: input.accounts.interestExpense, side: "credit", amount: MajikMoney.fromMinor((-interestMinor).toString(), currency), role: "interest-expense" });
    }
    if (cashMinor > 0n) {
      effects.push({ accountId: input.accounts.leaseLiability, side: "debit", amount: period.cashPayment, role: "lease-liability" });
      effects.push({ accountId: input.accounts.cash, side: "credit", amount: period.cashPayment, role: "cash" });
    }
    const journalProposal = effects.length === 0
      ? undefined
      : proposalContext(lease, lease.id + ":effective-interest:" + period.id, period.accountingDate, period.provenance, effects);
    const result = cloneAndFreezeWithMoney({
      id: period.id,
      accountingDate: period.accountingDate,
      openingLiability: openingMoney,
      interestAccretion: interestMoney,
      cashPayment: cloneMoney(period.cashPayment),
      principalReduction: principalMoney,
      closingLiability: closingMoney,
      effectiveRateNumerator: period.effectiveRateNumerator,
      effectiveRateDenominator: period.effectiveRateDenominator,
      roundingMode: period.roundingMode,
      paymentIds: period.paymentIds,
      provenance: period.provenance,
      ...(journalProposal === undefined ? {} : { journalProposal }),
    });
    opening = closing;
    return result;
  });
  return cloneAndFreezeWithMoney({
    leaseId: lease.id,
    asOfDate: input.asOfDate,
    periods,
    closingLiability: MajikMoney.fromMinor(opening.toString(), currency),
    sourceRecordVersion: lease.version,
  });
}

/** Generate straight-line or units-of-production ROU depreciation with exact final-period remainder. */
export function generateLeaseDepreciationSchedule(input: LeaseDepreciationScheduleInput): LeaseDepreciationSchedule {
  const lease = input.lease;
  const currency = lease.functionalCurrencyCode;
  if (!isValidAccountingDate(input.asOfDate) || input.asOfDate < lease.commencementDate || input.asOfDate >= lease.terminationDateExclusive ||
      !(input.residualAmount instanceof MajikMoney) || input.residualAmount.currency.code !== currency ||
      input.residualAmount.toMinorBigInt() < 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "residualAmount", message: "As-of date and residual amount must be valid and in the lease functional currency." }]);
  }
  if (!Array.isArray(input.periods) || input.periods.length === 0 || input.periods.length > 1_200) {
    throw new LeaseAccountingValidationError([{ code: "resource-limit", path: "periods", message: "Depreciation schedule requires between 1 and 1,200 periods." }]);
  }
  const depreciable = lease.initialMeasurement.rightOfUseAssetInitialAmount.toMinorBigInt() - input.residualAmount.toMinorBigInt();
  if (depreciable < 0n) throw new LeaseAccountingValidationError([{ code: "out-of-range", path: "residualAmount", message: "Residual amount cannot exceed initial right-of-use asset cost." }]);
  if (input.method !== "straight-line" && input.method !== "units-of-production") {
    throw new LeaseAccountingValidationError([{ code: "unsupported-value", path: "method", message: "Depreciation method must be straight-line or units-of-production." }]);
  }
  if (input.method === "straight-line" && (!Number.isSafeInteger(input.usefulLifePeriods) || (input.usefulLifePeriods ?? 0) < input.periods.length)) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "usefulLifePeriods", message: "Straight-line depreciation requires a useful life at least as long as the requested period count." }]);
  }
  if (input.periods.some((period) => !period.provenance || !period.id || period.id.length > 256)) {
    throw new LeaseAccountingValidationError([{ code: "required", path: "periods", message: "Every depreciation period requires a bounded ID and source provenance." }]);
  }
  if (input.method === "units-of-production" && input.periods.some((period) =>
    !/^[1-9]\d*$/.test(period.unitsOfUse ?? "") || (period.unitsOfUse ?? "").length > 80)) {
    throw new LeaseAccountingValidationError([{ code: "invalid-format", path: "periods.unitsOfUse", message: "Every units-of-production period requires positive integer units of use." }]);
  }
  const units = input.method === "units-of-production"
    ? input.periods.reduce((total, period) => total + BigInt(period.unitsOfUse ?? "0"), 0n)
    : 0n;
  if (input.method === "units-of-production" && (!/^[1-9]\d*$/.test(input.totalExpectedUnits ?? "") || (input.totalExpectedUnits ?? "").length > 80)) {
    throw new LeaseAccountingValidationError([{ code: "invalid-format", path: "totalExpectedUnits", message: "Expected total units must be a positive integer string." }]);
  }
  const totalExpected = input.method === "units-of-production" ? BigInt(input.totalExpectedUnits ?? "0") : 0n;
  if (input.method === "units-of-production" && (totalExpected <= 0n || units > totalExpected ||
      input.periods.some((period) => !/^[1-9]\d*$/.test(period.unitsOfUse ?? "")))) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "totalExpectedUnits", message: "Units-of-production requires positive period units not exceeding positive expected total units." }]);
  }
  let allocated = 0n;
  let cumulative = 0n;
  let previousDate = lease.commencementDate;
  const ids = new Set<string>();
  const periods = input.periods.map((period, index) => {
    if (!period.id || ids.has(period.id) || !isValidAccountingDate(period.accountingDate) ||
        period.accountingDate <= previousDate || period.accountingDate > input.asOfDate) {
      throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "periods[" + index + "]", message: "Depreciation period IDs must be unique and dates increasing within the requested as-of date." }]);
    }
    ids.add(period.id);
    previousDate = period.accountingDate;
    const finalPeriod = index === input.periods.length - 1;
    const amount = input.method === "straight-line"
      ? finalPeriod && input.periods.length === input.usefulLifePeriods
        ? depreciable - allocated
        : divideRounded(depreciable, BigInt(input.usefulLifePeriods ?? input.periods.length), "down")
      : finalPeriod && units === totalExpected
        ? depreciable - allocated
        : divideRounded(depreciable * BigInt(period.unitsOfUse ?? "0"), totalExpected, "down");
    allocated += amount;
    cumulative += amount;
    const depreciation = MajikMoney.fromMinor(amount.toString(), currency);
    const accumulated = MajikMoney.fromMinor(cumulative.toString(), currency);
    const carrying = MajikMoney.fromMinor((lease.initialMeasurement.rightOfUseAssetInitialAmount.toMinorBigInt() - cumulative).toString(), currency);
    const journalProposal = amount === 0n ? undefined : proposalContext(lease, lease.id + ":depreciation:" + period.id, period.accountingDate, period.provenance, [
      { accountId: input.accounts.depreciationExpense, side: "debit", amount: depreciation, role: "depreciation-expense" },
      { accountId: input.accounts.accumulatedDepreciation, side: "credit", amount: depreciation, role: "accumulated-depreciation" },
    ]);
    return cloneAndFreezeWithMoney({
      id: period.id,
      accountingDate: period.accountingDate,
      depreciationAmount: depreciation,
      accumulatedDepreciation: accumulated,
      carryingAmount: carrying,
      provenance: period.provenance,
      ...(journalProposal === undefined ? {} : { journalProposal }),
    });
  });
  return cloneAndFreezeWithMoney({
    leaseId: lease.id,
    method: input.method,
    depreciableAmount: MajikMoney.fromMinor(depreciable.toString(), currency),
    ...(input.method === "units-of-production" ? { totalExpectedUnits: input.totalExpectedUnits } : {}),
    periods,
    sourceRecordVersion: lease.version,
  });
}

/** Remeasure future selected payments and preserve the caller's modification decision. */
export function remeasureLeaseLiability(input: LeaseRemeasurementInput): LeaseRemeasurementResult {
  const lease = input.lease;
  if (!isValidAccountingDate(input.eventDate) || input.eventDate < lease.commencementDate || input.eventDate >= lease.terminationDateExclusive ||
      !input.eventId || input.eventId.length > 256 || !Array.isArray(input.futurePayments) ||
      (input.decision !== "no-remeasurement" && input.futurePayments.length === 0) ||
      input.futurePayments.length > 1_200) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "eventDate", message: "A bounded event ID, valid event date and non-empty future payment set are required." }]);
  }
  if (input.decision !== "remeasure-existing-lease" && input.decision !== "separate-lease" && input.decision !== "no-remeasurement") {
    throw new LeaseAccountingValidationError([{ code: "unsupported-value", path: "decision", message: "A caller-selected lease remeasurement decision is required." }]);
  }
  if (!(input.currentLiabilityCarryingAmount instanceof MajikMoney) ||
      input.currentLiabilityCarryingAmount.currency.code !== lease.functionalCurrencyCode ||
      input.currentLiabilityCarryingAmount.toMinorBigInt() < 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "currentLiabilityCarryingAmount", message: "Latest carrying liability must be non-negative and in the lease functional currency." }]);
  }
  if (input.decision === "no-remeasurement") {
    const current = cloneMoney(input.currentLiabilityCarryingAmount);
    return cloneAndFreezeWithMoney({
      leaseId: lease.id, eventId: input.eventId, eventType: input.eventType, decision: input.decision,
      previousLiability: current, remeasuredLiability: current, liabilityChange: MajikMoney.fromMinor("0", lease.functionalCurrencyCode),
      liabilityChangeMinorUnits: "0",
      rightOfUseAssetAdjustment: MajikMoney.fromMinor("0", lease.functionalCurrencyCode),
      rightOfUseAssetAdjustmentMinorUnits: "0",
      effectiveDiscountRate: input.discountRate, provenance: input.provenance,
    });
  }
  if (input.discountRate.method !== "implicit-rate" && input.discountRate.method !== "incremental-borrowing-rate") {
    throw new LeaseAccountingValidationError([{ code: "unsupported-value", path: "discountRate.method", message: "A supported caller-selected discount-rate method is required." }]);
  }
  try {
    const rate = new QuantiFiDecimal(input.discountRate.annualEffectiveRate);
    if (!rate.isFinite() || !rate.gt(-1)) throw new Error("invalid rate");
  } catch {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "discountRate.annualEffectiveRate", message: "Discount rate must be a finite decimal greater than -1." }]);
  }
  if (input.discountRate.effectiveFrom > input.eventDate ||
      (input.discountRate.effectiveToExclusive !== undefined && input.eventDate >= input.discountRate.effectiveToExclusive)) {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "discountRate", message: "Discount-rate evidence must be effective on the modification or reassessment date." }]);
  }
  try {
    resolveAccountingPolicyReference([lease.policy], {
      entityId: lease.entityId,
      bookId: lease.bookId,
      accountingBasisId: lease.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: input.eventDate,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "lease.policy", message: "The approved lease measurement policy must remain effective at the event date." }]);
  }
  const paymentIds = new Set<string>();
  let previousPaymentDate = input.eventDate;
  for (const [index, payment] of input.futurePayments.entries()) {
    if (!payment.id || paymentIds.has(payment.id) ||
        payment.paymentDate <= previousPaymentDate || payment.paymentDate >= lease.terminationDateExclusive ||
        !(payment.amount instanceof MajikMoney) || payment.amount.toMinorBigInt() <= 0n ||
        payment.amount.currency.code !== lease.functionalCurrencyCode || !payment.provenance) {
      throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "futurePayments[" + index + "]", message: "Remeasurement payments must be unique, increasing, source-backed, future-dated before lease expiry and in the functional currency." }]);
    }
    paymentIds.add(payment.id);
    previousPaymentDate = payment.paymentDate;
  }
  const cashFlows = CashFlowSeries.create(input.futurePayments.map((payment) => ({
    amount: payment.amount,
    timing: { type: "date" as const, date: payment.paymentDate },
    label: payment.category,
  })));
  const measured = TimeValueOfMoney.xnpv(
    cashFlows,
    input.discountRate.annualEffectiveRate,
    input.eventDate,
    input.discountRate.dayCountConvention,
  );
  const next = measured.toMinorBigInt();
  const previous = input.currentLiabilityCarryingAmount.toMinorBigInt();
  const delta = next - previous;
  if (!/^-?(0|[1-9]\d*)$/.test(input.rightOfUseAssetAdjustmentMinorUnits) ||
      input.rightOfUseAssetAdjustmentMinorUnits.length > 80) {
    throw new LeaseAccountingValidationError([{ code: "invalid-format", path: "rightOfUseAssetAdjustmentMinorUnits", message: "ROU adjustment must be a bounded signed integer minor-unit string." }]);
  }
  const adjustment = BigInt(input.rightOfUseAssetAdjustmentMinorUnits);
  let journalProposal: LeaseJournalProposal | undefined;
  if (input.decision === "remeasure-existing-lease" && (delta !== 0n || adjustment !== 0n)) {
      const rouMinor = adjustment;
    const difference = rouMinor - delta;
    const effects: LeaseJournalEffect[] = [];
    if (delta > 0n) effects.push({ accountId: input.accounts.leaseLiability, side: "credit", amount: MajikMoney.fromMinor(delta.toString(), lease.functionalCurrencyCode), role: "lease-liability" });
    else if (delta < 0n) effects.push({ accountId: input.accounts.leaseLiability, side: "debit", amount: MajikMoney.fromMinor((-delta).toString(), lease.functionalCurrencyCode), role: "lease-liability" });
    if (rouMinor > 0n) effects.push({ accountId: input.accounts.rightOfUseAsset, side: "debit", amount: MajikMoney.fromMinor(rouMinor.toString(), lease.functionalCurrencyCode), role: "right-of-use-asset" });
    else if (rouMinor < 0n) effects.push({ accountId: input.accounts.rightOfUseAsset, side: "credit", amount: MajikMoney.fromMinor((-rouMinor).toString(), lease.functionalCurrencyCode), role: "right-of-use-asset" });
    if (difference > 0n) effects.push({ accountId: input.accounts.gainAccount, side: "credit", amount: MajikMoney.fromMinor(difference.toString(), lease.functionalCurrencyCode), role: "modification-gain" });
    else if (difference < 0n) effects.push({ accountId: input.accounts.lossAccount, side: "debit", amount: MajikMoney.fromMinor((-difference).toString(), lease.functionalCurrencyCode), role: "modification-loss" });
    journalProposal = proposalContext(lease, lease.id + ":" + input.eventType + ":" + input.eventId, input.eventDate, input.provenance, effects);
  }
  return cloneAndFreezeWithMoney({
    leaseId: lease.id, eventId: input.eventId, eventType: input.eventType, decision: input.decision,
    previousLiability: cloneMoney(input.currentLiabilityCarryingAmount),
    remeasuredLiability: cloneMoney(measured),
    liabilityChange: MajikMoney.fromMinor((delta < 0n ? -delta : delta).toString(), lease.functionalCurrencyCode),
    liabilityChangeMinorUnits: delta.toString(),
    rightOfUseAssetAdjustment: MajikMoney.fromMinor((adjustment < 0n ? -adjustment : adjustment).toString(), lease.functionalCurrencyCode),
    rightOfUseAssetAdjustmentMinorUnits: adjustment.toString(),
    ...(journalProposal === undefined ? {} : { journalProposal }),
    effectiveDiscountRate: input.discountRate,
    provenance: input.provenance,
  });
}

/** Calculate an impairment loss from caller-provided recoverable amount; no valuation is inferred. */
export function recordLeaseImpairment(input: LeaseImpairmentInput): LeaseImpairmentResult {
  const currency = input.lease.functionalCurrencyCode;
  if (!input.eventId || input.eventId.length > 256 || !isValidAccountingDate(input.accountingDate) ||
      !(input.rightOfUseCarryingAmount instanceof MajikMoney) ||
      !(input.recoverableAmount instanceof MajikMoney) ||
      input.rightOfUseCarryingAmount.currency.code !== currency ||
      input.recoverableAmount.currency.code !== currency ||
      input.rightOfUseCarryingAmount.toMinorBigInt() < 0n ||
      input.recoverableAmount.toMinorBigInt() < 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "recoverableAmount", message: "Carrying and caller-supplied recoverable amounts must be non-negative and in the functional currency." }]);
  }
  if (input.accountingDate < input.lease.commencementDate || input.accountingDate >= input.lease.terminationDateExclusive) {
    throw new LeaseAccountingValidationError([{ code: "out-of-range", path: "accountingDate", message: "Impairment date must fall within the lease term." }]);
  }
  try {
    resolveAccountingPolicyReference([input.lease.policy], {
      entityId: input.lease.entityId,
      bookId: input.lease.bookId,
      accountingBasisId: input.lease.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: input.accountingDate,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "lease.policy", message: "The approved lease measurement policy must be effective on the impairment date." }]);
  }
  const loss = input.rightOfUseCarryingAmount.toMinorBigInt() > input.recoverableAmount.toMinorBigInt()
    ? input.rightOfUseCarryingAmount.toMinorBigInt() - input.recoverableAmount.toMinorBigInt()
    : 0n;
  const lossMoney = MajikMoney.fromMinor(loss.toString(), currency);
  const journalProposal = loss === 0n ? undefined : proposalContext(input.lease, input.lease.id + ":impairment:" + input.eventId, input.accountingDate, input.provenance, [
    { accountId: input.impairmentLossAccount, side: "debit", amount: lossMoney, role: "impairment-loss" },
    { accountId: input.rightOfUseAssetOrAllowanceAccount, side: "credit", amount: lossMoney, role: "right-of-use-asset" },
  ]);
  return cloneAndFreezeWithMoney({
    leaseId: input.lease.id, eventId: input.eventId,
    preImpairmentCarryingAmount: cloneMoney(input.rightOfUseCarryingAmount),
    callerSuppliedRecoverableAmount: cloneMoney(input.recoverableAmount),
    impairmentLoss: lossMoney,
    postImpairmentCarryingAmount: MajikMoney.fromMinor((input.rightOfUseCarryingAmount.toMinorBigInt() - loss).toString(), currency),
    ...(journalProposal === undefined ? {} : { journalProposal }),
    provenance: input.provenance,
  });
}

/** Derecognize lease liability and ROU carrying amount using caller-supplied termination consideration. */
export function terminateLease(input: LeaseTerminationInput): LeaseTerminationResult {
  const currency = input.lease.functionalCurrencyCode;
  const amounts = [input.leaseLiabilityCarryingAmount, input.rightOfUseCarryingAmount, input.terminationConsideration];
  if (!input.eventId || input.eventId.length > 256 || !isValidAccountingDate(input.terminationDate) ||
      amounts.some((amount) => !(amount instanceof MajikMoney) || amount.currency.code !== currency || amount.toMinorBigInt() < 0n)) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "terminationDate", message: "Termination date and non-negative monetary values must be valid and in the functional currency." }]);
  }
  if (input.terminationDate < input.lease.commencementDate || input.terminationDate >= input.lease.terminationDateExclusive) {
    throw new LeaseAccountingValidationError([{ code: "out-of-range", path: "terminationDate", message: "Termination date must fall within the contractual lease term." }]);
  }
  try {
    resolveAccountingPolicyReference([input.lease.policy], {
      entityId: input.lease.entityId,
      bookId: input.lease.bookId,
      accountingBasisId: input.lease.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: input.terminationDate,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "lease.policy", message: "The approved lease measurement policy must be effective on the termination date." }]);
  }
  const liability = input.leaseLiabilityCarryingAmount.toMinorBigInt();
  const rou = input.rightOfUseCarryingAmount.toMinorBigInt();
  const cash = input.terminationConsideration.toMinorBigInt();
  const signedGain = liability - rou - cash;
  const absolute = signedGain < 0n ? -signedGain : signedGain;
  const outcome = signedGain > 0n ? "gain" : signedGain < 0n ? "loss" : "no-difference";
  const effects: LeaseJournalEffect[] = [];
  if (liability === 0n && rou === 0n && cash === 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "terminationConsideration", message: "A no-value termination does not require a journal proposal." }]);
  }
  if (liability > 0n) effects.push({ accountId: input.accounts.leaseLiability, side: "debit", amount: cloneMoney(input.leaseLiabilityCarryingAmount), role: "lease-liability" });
  if (rou > 0n) effects.push({ accountId: input.accounts.rightOfUseAssetOrAllowance, side: "credit", amount: cloneMoney(input.rightOfUseCarryingAmount), role: "right-of-use-asset" });
  if (cash > 0n) effects.push({ accountId: input.accounts.cash, side: "credit", amount: cloneMoney(input.terminationConsideration), role: "cash" });
  if (signedGain > 0n) effects.push({ accountId: input.accounts.gainAccount, side: "credit", amount: MajikMoney.fromMinor(absolute.toString(), currency), role: "termination-gain" });
  if (signedGain < 0n) effects.push({ accountId: input.accounts.lossAccount, side: "debit", amount: MajikMoney.fromMinor(absolute.toString(), currency), role: "termination-loss" });
  const journalProposal = proposalContext(input.lease, input.lease.id + ":termination:" + input.eventId, input.terminationDate, input.provenance, effects);
  return cloneAndFreezeWithMoney({
    leaseId: input.lease.id, eventId: input.eventId,
    leaseLiabilityDerecognized: cloneMoney(input.leaseLiabilityCarryingAmount),
    rightOfUseAssetDerecognized: cloneMoney(input.rightOfUseCarryingAmount),
    terminationConsideration: cloneMoney(input.terminationConsideration),
    outcome, gainOrLoss: MajikMoney.fromMinor(absolute.toString(), currency),
    journalProposal, provenance: input.provenance,
  });
}

/** Build undiscounted maturity buckets from the selected contract payment set. */
export function createLeaseDisclosureSnapshot(input: {
  readonly lease: LeaseAccountingRecord;
  readonly asOfDate: AccountingDate;
  readonly leaseLiabilityCarryingAmount: MajikMoney;
  readonly rightOfUseCarryingAmount: MajikMoney;
  readonly maturityBuckets: readonly LeaseMaturityBucketInput[];
  readonly assessment: LeaseDisclosureAssessment;
  readonly provenance: SubledgerProvenance;
}): LeaseDisclosureSnapshot {
  const currency = input.lease.functionalCurrencyCode;
  try {
    resolveAccountingPolicyReference([input.lease.policy], {
      entityId: input.lease.entityId,
      bookId: input.lease.bookId,
      accountingBasisId: input.lease.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: input.asOfDate,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "lease.policy", message: "The approved lease measurement policy must be effective on the disclosure cut-off date." }]);
  }
  if (!Array.isArray(input.maturityBuckets) ||
      !input.assessment.requirementSetReference || !input.assessment.requirementSetVersion || !input.assessment.assessedBy || !input.assessment.assessedAt ||
      !input.assessment.provenance || !input.provenance ||
      !isValidAccountingDate(input.asOfDate) ||
      input.asOfDate < input.lease.commencementDate || input.asOfDate >= input.lease.terminationDateExclusive ||
      input.lease.payments.some((payment) => payment.amount.currency.code !== currency) ||
      input.lease.payments.length > 1_200 ||
      input.maturityBuckets.length === 0 || input.maturityBuckets.length > 100 ||
      input.maturityBuckets.some((bucket) => !bucket.id || bucket.id.length > 256 || !bucket.label || bucket.label.length > 256 || !isValidAccountingDate(bucket.fromDateInclusive) ||
        (bucket.toDateExclusive !== undefined && (!isValidAccountingDate(bucket.toDateExclusive) || bucket.toDateExclusive <= bucket.fromDateInclusive)))) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "maturityBuckets", message: "Disclosure cut-off, selected payments and maturity bucket ranges must be valid and bounded." }]);
  }
  const future = input.lease.payments.filter((payment) => payment.paymentDate > input.asOfDate);
  const assigned = new Set<string>();
  const bucketIds = new Set<string>();
  const buckets = input.maturityBuckets.map((bucket) => {
    if (bucketIds.has(bucket.id)) throw new LeaseAccountingValidationError([{ code: "duplicate", path: "maturityBuckets", message: "Maturity bucket IDs must be unique." }]);
    bucketIds.add(bucket.id);
    const selected = future.filter((payment) => payment.paymentDate >= bucket.fromDateInclusive &&
      (bucket.toDateExclusive === undefined || payment.paymentDate < bucket.toDateExclusive));
    for (const payment of selected) {
      if (assigned.has(payment.id)) throw new LeaseAccountingValidationError([{ code: "duplicate", path: "maturityBuckets", message: "A selected payment may appear in only one maturity bucket." }]);
      assigned.add(payment.id);
    }
    const total = selected.reduce((sum, payment) => sum + payment.amount.toMinorBigInt(), 0n);
    return cloneAndFreezeWithMoney({
      id: bucket.id, label: bucket.label,
      undiscountedPayments: MajikMoney.fromMinor(total.toString(), currency),
      paymentIds: selected.map((payment) => payment.id),
    });
  });
  const total = buckets.reduce((sum, bucket) => sum + bucket.undiscountedPayments.toMinorBigInt(), 0n);
  if (assigned.size !== future.length) {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "maturityBuckets", message: "Every future selected payment must be assigned to exactly one maturity bucket." }]);
  }
  if (input.leaseLiabilityCarryingAmount.currency.code !== currency ||
      input.rightOfUseCarryingAmount.currency.code !== currency ||
      input.leaseLiabilityCarryingAmount.toMinorBigInt() < 0n ||
      input.rightOfUseCarryingAmount.toMinorBigInt() < 0n) {
    throw new LeaseAccountingValidationError([{ code: "invalid-value", path: "leaseLiabilityCarryingAmount", message: "Disclosure carrying amounts must be non-negative and use the lease functional currency." }]);
  }
  return cloneAndFreezeWithMoney({
    leaseId: input.lease.id,
    asOfDate: input.asOfDate,
    leaseLiabilityCarryingAmount: cloneMoney(input.leaseLiabilityCarryingAmount),
    rightOfUseCarryingAmount: cloneMoney(input.rightOfUseCarryingAmount),
    undiscountedFuturePayments: MajikMoney.fromMinor(total.toString(), currency),
    maturityBuckets: buckets,
    discountRateEvidence: input.lease.discountRate,
    policyReferenceId: input.lease.policy.id,
    policyReferenceVersion: input.lease.policy.version,
    sourceRecordVersion: input.lease.version,
    assessment: input.assessment,
    provenance: input.provenance,
  });
}

/** Validate immutable posted links against each proposed lease effect. */
export function recordLeaseJournalLineage(
  proposal: LeaseJournalProposal,
  journalLinks: readonly SubledgerJournalLink[],
): LeasePostedJournalLineage {
  if (!proposal || !Array.isArray(journalLinks) || journalLinks.length !== proposal.effects.length) {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "One exact posted journal link is required per lease journal effect." }]);
  }
  const firstLink = journalLinks[0];
  if (firstLink === undefined || journalLinks.some((link) =>
    link.journal.journalId !== firstLink.journal.journalId ||
    link.journal.postingBatchId !== firstLink.journal.postingBatchId
  )) {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "journalLinks", message: "Every lease proposal effect must belong to one posted journal and posting batch." }]);
  }
  try {
    resolveAccountingPolicyReference([proposal.policy], {
      entityId: proposal.entityId,
      bookId: proposal.bookId,
      accountingBasisId: proposal.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: proposal.accountingDate,
    });
  } catch {
    throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "proposal.policy", message: "The posted lease proposal must retain the effective approved lease measurement policy." }]);
  }
  const unmatched = [...journalLinks];
  for (const [index, effect] of proposal.effects.entries()) {
    const match = unmatched.findIndex((link) =>
      link.domain === "lease-accounting" &&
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
    if (match < 0) throw new LeaseAccountingValidationError([{ code: "inconsistent", path: "journalLinks[" + index + "]", message: "Posted lease journal line does not match the exact proposed account, side, amount, date, scope or source event." }]);
    unmatched.splice(match, 1);
  }
  const lineIds = new Set(journalLinks.map((link) => link.journal.journalLineId));
  if (lineIds.size !== journalLinks.length) throw new LeaseAccountingValidationError([{ code: "duplicate", path: "journalLinks", message: "Posted lease journal-line identities must be unique." }]);
  return cloneAndFreezeWithMoney({ proposal, journalLinks });
}

import { MajikMoney } from "@thezelijah/majik-money";
import {
  CashFlowSeries,
  QuantiFiDecimal,
  TimeValueOfMoney,
  type DayCountConvention,
} from "@thezelijah/quanti-fi";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
} from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import { validateProvenance, cloneSubledgerMoney } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { LeaseAccountingValidationError } from "./errors.js";
import type {
  LeaseAccountingRecord,
  LeaseAccountingRecordInput,
  LeaseAccountConfiguration,
  LeaseDiscountRateEvidence,
  LeaseInitialMeasurement,
  LeaseInitialMeasurementAdjustments,
  LeaseInitialMeasurementInput,
  LeaseLiabilityPayment,
  LeasePaymentCategory,
  LeaseScheduleLine,
  LeaseScheduleLineInput,
  LeaseScheduleRecognitionEvent,
} from "./types.js";

const MAX_LEASE_PAYMENTS = 1_200;
const SUPPORTED_DAY_COUNTS: readonly DayCountConvention[] = [
  "ACT/360",
  "ACT/365F",
  "ACT/ACT-ISDA",
  "30/360-US",
  "30E/360",
];
const PAYMENT_CATEGORIES: readonly LeasePaymentCategory[] = [
  "fixed",
  "in-substance-fixed",
  "index-or-rate-variable",
  "residual-value-guarantee",
  "purchase-option",
  "termination-penalty",
];

function issue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  return cloneSubledgerMoney(amount);
}

function isSupportedCurrencyCode(value: unknown): value is string {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) return false;
  try {
    MajikMoney.fromMinor("0", value);
    return true;
  } catch {
    return false;
  }
}

function validateProvenanceRecord(
  provenance: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (provenance === null || typeof provenance !== "object") {
    issue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(provenance, path, issues);
  } catch {
    issue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function validateMoney(
  amount: MajikMoney,
  currencyCode: string,
  path: string,
  issues: AccountingValidationIssue[],
  allowNegative = false,
): void {
  if (!(amount instanceof MajikMoney)) {
    issue(issues, "invalid-value", path, "Amount must be a MajikMoney instance.");
    return;
  }
  if (amount.currency.code !== currencyCode) {
    issue(issues, "inconsistent", path, "Amount currency must match the lease functional currency.");
  }
  if (!allowNegative && amount.toMinorBigInt() < 0n) {
    issue(issues, "out-of-range", path, "Amount must be zero or greater.");
  }
}

function validateDiscountRate(
  input: LeaseDiscountRateEvidence,
  commencementDate: AccountingDate,
  issues: AccountingValidationIssue[],
): void {
  if (input === null || typeof input !== "object") {
    issue(issues, "required", "discountRate", "Discount-rate evidence is required.");
    return;
  }
  if (input.method !== "implicit-rate" && input.method !== "incremental-borrowing-rate") {
    issue(issues, "unsupported-value", "discountRate.method", "Discount-rate method is unsupported.");
  }
  if (!isNonEmptyString(input.annualEffectiveRate, 128)) {
    issue(issues, "required", "discountRate.annualEffectiveRate", "Annual effective rate must be supplied as a bounded decimal string.");
  } else {
    try {
      const rate = new QuantiFiDecimal(input.annualEffectiveRate);
      if (!rate.isFinite() || !rate.gt(-1)) {
        issue(issues, "out-of-range", "discountRate.annualEffectiveRate", "Annual effective rate must be finite and greater than -1.");
      }
    } catch {
      issue(issues, "invalid-format", "discountRate.annualEffectiveRate", "Annual effective rate must be a valid decimal string.");
    }
  }
  if (!SUPPORTED_DAY_COUNTS.includes(input.dayCountConvention)) {
    issue(issues, "unsupported-value", "discountRate.dayCountConvention", "Day-count convention is unsupported.");
  }
  if (!isValidAccountingDate(input.effectiveFrom)) {
    issue(issues, "invalid-format", "discountRate.effectiveFrom", "Discount-rate effective-from date must be valid.");
  }
  if (
    input.effectiveToExclusive !== undefined &&
    (!isValidAccountingDate(input.effectiveToExclusive) || input.effectiveToExclusive <= input.effectiveFrom)
  ) {
    issue(issues, "inconsistent", "discountRate.effectiveToExclusive", "Exclusive discount-rate end date must follow effective-from.");
  }
  if (
    isValidAccountingDate(input.effectiveFrom) &&
    (commencementDate < input.effectiveFrom ||
      (input.effectiveToExclusive !== undefined && commencementDate >= input.effectiveToExclusive))
  ) {
    issue(issues, "inconsistent", "discountRate", "Discount-rate evidence must be effective on the lease commencement date.");
  }
  validateProvenanceRecord(input.provenance, "discountRate.provenance", issues);
}

function validatePolicy(
  policy: LeaseInitialMeasurementInput["policy"],
  input: LeaseInitialMeasurementInput,
  issues: AccountingValidationIssue[],
): void {
  if (policy === null || typeof policy !== "object") {
    issue(issues, "required", "policy", "An approved lease measurement policy is required.");
    return;
  }
  if (
    policy.kind !== "measurement" ||
    policy.subjectCode !== "lease-accounting" ||
    policy.entityId !== input.entityId ||
    policy.bookId !== input.bookId ||
    policy.accountingBasisId !== input.accountingBasisId
  ) {
    issue(issues, "inconsistent", "policy", "Lease policy must be an approved measurement policy for the exact entity, book, basis and lease-accounting subject.");
    return;
  }
  try {
    resolveAccountingPolicyReference([policy], {
      entityId: input.entityId,
      bookId: input.bookId,
      accountingBasisId: input.accountingBasisId,
      kind: "measurement",
      subjectCode: "lease-accounting",
      asOfDate: input.commencementDate,
    });
  } catch {
    issue(issues, "inconsistent", "policy", "Lease measurement policy must be approved and effective at commencement.");
  }
}

function validateAdjustments(
  adjustments: LeaseInitialMeasurementAdjustments,
  currencyCode: string,
  issues: AccountingValidationIssue[],
): void {
  if (adjustments === null || typeof adjustments !== "object") {
    issue(issues, "required", "adjustments", "Initial measurement adjustments are required.");
    return;
  }
  validateMoney(adjustments.prepaidLeasePayments, currencyCode, "adjustments.prepaidLeasePayments", issues);
  validateMoney(adjustments.leaseIncentivesReceived, currencyCode, "adjustments.leaseIncentivesReceived", issues);
  validateMoney(adjustments.initialDirectCosts, currencyCode, "adjustments.initialDirectCosts", issues);
  validateMoney(adjustments.restorationCostPresentValue, currencyCode, "adjustments.restorationCostPresentValue", issues);
}

function validatePayments(
  payments: readonly LeaseLiabilityPayment[],
  input: LeaseInitialMeasurementInput,
  issues: AccountingValidationIssue[],
): void {
  if (!Array.isArray(payments) || payments.length === 0 || payments.length > MAX_LEASE_PAYMENTS) {
    issue(issues, "resource-limit", "payments", "A lease must contain between 1 and 1,200 selected liability payments.");
    return;
  }
  const ids = new Set<string>();
  for (const [index, payment] of payments.entries()) {
    const path = "payments[" + index + "]";
    if (payment === null || typeof payment !== "object") {
      issue(issues, "invalid-value", path, "Lease payment must be an object.");
      continue;
    }
    if (!isNonEmptyString(payment.id, 256) || ids.has(payment.id)) {
      issue(issues, "invalid-value", path + ".id", "Payment identifier must be non-empty, bounded and unique.");
    } else {
      ids.add(payment.id);
    }
    if (!isValidAccountingDate(payment.paymentDate)) {
      issue(issues, "invalid-format", path + ".paymentDate", "Payment date must be valid.");
    } else if (
      payment.paymentDate <= input.commencementDate ||
      payment.paymentDate >= input.terminationDateExclusive
    ) {
      issue(issues, "out-of-range", path + ".paymentDate", "Payment date must be strictly after commencement and before termination; commencement-date payments must be represented as prepayments.");
    }
    if (!PAYMENT_CATEGORIES.includes(payment.category)) {
      issue(issues, "unsupported-value", path + ".category", "Lease payment category is unsupported.");
    }
    if (!(payment.amount instanceof MajikMoney)) {
      issue(issues, "invalid-value", path + ".amount", "Lease payment must be a MajikMoney instance.");
    } else {
      if (payment.amount.currency.code !== input.functionalCurrencyCode) {
        issue(issues, "inconsistent", path + ".amount", "Lease payment currency must match the functional currency.");
      }
      if (payment.amount.toMinorBigInt() <= 0n) {
        issue(issues, "out-of-range", path + ".amount", "Lease payment amount must be positive.");
      }
    }
    validateProvenanceRecord(payment.provenance, path + ".provenance", issues);
  }
}

function validateLeaseInitialMeasurementInputInternal(
  input: LeaseInitialMeasurementInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "lease", message: "Lease measurement input must be an object." }]);
  }
  if (!isNonEmptyString(input.id, 256)) issue(issues, "required", "id", "Lease identifier is required and bounded.");
  if (!isAccountingIdentifier(input.entityId)) issue(issues, "invalid-format", "entityId", "Entity identifier is malformed.");
  if (!isAccountingIdentifier(input.bookId)) issue(issues, "invalid-format", "bookId", "Ledger-book identifier is malformed.");
  if (!isAccountingIdentifier(input.accountingBasisId)) issue(issues, "invalid-format", "accountingBasisId", "Accounting-basis identifier is malformed.");
  if (!isSupportedCurrencyCode(input.functionalCurrencyCode)) {
    issue(issues, "invalid-format", "functionalCurrencyCode", "Functional currency must be a supported three-letter currency code.");
  }
  if (!isNonEmptyString(input.contractReference, 256)) issue(issues, "required", "contractReference", "Contract reference is required and bounded.");
  if (!isValidAccountingDate(input.commencementDate)) issue(issues, "invalid-format", "commencementDate", "Commencement date must be valid.");
  if (
    !isValidAccountingDate(input.terminationDateExclusive) ||
    input.terminationDateExclusive <= input.commencementDate
  ) {
    issue(issues, "inconsistent", "terminationDateExclusive", "Lease termination must be a valid date after commencement.");
  }
  if (isValidAccountingDate(input.commencementDate)) {
    validateDiscountRate(input.discountRate, input.commencementDate, issues);
  }
  if (isSupportedCurrencyCode(input.functionalCurrencyCode)) {
    validateAdjustments(input.adjustments, input.functionalCurrencyCode, issues);
  }
  validatePayments(input.payments, input, issues);
  validatePolicy(input.policy, input, issues);
  validateProvenanceRecord(input.provenance, "provenance", issues);
  return Object.freeze(issues);
}

function calculateInitialMeasurementUnchecked(
  input: LeaseInitialMeasurementInput,
): LeaseInitialMeasurement {
  const cashFlows = CashFlowSeries.create(input.payments.map((payment) => ({
    amount: payment.amount,
    timing: { type: "date" as const, date: payment.paymentDate },
    label: payment.category,
  })));
  const liability = TimeValueOfMoney.xnpv(
    cashFlows,
    input.discountRate.annualEffectiveRate,
    input.commencementDate,
    input.discountRate.dayCountConvention,
  );
  const liabilityMinor = liability.toMinorBigInt();
  const assetMinor =
    liabilityMinor +
    input.adjustments.prepaidLeasePayments.toMinorBigInt() +
    input.adjustments.initialDirectCosts.toMinorBigInt() +
    input.adjustments.restorationCostPresentValue.toMinorBigInt() -
    input.adjustments.leaseIncentivesReceived.toMinorBigInt();
  if (liabilityMinor <= 0n || assetMinor <= 0n) {
    throw new LeaseAccountingValidationError([{
      code: "out-of-range",
      path: "initialMeasurement",
      message: "Measured lease liability and right-of-use asset must both be positive.",
    }]);
  }
  return Object.freeze({
    leaseLiabilityInitialAmount: cloneMoney(liability),
    rightOfUseAssetInitialAmount: cloneMoney(MajikMoney.fromMinor(assetMinor.toString(), input.functionalCurrencyCode)),
    discountingMethod: "quanti-fi-xnpv",
    paymentCount: input.payments.length,
  });
}

function validateAccounts(
  accounts: LeaseAccountConfiguration,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (accounts === null || typeof accounts !== "object") {
    return Object.freeze([{ code: "required", path: "accounts", message: "Lease account configuration is required." }]);
  }
  const fields: readonly (keyof LeaseAccountConfiguration)[] = [
    "rightOfUseAsset",
    "leaseLiability",
    "cash",
    "interestExpense",
    "depreciationExpense",
    "accumulatedDepreciation",
  ];
  const seen = new Set<string>();
  for (const field of fields) {
    const accountId = accounts[field];
    if (!isAccountingIdentifier(accountId)) {
      issue(issues, "invalid-format", "accounts." + field, "Account identifier is malformed.");
    } else if (seen.has(accountId)) {
      issue(issues, "inconsistent", "accounts." + field, "Lease posting accounts must be distinct.");
    } else {
      seen.add(accountId);
    }
  }
  return Object.freeze(issues);
}

function validateScheduleLines(
  schedule: readonly LeaseScheduleLineInput[],
  input: LeaseInitialMeasurementInput,
  measurement: LeaseInitialMeasurement,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (!Array.isArray(schedule) || schedule.length === 0 || schedule.length > MAX_LEASE_PAYMENTS) {
    return Object.freeze([{ code: "resource-limit", path: "schedule", message: "Lease schedule must contain between 1 and 1,200 lines." }]);
  }
  const paymentById = new Map(input.payments.map((payment) => [payment.id, payment]));
  const assignedPaymentIds = new Set<string>();
  const lineIds = new Set<string>();
  let principalTotal = 0n;
  let depreciationTotal = 0n;
  let outstandingLiability = measurement.leaseLiabilityInitialAmount.toMinorBigInt();
  let previousDate = "";
  for (const [index, line] of schedule.entries()) {
    const path = "schedule[" + index + "]";
    if (line === null || typeof line !== "object") {
      issue(issues, "invalid-value", path, "Schedule line must be an object.");
      continue;
    }
    if (!isNonEmptyString(line.id, 256) || lineIds.has(line.id)) {
      issue(issues, "invalid-value", path + ".id", "Schedule-line identifier must be non-empty, bounded and unique.");
    } else {
      lineIds.add(line.id);
    }
    if (!isValidAccountingDate(line.accountingDate) ||
        line.accountingDate < input.commencementDate ||
        line.accountingDate >= input.terminationDateExclusive ||
        (previousDate !== "" && line.accountingDate < previousDate)) {
      issue(issues, "inconsistent", path + ".accountingDate", "Schedule dates must be valid, within the lease term and non-decreasing.");
    } else {
      previousDate = line.accountingDate;
    }
    if (!Array.isArray(line.paymentIds) || line.paymentIds.length === 0 || line.paymentIds.length > MAX_LEASE_PAYMENTS) {
      issue(issues, "resource-limit", path + ".paymentIds", "Each schedule line must identify at least one selected payment.");
    } else {
      let scheduledCash = 0n;
      for (const [paymentIndex, paymentId] of line.paymentIds.entries()) {
        const payment = paymentById.get(paymentId);
        if (payment === undefined || assignedPaymentIds.has(paymentId)) {
          issue(issues, payment === undefined ? "missing-reference" : "duplicate", path + ".paymentIds[" + paymentIndex + "]", "Payment must exist and may be assigned to only one schedule line.");
          continue;
        }
        assignedPaymentIds.add(paymentId);
        if (payment.paymentDate !== line.accountingDate) {
          issue(issues, "inconsistent", path + ".paymentIds[" + paymentIndex + "]", "A schedule line may only aggregate payments with the same accounting date.");
        }
        scheduledCash += payment.amount.toMinorBigInt();
      }
      if (line.cashPayment instanceof MajikMoney &&
          line.cashPayment.currency.code === input.functionalCurrencyCode &&
          line.cashPayment.toMinorBigInt() !== scheduledCash) {
        issue(issues, "inconsistent", path + ".cashPayment", "Cash payment must equal the exact sum of the selected dated lease payments.");
      }
    }
    validateMoney(line.cashPayment, input.functionalCurrencyCode, path + ".cashPayment", issues);
    validateMoney(line.principalReduction, input.functionalCurrencyCode, path + ".principalReduction", issues);
    validateMoney(line.interestExpense, input.functionalCurrencyCode, path + ".interestExpense", issues, true);
    validateMoney(line.rightOfUseDepreciation, input.functionalCurrencyCode, path + ".rightOfUseDepreciation", issues);
    if (
      line.cashPayment instanceof MajikMoney &&
      line.principalReduction instanceof MajikMoney &&
      line.interestExpense instanceof MajikMoney &&
      line.cashPayment.toMinorBigInt() !== line.principalReduction.toMinorBigInt() + line.interestExpense.toMinorBigInt()
    ) {
      issue(issues, "inconsistent", path + ".amounts", "Cash payment must equal principal reduction plus signed interest expense.");
    }
    if (line.principalReduction instanceof MajikMoney) {
      const principal = line.principalReduction.toMinorBigInt();
      principalTotal += principal;
      outstandingLiability -= principal;
      if (outstandingLiability < 0n) issue(issues, "out-of-range", path + ".principalReduction", "Principal reductions cannot exceed the initial lease liability.");
    }
    if (line.rightOfUseDepreciation instanceof MajikMoney) {
      depreciationTotal += line.rightOfUseDepreciation.toMinorBigInt();
    }
  }
  if (assignedPaymentIds.size !== input.payments.length) {
    issue(issues, "inconsistent", "schedule.paymentIds", "Every selected lease-liability payment must be assigned to exactly one schedule line.");
  }
  if (principalTotal !== measurement.leaseLiabilityInitialAmount.toMinorBigInt()) {
    issue(issues, "inconsistent", "schedule.principalReduction", "The complete lease schedule must amortize exactly the initial lease liability.");
  }
  if (depreciationTotal > measurement.rightOfUseAssetInitialAmount.toMinorBigInt()) {
    issue(issues, "out-of-range", "schedule.rightOfUseDepreciation", "Cumulative depreciation cannot exceed the initial right-of-use asset cost.");
  }
  return Object.freeze(issues);
}

function expectedLeaseJournalEffects(
  record: LeaseAccountingRecord,
  line: LeaseScheduleLineInput,
): readonly { readonly accountId: string; readonly side: "debit" | "credit"; readonly amountMinorUnits: bigint }[] {
  const effects: { accountId: string; side: "debit" | "credit"; amountMinorUnits: bigint }[] = [];
  const principal = line.principalReduction.toMinorBigInt();
  const cash = line.cashPayment.toMinorBigInt();
  const interest = line.interestExpense.toMinorBigInt();
  const depreciation = line.rightOfUseDepreciation.toMinorBigInt();
  if (principal > 0n) effects.push({ accountId: record.accounts.leaseLiability, side: "debit", amountMinorUnits: principal });
  if (cash > 0n) effects.push({ accountId: record.accounts.cash, side: "credit", amountMinorUnits: cash });
  if (interest !== 0n) effects.push({
    accountId: record.accounts.interestExpense,
    side: interest > 0n ? "debit" : "credit",
    amountMinorUnits: interest > 0n ? interest : -interest,
  });
  if (depreciation > 0n) {
    effects.push({ accountId: record.accounts.depreciationExpense, side: "debit", amountMinorUnits: depreciation });
    effects.push({ accountId: record.accounts.accumulatedDepreciation, side: "credit", amountMinorUnits: depreciation });
  }
  return Object.freeze(effects.map((effect) => Object.freeze(effect)));
}

function validateJournalLinks(
  record: LeaseAccountingRecord,
  line: LeaseScheduleLineInput,
  eventId: string,
  links: readonly SubledgerJournalLink[],
  path: string,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  const expected = expectedLeaseJournalEffects(record, line);
  if (!Array.isArray(links) || links.length > 20 || links.length !== expected.length) {
    issue(issues, "inconsistent", path, "Lease recognition requires exactly one posted link for each non-zero accounting effect.");
    return Object.freeze(issues);
  }
  const used = new Set<string>();
  for (const [index, link] of links.entries()) {
    const linkPath = path + "[" + index + "]";
    if (link === null || typeof link !== "object") {
      issue(issues, "invalid-value", linkPath, "Journal link must be an object.");
      continue;
    }
    const journal = link.journal;
    const provenance = link.provenance;
    const postedBy = link.postedBy;
    const journalIsObject = journal !== null && typeof journal === "object";
    const provenanceIsObject = provenance !== null && typeof provenance === "object";
    const actorIsObject = postedBy !== null && typeof postedBy === "object";
    if (!journalIsObject || !provenanceIsObject || !actorIsObject) {
      issue(issues, "invalid-value", linkPath, "Journal identity, provenance and posting actor are required.");
      continue;
    }
    if (
      link.domain !== "lease-accounting" ||
      link.entityId !== record.entityId ||
      link.bookId !== record.bookId ||
      link.accountingBasisId !== record.accountingBasisId ||
      link.currencyCode !== record.functionalCurrencyCode ||
      link.accountingDate !== line.accountingDate ||
      provenance.eventId !== eventId ||
      !isNonEmptyString(link.journalRequestFingerprint, 2_000) ||
      !isAccountingIdentifier(link.accountId) ||
      !isAccountingIdentifier(journal.journalId) ||
      !isAccountingIdentifier(journal.journalLineId) ||
      !isAccountingIdentifier(journal.postingBatchId) ||
      !isValidAccountingInstant(link.postedAt) ||
      !isNonEmptyString(postedBy.id, 128) ||
      !["user", "system", "service", "integration"].includes(postedBy.kind)
    ) {
      issue(issues, "inconsistent", linkPath, "Journal link must match the lease entity/book/basis, event, currency and posted journal identity.");
    }
    if (!(link.amount instanceof MajikMoney) || link.amount.toMinorBigInt() <= 0n ||
        link.amount.currency.code !== record.functionalCurrencyCode) {
      issue(issues, "invalid-value", linkPath + ".amount", "Journal-link amount must be a positive functional-currency MajikMoney value.");
      continue;
    }
    const identity = journal.journalId + "|" + journal.journalLineId + "|" + journal.postingBatchId;
    if (used.has(identity)) issue(issues, "duplicate", linkPath + ".journal", "Duplicate journal-line identity is not allowed.");
    used.add(identity);
    validateProvenanceRecord(provenance, linkPath + ".provenance", issues);
    const match = expected.find((effect) =>
      effect.accountId === link.accountId &&
      effect.side === link.side &&
      effect.amountMinorUnits === link.amount.toMinorBigInt());
    if (match === undefined) {
      issue(issues, "inconsistent", linkPath, "Journal link does not match an expected lease account, side and exact amount.");
    }
  }
  return Object.freeze(issues);
}

function cloneJournalLink(link: SubledgerJournalLink): SubledgerJournalLink {
  return Object.freeze({
    ...link,
    amount: cloneMoney(link.amount),
    journal: Object.freeze({ ...link.journal }),
    provenance: cloneAndFreeze(link.provenance),
    postedBy: Object.freeze({ ...link.postedBy }),
  });
}

function clonePayment(payment: LeaseLiabilityPayment): LeaseLiabilityPayment {
  return Object.freeze({
    ...payment,
    amount: cloneMoney(payment.amount),
    provenance: cloneAndFreeze(payment.provenance),
  });
}

/** Validates lease scope, payment evidence, rate window, currency, policy and term. */
export function validateLeaseInitialMeasurementInput(
  input: LeaseInitialMeasurementInput,
): readonly AccountingValidationIssue[] {
  return validateLeaseInitialMeasurementInputInternal(input);
}

/** Calculates the commencement liability using QuantiFi dated XNPV and applies ROU adjustments. */
export function calculateLeaseInitialMeasurement(
  input: LeaseInitialMeasurementInput,
): LeaseInitialMeasurement {
  const issues = validateLeaseInitialMeasurementInputInternal(input);
  if (issues.length > 0) throw new LeaseAccountingValidationError(issues);
  return calculateInitialMeasurementUnchecked(input);
}

/** Validates an immutable lease record and its schedule/journal-link state. */
export function validateLeaseAccountingRecord(
  record: LeaseAccountingRecord,
): readonly AccountingValidationIssue[] {
  if (record === null || typeof record !== "object") {
    return Object.freeze([{ code: "required", path: "record", message: "Lease accounting record must be an object." }]);
  }
  const issues = [...validateLeaseInitialMeasurementInputInternal(record)];
  if (!isPositiveSafeInteger(record.version)) issue(issues, "out-of-range", "version", "Lease version must be a positive safe integer.");
  issues.push(...validateAccounts(record.accounts));
  if (!Array.isArray(record.schedule) || record.schedule.length === 0 || record.schedule.length > MAX_LEASE_PAYMENTS) {
    issue(issues, "resource-limit", "schedule", "Lease schedule must contain between 1 and 1,200 lines.");
  } else if (record.schedule.some((line) => line === null || typeof line !== "object")) {
    issue(issues, "invalid-value", "schedule", "Every lease schedule line must be an object.");
  }
  if (record.initialMeasurement === null || typeof record.initialMeasurement !== "object") {
    issue(issues, "required", "initialMeasurement", "Stored initial measurement is required.");
  }
  let measurement: LeaseInitialMeasurement | undefined;
  if (issues.length === 0) {
    try {
      measurement = calculateInitialMeasurementUnchecked(record);
      const stored = record.initialMeasurement;
      if (
        !(stored.leaseLiabilityInitialAmount instanceof MajikMoney) ||
        !(stored.rightOfUseAssetInitialAmount instanceof MajikMoney) ||
        stored.leaseLiabilityInitialAmount.toMinorBigInt() !== measurement.leaseLiabilityInitialAmount.toMinorBigInt() ||
        stored.rightOfUseAssetInitialAmount.toMinorBigInt() !== measurement.rightOfUseAssetInitialAmount.toMinorBigInt() ||
        stored.leaseLiabilityInitialAmount.currency.code !== record.functionalCurrencyCode ||
        stored.rightOfUseAssetInitialAmount.currency.code !== record.functionalCurrencyCode ||
        stored.discountingMethod !== "quanti-fi-xnpv" ||
        stored.paymentCount !== record.payments.length
      ) {
        issue(issues, "inconsistent", "initialMeasurement", "Stored initial measurement must equal a fresh QuantiFi XNPV calculation from the captured evidence.");
      }
    } catch {
      issue(issues, "invalid-value", "initialMeasurement", "Initial lease measurement could not be recomputed.");
    }
  }
  if (measurement !== undefined && issues.length === 0 && Array.isArray(record.schedule)) {
    const scheduleIssues = validateScheduleLines(
      record.schedule.map((line) => ({
        id: line.id,
        accountingDate: line.accountingDate,
        paymentIds: line.paymentIds,
        cashPayment: line.cashPayment,
        principalReduction: line.principalReduction,
        interestExpense: line.interestExpense,
        rightOfUseDepreciation: line.rightOfUseDepreciation,
      })),
      record,
      measurement,
    );
    issues.push(...scheduleIssues);
  }
  if (Array.isArray(record.schedule)) {
    for (const [index, line] of record.schedule.entries()) {
      const path = "schedule[" + index + "]";
      if (line === null || typeof line !== "object") {
        issue(issues, "invalid-value", path, "Schedule line must be an object.");
        continue;
      }
      if (typeof line.recognized !== "boolean" || !Array.isArray(line.journalLinks)) {
        issue(issues, "invalid-value", path, "Schedule recognition state and journal-link array are required.");
        continue;
      }
      if (line.recognized !== (line.journalLinks.length > 0)) {
        issue(issues, "inconsistent", path + ".recognized", "Recognized state must agree with retained posted journal links.");
      }
      if (line.recognized) {
        const eventIdValues: string[] = [];
        for (const link of line.journalLinks) {
          if (link !== null && typeof link === "object" &&
              link.provenance !== null && typeof link.provenance === "object" &&
              typeof link.provenance.eventId === "string") {
            eventIdValues.push(link.provenance.eventId);
          }
        }
        const eventIds = new Set(eventIdValues);
        if (eventIdValues.length !== line.journalLinks.length || eventIds.size !== 1) {
          issue(issues, "inconsistent", path + ".journalLinks", "All links for one recognized line must share one source event ID.");
        } else {
          const eventId = eventIdValues[0] ?? "";
          issues.push(...validateJournalLinks(record, line, eventId, line.journalLinks, path + ".journalLinks"));
        }
      }
    }
  }
  return Object.freeze(issues);
}

/** Creates a detached immutable lease record after validating measurement and complete schedule evidence. */
export function createLeaseAccountingRecord(
  input: LeaseAccountingRecordInput,
): LeaseAccountingRecord {
  const measurement = calculateLeaseInitialMeasurement(input);
  const accountIssues = validateAccounts(input.accounts);
  if (accountIssues.length > 0) throw new LeaseAccountingValidationError(accountIssues);
  const scheduleIssues = validateScheduleLines(input.schedule, input, measurement);
  if (scheduleIssues.length > 0) throw new LeaseAccountingValidationError(scheduleIssues);
  const schedule: readonly LeaseScheduleLine[] = Object.freeze(input.schedule.map((line) => Object.freeze({
    ...line,
    paymentIds: Object.freeze([...line.paymentIds]),
    cashPayment: cloneMoney(line.cashPayment),
    principalReduction: cloneMoney(line.principalReduction),
    interestExpense: cloneMoney(line.interestExpense),
    rightOfUseDepreciation: cloneMoney(line.rightOfUseDepreciation),
    recognized: false,
    journalLinks: Object.freeze([]),
  })));
  const record: LeaseAccountingRecord = Object.freeze({
    ...input,
    payments: Object.freeze(input.payments.map(clonePayment)),
    discountRate: cloneAndFreeze(input.discountRate),
    adjustments: Object.freeze({
      prepaidLeasePayments: cloneMoney(input.adjustments.prepaidLeasePayments),
      leaseIncentivesReceived: cloneMoney(input.adjustments.leaseIncentivesReceived),
      initialDirectCosts: cloneMoney(input.adjustments.initialDirectCosts),
      restorationCostPresentValue: cloneMoney(input.adjustments.restorationCostPresentValue),
    }),
    policy: cloneAndFreeze(input.policy),
    provenance: cloneAndFreeze(input.provenance),
    initialMeasurement: Object.freeze({
      leaseLiabilityInitialAmount: cloneMoney(measurement.leaseLiabilityInitialAmount),
      rightOfUseAssetInitialAmount: cloneMoney(measurement.rightOfUseAssetInitialAmount),
      discountingMethod: measurement.discountingMethod,
      paymentCount: measurement.paymentCount,
    }),
    accounts: Object.freeze({ ...input.accounts }),
    schedule,
    version: 1,
  });
  return record;
}

/** Records one schedule line only after every expected posted journal effect is supplied. */
export function recordLeaseScheduleRecognition(
  record: LeaseAccountingRecord,
  event: LeaseScheduleRecognitionEvent,
): LeaseAccountingRecord {
  const recordIssues = validateLeaseAccountingRecord(record);
  if (recordIssues.length > 0) throw new LeaseAccountingValidationError(recordIssues);
  if (event === null || typeof event !== "object" ||
      !isNonEmptyString(event.eventId, 256) ||
      !isNonEmptyString(event.scheduleLineId, 256) ||
      !Array.isArray(event.journalLinks)) {
    throw new LeaseAccountingValidationError([{
      code: "invalid-value",
      path: "event",
      message: "Recognition event requires a bounded event ID, schedule-line ID and journal-link array.",
    }]);
  }
  if (record.schedule.some((line) => line.journalLinks.some((link) => link.provenance.eventId === event.eventId))) {
    throw new LeaseAccountingValidationError([{
      code: "inconsistent",
      path: "event.eventId",
      message: "Lease recognition event ID has already been applied.",
    }]);
  }
  const index = record.schedule.findIndex((line) => line.id === event.scheduleLineId);
  const line = record.schedule[index];
  if (line === undefined || line.recognized) {
    throw new LeaseAccountingValidationError([{
      code: "inconsistent",
      path: "event.scheduleLineId",
      message: "Schedule line is missing or already recognized.",
    }]);
  }
  const linkIssues = validateJournalLinks(record, line, event.eventId, event.journalLinks, "event.journalLinks");
  if (linkIssues.length > 0) throw new LeaseAccountingValidationError(linkIssues);
  if (record.version >= Number.MAX_SAFE_INTEGER) {
    throw new LeaseAccountingValidationError([{
      code: "out-of-range",
      path: "version",
      message: "Lease version cannot be incremented safely.",
    }]);
  }
  const schedule = Object.freeze(record.schedule.map((current, currentIndex) =>
    currentIndex === index
      ? Object.freeze({
          ...current,
          recognized: true,
          journalLinks: Object.freeze(event.journalLinks.map(cloneJournalLink)),
        })
      : current));
  return Object.freeze({ ...record, schedule, version: record.version + 1 });
}

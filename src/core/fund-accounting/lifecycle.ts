import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";
import { FundAccountingValidationError } from "./errors.js";
import {
  createFundDefinition,
  createFundMovement,
  projectFundBalance,
  validateFundDefinition,
} from "./factory.js";
import { FUND_ACCOUNTING_LIMITS } from "./types.js";
import type {
  FundBalanceProjection,
  FundDefinition,
  FundMovement,
} from "./types.js";

const MAX_TRANSFER_HISTORY = 100_000;
const MAX_RELEASE_CONDITIONS = 128;
const MAX_RELEASE_APPROVALS = 16;

function addIssue(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

function provenanceIssues(
  value: SubledgerProvenance,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (value === null || typeof value !== "object") {
    addIssue(issues, "required", path, "Source provenance is required.");
    return;
  }
  try {
    validateProvenance(value, path, issues);
  } catch {
    addIssue(issues, "invalid-value", path, "Source provenance is malformed.");
  }
}

function cloneMoney(value: MajikMoney): MajikMoney {
  return cloneSubledgerMoney(value);
}

function sameScope(left: FundDefinition, right: FundDefinition): boolean {
  return left.entityId === right.entityId &&
    left.bookId === right.bookId &&
    left.accountingBasisId === right.accountingBasisId &&
    left.openingBalance.currency.code === right.openingBalance.currency.code;
}

/** Creates a detached immutable copy of a validated fund projection. */
function snapshotFundProjection(input: FundBalanceProjection): FundBalanceProjection {
  return Object.freeze({
    ...input,
    openingBalance: cloneMoney(input.openingBalance),
    increases: cloneMoney(input.increases),
    decreases: cloneMoney(input.decreases),
    closingBalance: cloneMoney(input.closingBalance),
    movements: Object.freeze(input.movements.map((movement) => Object.freeze({
      ...movement,
      amount: cloneMoney(movement.amount),
      journalLink: Object.freeze({
        ...movement.journalLink,
        amount: cloneMoney(movement.journalLink.amount),
        journal: cloneAndFreeze(movement.journalLink.journal),
        provenance: cloneAndFreeze(movement.journalLink.provenance),
        postedBy: cloneAndFreeze(movement.journalLink.postedBy),
      }),
      sourceReference: cloneAndFreeze(movement.sourceReference),
    }))),
  });
}

/** Caller-supplied pair of already-posted movements for a transfer between funds. */
export interface FundTransferInput {
  /** Stable source event identifier for the paired transfer. */
  readonly id: string;
  /** Accounting date shared by both posted fund-control movements. */
  readonly accountingDate: AccountingDate;
  /** Positive amount transferred in the common fund currency. */
  readonly amount: MajikMoney;
  /** Decrease movement on the source fund. */
  readonly sourceMovement: FundMovement;
  /** Increase movement on the destination fund. */
  readonly destinationMovement: FundMovement;
  /** Complete source-fund movement history before this transfer event. */
  readonly sourcePriorMovements: readonly FundMovement[];
  /** Complete destination-fund movement history before this transfer event. */
  readonly destinationPriorMovements: readonly FundMovement[];
  /** Provenance for the transfer instruction, separate from both posted lines. */
  readonly provenance: SubledgerProvenance;
}

/** Immutable, paired and balanced transfer between two funds in the same accounting scope. */
export interface FundTransferRecord {
  readonly id: string;
  readonly transferKind: "inter-fund-transfer" | "restriction-release";
  readonly sourceFundId: string;
  readonly destinationFundId: string;
  readonly entityId: FundDefinition["entityId"];
  readonly bookId: FundDefinition["bookId"];
  readonly accountingBasisId: FundDefinition["accountingBasisId"];
  readonly currencyCode: string;
  readonly accountingDate: AccountingDate;
  readonly amount: MajikMoney;
  readonly sourceMovement: FundMovement;
  readonly destinationMovement: FundMovement;
  readonly sourceBalanceAfter: FundBalanceProjection;
  readonly destinationBalanceAfter: FundBalanceProjection;
  readonly provenance: SubledgerProvenance;
}

/** Effective-dated restriction terms captured from the fund's authoritative source owner. */
export interface FundRestrictionTerms {
  readonly id: string;
  readonly fundId: string;
  readonly authorityReference: string;
  readonly effectiveFrom: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  /** Caller-defined conditions; the SDK does not interpret their legal or donor meaning. */
  readonly requiredConditionIds: readonly string[];
  readonly minimumApprovalCount: number;
  /** Exact approved policy version governing the source fund. */
  readonly policyId: string;
  readonly policyVersion: number;
  readonly provenance: SubledgerProvenance;
}

/** Caller attestation and source evidence that one restriction condition was satisfied. */
export interface FundRestrictionConditionEvidence {
  readonly conditionId: string;
  readonly evidenceReference: string;
  readonly satisfied: true;
  readonly provenance: SubledgerProvenance;
}

/** Human or service approval evidence for a restriction release. */
export interface FundRestrictionReleaseApproval {
  readonly id: string;
  readonly approvedAt: string;
  readonly approvedBy: {
    readonly id: string;
    readonly kind: "user" | "system" | "service" | "integration";
  };
  readonly reason: string;
  readonly provenance: SubledgerProvenance;
}

/** Full input for releasing a restricted balance to a separate unrestricted fund. */
export interface FundRestrictionReleaseInput extends FundTransferInput {
  readonly terms: FundRestrictionTerms;
  readonly conditionEvidence: readonly FundRestrictionConditionEvidence[];
  readonly approvals: readonly FundRestrictionReleaseApproval[];
}

/** Immutable restriction-release record and its balanced transfer evidence. */
export interface FundRestrictionReleaseRecord {
  readonly id: string;
  readonly terms: FundRestrictionTerms;
  readonly conditionEvidence: readonly FundRestrictionConditionEvidence[];
  readonly approvals: readonly FundRestrictionReleaseApproval[];
  readonly transfer: FundTransferRecord;
}

/** Normalized fund-equivalent amount from a verified, exact General Ledger snapshot. */
export interface FundGeneralLedgerControlBalance {
  /** Exact fund or fund-dimension scope represented by the supplied ledger balance. */
  readonly fundId: string;
  readonly entityId: FundDefinition["entityId"];
  readonly bookId: FundDefinition["bookId"];
  readonly accountingBasisId: FundDefinition["accountingBasisId"];
  readonly controlAccountId: FundDefinition["controlAccountId"];
  readonly currencyCode: string;
  readonly asOfDate: AccountingDate;
  /** Positive fund-equivalent amount; caller explicitly normalizes the account's natural side. */
  readonly fundBalanceEquivalent: MajikMoney;
  /** Revision of the General Ledger snapshot from which this amount was read. */
  readonly ledgerRevision: number;
  readonly provenance: SubledgerProvenance;
}

/** Exact comparison between a fund projection and its normalized General Ledger balance. */
export interface FundGeneralLedgerReconciliation {
  readonly status: "matched" | "out-of-balance";
  readonly fundProjection: FundBalanceProjection;
  readonly generalLedgerBalance: FundGeneralLedgerControlBalance;
  /** General Ledger amount less the fund projection; signed exact minor units. */
  readonly variance: MajikMoney;
}

/**
 * Validates and records a paired transfer after checking both complete prior histories.
 * The function never generates journals; both movements must already have exact posted
 * journal-line evidence accepted by the Fund Accounting domain.
 */
export function recordFundTransfer(
  sourceFundInput: FundDefinition,
  destinationFundInput: FundDefinition,
  input: FundTransferInput,
): FundTransferRecord {
  return recordFundMovementPair(sourceFundInput, destinationFundInput, input, "transfer", "inter-fund-transfer");
}

function recordFundMovementPair(
  sourceFundInput: FundDefinition,
  destinationFundInput: FundDefinition,
  input: FundTransferInput,
  movementKind: "transfer" | "release",
  transferKind: FundTransferRecord["transferKind"],
): FundTransferRecord {
  if (input === null || typeof input !== "object") {
    throw new FundAccountingValidationError([{ code: "required", path: "transfer", message: "Transfer input must be an object." }]);
  }
  const sourceFund = createFundDefinition(sourceFundInput);
  const destinationFund = createFundDefinition(destinationFundInput);
  const issues: AccountingValidationIssue[] = [];

  if (!isNonEmptyString(input.id, 256)) addIssue(issues, "required", "id", "Transfer identifier is required and bounded.");
  if (sourceFund.id === destinationFund.id) addIssue(issues, "inconsistent", "destinationFundId", "A transfer must use two distinct funds.");
  if (!sameScope(sourceFund, destinationFund)) {
    addIssue(issues, "inconsistent", "destinationFund", "Both funds must share entity, book, accounting basis and functional currency.");
  }
  if (movementKind === "transfer" && sourceFund.restriction !== "unrestricted" &&
      (destinationFund.restriction !== sourceFund.restriction ||
       destinationFund.restrictionReference !== sourceFund.restrictionReference)) {
    addIssue(issues, "inconsistent", "destinationFund.restriction", "A transfer cannot release or change a restricted fund designation; use the explicit restriction-release workflow with source terms and approvals.");
  }
  if (!isValidAccountingDate(input.accountingDate)) {
    addIssue(issues, "invalid-format", "accountingDate", "Transfer date must be a valid accounting date.");
  }
  if (!(input.amount instanceof MajikMoney) || input.amount.toMinorBigInt() <= 0n ||
      input.amount.currency.code !== sourceFund.openingBalance.currency.code) {
    addIssue(issues, "invalid-value", "amount", "Transfer amount must be positive MajikMoney in the funds' common currency.");
  }
  const sourceMovement = input.sourceMovement;
  const destinationMovement = input.destinationMovement;
  if (sourceMovement === null || typeof sourceMovement !== "object") {
    addIssue(issues, "required", "sourceMovement", "A posted source-fund movement is required.");
  } else {
    if (sourceMovement.fundId !== sourceFund.id || sourceMovement.kind !== movementKind || sourceMovement.direction !== "decrease") {
      addIssue(issues, "inconsistent", "sourceMovement", "Source movement must decrease the source fund using the expected event kind.");
    }
    if (sourceMovement.accountingDate !== input.accountingDate) {
      addIssue(issues, "inconsistent", "sourceMovement.accountingDate", "Source movement date must match the transfer date.");
    }
  }
  if (destinationMovement === null || typeof destinationMovement !== "object") {
    addIssue(issues, "required", "destinationMovement", "A posted destination-fund movement is required.");
  } else {
    if (destinationMovement.fundId !== destinationFund.id || destinationMovement.kind !== movementKind || destinationMovement.direction !== "increase") {
      addIssue(issues, "inconsistent", "destinationMovement", "Destination movement must increase the destination fund using the expected event kind.");
    }
    if (destinationMovement.accountingDate !== input.accountingDate) {
      addIssue(issues, "inconsistent", "destinationMovement.accountingDate", "Destination movement date must match the transfer date.");
    }
  }
  for (const [path, movement] of [
    ["sourceMovement", sourceMovement],
    ["destinationMovement", destinationMovement],
  ] as const) {
    if (movement !== null && typeof movement === "object" &&
        input.amount instanceof MajikMoney && movement.amount instanceof MajikMoney &&
        (movement.amount.currency.code !== input.amount.currency.code ||
         movement.amount.toMinorBigInt() !== input.amount.toMinorBigInt())) {
      addIssue(issues, "inconsistent", path + ".amount", "Both posted movements must exactly equal the transfer amount and currency.");
    }
  }
  if (Array.isArray(input.sourcePriorMovements) && input.sourcePriorMovements.length + 1 > MAX_TRANSFER_HISTORY) {
    addIssue(issues, "resource-limit", "sourcePriorMovements", "Source movement history plus the transfer event exceeds the configured 100,000 movement limit.");
  }
  if (Array.isArray(input.destinationPriorMovements) && input.destinationPriorMovements.length + 1 > MAX_TRANSFER_HISTORY) {
    addIssue(issues, "resource-limit", "destinationPriorMovements", "Destination movement history plus the transfer event exceeds the configured 100,000 movement limit.");
  }
  if (isValidAccountingDate(input.accountingDate)) {
    for (const [historyPath, history] of [
      ["sourcePriorMovements", input.sourcePriorMovements],
      ["destinationPriorMovements", input.destinationPriorMovements],
    ] as const) {
      if (!Array.isArray(history)) continue;
      for (const [index, priorMovement] of history.entries()) {
        if (priorMovement === null || typeof priorMovement !== "object" ||
            !isValidAccountingDate(priorMovement.accountingDate) ||
            priorMovement.accountingDate > input.accountingDate) {
          addIssue(issues, "out-of-range", historyPath + "[" + index + "].accountingDate", "Prior transfer history cannot contain malformed or future-dated movements.");
        }
      }
    }
  }
  if (!Array.isArray(input.sourcePriorMovements)) addIssue(issues, "invalid-value", "sourcePriorMovements", "Source movement history must be an array.");
  if (!Array.isArray(input.destinationPriorMovements)) addIssue(issues, "invalid-value", "destinationPriorMovements", "Destination movement history must be an array.");
  provenanceIssues(input.provenance, "provenance", issues);

  if (issues.length > 0) throw new FundAccountingValidationError(issues);

  const createdSourceMovement = createFundMovement(sourceFund, sourceMovement);
  const createdDestinationMovement = createFundMovement(destinationFund, destinationMovement);
  if (
    createdSourceMovement.sourceReference.eventId === createdDestinationMovement.sourceReference.eventId ||
    createdSourceMovement.sourceReference.eventId === input.provenance.eventId ||
    createdDestinationMovement.sourceReference.eventId === input.provenance.eventId
  ) {
    throw new FundAccountingValidationError([{
      code: "duplicate",
      path: "provenance.eventId",
      message: "Transfer event, source movement and destination movement must have distinct source event identifiers.",
    }]);
  }

  const sourceBalanceAfter = projectFundBalance(
    sourceFund,
    [...input.sourcePriorMovements, createdSourceMovement],
    input.accountingDate,
  );
  const destinationBalanceAfter = projectFundBalance(
    destinationFund,
    [...input.destinationPriorMovements, createdDestinationMovement],
    input.accountingDate,
  );

  const transferAmount = cloneMoney(input.amount);
  return Object.freeze({
    id: input.id,
    transferKind,
    sourceFundId: sourceFund.id,
    destinationFundId: destinationFund.id,
    entityId: sourceFund.entityId,
    bookId: sourceFund.bookId,
    accountingBasisId: sourceFund.accountingBasisId,
    currencyCode: transferAmount.currency.code,
    accountingDate: input.accountingDate,
    amount: transferAmount,
    sourceMovement: createdSourceMovement,
    destinationMovement: createdDestinationMovement,
    sourceBalanceAfter,
    destinationBalanceAfter,
    provenance: cloneAndFreeze(input.provenance),
  });
}

/** Validates caller-supplied effective-dated donor/statutory/board restriction terms. */
export function validateFundRestrictionTerms(
  fund: FundDefinition,
  input: FundRestrictionTerms,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (fund === null || typeof fund !== "object") {
    return Object.freeze([{ code: "required", path: "fund", message: "Source fund definition is required." }]);
  }
  issues.push(...validateFundDefinition(fund));
  if (input === null || typeof input !== "object") {
    addIssue(issues, "required", "terms", "Restriction terms are required.");
    return Object.freeze(issues);
  }
  if (!isNonEmptyString(input.id, 256)) addIssue(issues, "required", "terms.id", "Restriction-terms identifier is required.");
  if (input.fundId !== fund.id) addIssue(issues, "inconsistent", "terms.fundId", "Restriction terms must identify the source fund.");
  if (!isNonEmptyString(input.authorityReference, 512) || input.authorityReference !== fund.restrictionReference) {
    addIssue(issues, "inconsistent", "terms.authorityReference", "Terms must cite the exact authority or designation reference captured on the fund.");
  }
  const validEffectiveFrom =
    typeof input.effectiveFrom === "string" && isValidAccountingDate(input.effectiveFrom);
  if (!validEffectiveFrom) addIssue(issues, "invalid-format", "terms.effectiveFrom", "Terms effective-from date is invalid.");
  if (input.effectiveToExclusive !== undefined) {
    const validEffectiveTo =
      typeof input.effectiveToExclusive === "string" && isValidAccountingDate(input.effectiveToExclusive);
    if (!validEffectiveTo || !validEffectiveFrom || input.effectiveToExclusive <= input.effectiveFrom) {
      addIssue(issues, "inconsistent", "terms.effectiveToExclusive", "Terms effective-to date must be after effective-from.");
    }
  }
  if (!Array.isArray(input.requiredConditionIds) ||
      input.requiredConditionIds.length === 0 ||
      input.requiredConditionIds.length > MAX_RELEASE_CONDITIONS) {
    addIssue(issues, "resource-limit", "terms.requiredConditionIds", "At least one and no more than 128 release conditions are required.");
  } else {
    const ids = new Set<string>();
    for (const [index, id] of input.requiredConditionIds.entries()) {
      if (!isNonEmptyString(id, 256)) addIssue(issues, "invalid-value", "terms.requiredConditionIds[" + index + "]", "Condition identifier must be non-empty and bounded.");
      if (ids.has(id)) addIssue(issues, "duplicate", "terms.requiredConditionIds[" + index + "]", "Condition identifiers must be unique.");
      ids.add(id);
    }
  }
  if (!Number.isSafeInteger(input.minimumApprovalCount) ||
      input.minimumApprovalCount < 1 ||
      input.minimumApprovalCount > MAX_RELEASE_APPROVALS) {
    addIssue(issues, "out-of-range", "terms.minimumApprovalCount", "Minimum approval count must be between 1 and 16.");
  }
  if (fund.policy === null || typeof fund.policy !== "object" ||
      input.policyId !== fund.policy.id || input.policyVersion !== fund.policy.version) {
    addIssue(issues, "inconsistent", "terms.policyVersion", "Restriction terms must pin the exact fund policy ID and version.");
  }
  provenanceIssues(input.provenance, "terms.provenance", issues);
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

/**
 * Records a restriction release as an equal-and-opposite transfer from the restricted fund
 * to an unrestricted fund. Conditions and approvals are caller attestations; this function
 * does not interpret donor/statutory terms or authenticate approvers.
 */
export function recordFundRestrictionRelease(
  sourceFundInput: FundDefinition,
  destinationFundInput: FundDefinition,
  input: FundRestrictionReleaseInput,
): FundRestrictionReleaseRecord {
  if (input === null || typeof input !== "object" ||
      input.terms === null || typeof input.terms !== "object") {
    throw new FundAccountingValidationError([{ code: "required", path: "release", message: "Restriction release and terms must be objects." }]);
  }
  const sourceFund = createFundDefinition(sourceFundInput);
  const destinationFund = createFundDefinition(destinationFundInput);
  const issues = [...validateFundRestrictionTerms(sourceFund, input.terms)];
  if (sourceFund.restriction === "unrestricted") {
    addIssue(issues, "inconsistent", "sourceFund.restriction", "Only a restricted or board-designated fund can use the restriction-release workflow.");
  }
  if (destinationFund.restriction !== "unrestricted") {
    addIssue(issues, "inconsistent", "destinationFund.restriction", "Restriction release must transfer to an unrestricted destination fund.");
  }
  const validReleaseDate =
    typeof input.accountingDate === "string" && isValidAccountingDate(input.accountingDate);
  const validTermsStart =
    typeof input.terms.effectiveFrom === "string" && isValidAccountingDate(input.terms.effectiveFrom);
  const validTermsEnd = input.terms.effectiveToExclusive === undefined ||
    (typeof input.terms.effectiveToExclusive === "string" && isValidAccountingDate(input.terms.effectiveToExclusive));
  if (!validReleaseDate || !validTermsStart || !validTermsEnd ||
      (validReleaseDate && validTermsStart && input.accountingDate < input.terms.effectiveFrom) ||
      (input.terms.effectiveToExclusive !== undefined && validReleaseDate && validTermsEnd &&
        input.accountingDate >= input.terms.effectiveToExclusive)) {
    addIssue(issues, "out-of-range", "accountingDate", "Release date must fall inside the exact restriction-terms effective window.");
  }
  if (!Array.isArray(input.conditionEvidence) || input.conditionEvidence.length > MAX_RELEASE_CONDITIONS) {
    addIssue(issues, "resource-limit", "conditionEvidence", "Condition evidence must be an array within the configured limit.");
  } else {
    const evidenceIds = new Set<string>();
    for (const [index, evidence] of input.conditionEvidence.entries()) {
      if (evidence === null || typeof evidence !== "object") {
        addIssue(issues, "invalid-value", "conditionEvidence[" + index + "]", "Condition evidence must be an object.");
        continue;
      }
      if (!isNonEmptyString(evidence.conditionId, 256) ||
          !isNonEmptyString(evidence.evidenceReference, 512) ||
          evidence.satisfied !== true) {
        addIssue(issues, "inconsistent", "conditionEvidence[" + index + "]", "Every supplied condition must be explicitly satisfied and cite evidence.");
      }
      if (evidenceIds.has(evidence.conditionId)) addIssue(issues, "duplicate", "conditionEvidence[" + index + "].conditionId", "Condition evidence may be supplied only once.");
      evidenceIds.add(evidence.conditionId);
      provenanceIssues(evidence.provenance, "conditionEvidence[" + index + "].provenance", issues);
    }
    if (Array.isArray(input.terms.requiredConditionIds)) {
      for (const conditionId of input.terms.requiredConditionIds) {
        if (!evidenceIds.has(conditionId)) {
          addIssue(issues, "missing-reference", "conditionEvidence", "Required release condition is missing: " + conditionId + ".");
        }
      }
      for (const conditionId of evidenceIds) {
        if (!input.terms.requiredConditionIds.includes(conditionId)) {
          addIssue(issues, "unsupported-value", "conditionEvidence", "Condition evidence contains an undeclared condition: " + conditionId + ".");
        }
      }
    }
  }
  const validMinimumApprovalCount =
    Number.isSafeInteger(input.terms.minimumApprovalCount) &&
    input.terms.minimumApprovalCount >= 1 &&
    input.terms.minimumApprovalCount <= MAX_RELEASE_APPROVALS;
  if (!Array.isArray(input.approvals) ||
      !validMinimumApprovalCount ||
      input.approvals.length < (validMinimumApprovalCount ? input.terms.minimumApprovalCount : 0) ||
      input.approvals.length > MAX_RELEASE_APPROVALS) {
    addIssue(issues, "resource-limit", "approvals", "Release approvals must meet the exact minimum and remain within the configured limit.");
  } else {
    const approvalIds = new Set<string>();
    const approverIds = new Set<string>();
    for (const [index, approval] of input.approvals.entries()) {
      if (approval === null || typeof approval !== "object") {
        addIssue(issues, "invalid-value", "approvals[" + index + "]", "Approval evidence must be an object.");
        continue;
      }
      if (!isNonEmptyString(approval.id, 256)) addIssue(issues, "required", "approvals[" + index + "].id", "Approval identifier is required.");
      if (approvalIds.has(approval.id)) addIssue(issues, "duplicate", "approvals[" + index + "].id", "Approval identifiers must be unique.");
      approvalIds.add(approval.id);
      if (typeof approval.approvedAt !== "string" || !isValidAccountingInstant(approval.approvedAt)) addIssue(issues, "invalid-format", "approvals[" + index + "].approvedAt", "Approval timestamp must include a valid timezone.");
      const approver = approval.approvedBy;
      if (approver === null || typeof approver !== "object") {
        addIssue(issues, "required", "approvals[" + index + "].approvedBy", "Approver identity and actor kind are required.");
        if (!isNonEmptyString(approval.reason, 2_000)) addIssue(issues, "required", "approvals[" + index + "].reason", "Approval reason is required.");
        provenanceIssues(approval.provenance, "approvals[" + index + "].provenance", issues);
        continue;
      }
      if (!isNonEmptyString(approver.id, 128)) addIssue(issues, "required", "approvals[" + index + "].approvedBy.id", "Approver identity is required.");
      if (!["user", "system", "service", "integration"].includes(approver.kind)) addIssue(issues, "unsupported-value", "approvals[" + index + "].approvedBy.kind", "Approver kind is unsupported.");
      if (approverIds.has(approver.id)) addIssue(issues, "duplicate", "approvals[" + index + "].approvedBy.id", "Each approval must have a distinct approver.");
      approverIds.add(approver.id);
      if (approver.id === input.provenance?.capturedBy?.id) {
        addIssue(issues, "inconsistent", "approvals[" + index + "].approvedBy", "Release requester cannot approve their own release.");
      }
      if (!isNonEmptyString(approval.reason, 2_000)) addIssue(issues, "required", "approvals[" + index + "].reason", "Approval reason is required.");
      provenanceIssues(approval.provenance, "approvals[" + index + "].provenance", issues);
    }
  }
  if (input.sourceMovement?.kind !== "release" ||
      input.destinationMovement?.kind !== "release") {
    addIssue(issues, "inconsistent", "sourceMovement.kind", "Restriction release must use paired release movements.");
  }
  if (issues.length > 0) throw new FundAccountingValidationError(issues);

  const transfer = recordFundMovementPair(
    sourceFund,
    destinationFund,
    input,
    "release",
    "restriction-release",
  );
  return Object.freeze({
    id: input.id,
    terms: cloneAndFreeze(input.terms),
    conditionEvidence: Object.freeze(input.conditionEvidence.map((item) => cloneAndFreeze(item))),
    approvals: Object.freeze(input.approvals.map((item) => cloneAndFreeze(item))),
    transfer,
  });
}

/** Validates a normalized General Ledger control balance against a fund projection. */
export function validateFundGeneralLedgerControlBalance(
  projection: FundBalanceProjection,
  input: FundGeneralLedgerControlBalance,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (projection === null || typeof projection !== "object") {
    return Object.freeze([{ code: "required", path: "projection", message: "Fund balance projection is required." }]);
  }
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "generalLedgerBalance", message: "General Ledger control balance is required." }]);
  }
  if (!isNonEmptyString(projection.fundId, 256) ||
      !isAccountingIdentifier(projection.entityId) ||
      !isAccountingIdentifier(projection.bookId) ||
      !isAccountingIdentifier(projection.accountingBasisId) ||
      !isAccountingIdentifier(projection.controlAccountId)) {
    addIssue(issues, "invalid-value", "projection", "Fund projection identity and accounting scope must be complete and valid.");
  }
  const validProjectionDate =
    typeof projection.asOfDate === "string" && isValidAccountingDate(projection.asOfDate);
  if (!validProjectionDate) {
    addIssue(issues, "invalid-format", "projection.asOfDate", "Fund projection cut-off must be a valid accounting date.");
  }
  if (typeof projection.currencyCode !== "string" || !/^[A-Z]{3}$/.test(projection.currencyCode)) {
    addIssue(issues, "invalid-format", "projection.currencyCode", "Fund projection currency must be a three-letter code.");
  }
  const projectionAmounts = [
    ["openingBalance", projection.openingBalance],
    ["increases", projection.increases],
    ["decreases", projection.decreases],
    ["closingBalance", projection.closingBalance],
  ] as const;
  let validProjectionAmounts = true;
  for (const [path, amount] of projectionAmounts) {
    if (!(amount instanceof MajikMoney)) {
      addIssue(issues, "invalid-value", "projection." + path, "Fund projection amount must be a MajikMoney value.");
      validProjectionAmounts = false;
    } else if (amount.currency.code !== projection.currencyCode) {
      addIssue(issues, "inconsistent", "projection." + path, "Fund projection amounts must share its functional currency.");
      validProjectionAmounts = false;
    } else if (amount.toMinorBigInt() < 0n) {
      addIssue(issues, "out-of-range", "projection." + path, "Fund projection balances and movement totals cannot be negative.");
      validProjectionAmounts = false;
    }
  }
  if (validProjectionAmounts &&
      projection.openingBalance.toMinorBigInt() +
        projection.increases.toMinorBigInt() -
        projection.decreases.toMinorBigInt() !== projection.closingBalance.toMinorBigInt()) {
    addIssue(issues, "inconsistent", "projection.closingBalance", "Fund projection closing balance must equal opening balance plus increases less decreases.");
  }
  if (!Array.isArray(projection.movements) ||
      projection.movements.length > FUND_ACCOUNTING_LIMITS.maxMovementsPerProjection ||
      !Number.isSafeInteger(projection.movementCount) ||
      projection.movementCount !== projection.movements.length) {
    addIssue(issues, "inconsistent", "projection.movements", "Fund projection movement history and movement count must be complete and consistent.");
  }
  if (Array.isArray(projection.movements)) {
    const movementIds = new Set<string>();
    const journalLineIds = new Set<string>();
    let movementIncreasesMinorUnits = 0n;
    let movementDecreasesMinorUnits = 0n;
    for (const [index, movement] of projection.movements.entries()) {
      const movementPath = "projection.movements[" + index + "]";
      if (movement === null || typeof movement !== "object") {
        addIssue(issues, "invalid-value", movementPath, "Fund projection movement must be an object.");
        continue;
      }
      if (!isNonEmptyString(movement.id, 256)) {
        addIssue(issues, "required", movementPath + ".id", "Movement identifier is required.");
      }
      if (movementIds.has(movement.id)) addIssue(issues, "duplicate", movementPath + ".id", "Movement identifiers must be unique.");
      movementIds.add(movement.id);
      if (movement.fundId !== projection.fundId) {
        addIssue(issues, "inconsistent", movementPath + ".fundId", "Movement must belong to the projected fund.");
      }
      if (!["contribution", "funded-expense", "adjustment", "transfer", "release"].includes(movement.kind)) {
        addIssue(issues, "unsupported-value", movementPath + ".kind", "Movement kind is unsupported.");
      }
      if (movement.direction !== "increase" && movement.direction !== "decrease") {
        addIssue(issues, "unsupported-value", movementPath + ".direction", "Movement direction is unsupported.");
      }
      const validMovementDate =
        typeof movement.accountingDate === "string" && isValidAccountingDate(movement.accountingDate);
      if (!validMovementDate || !validProjectionDate ||
          (validMovementDate && validProjectionDate && movement.accountingDate > projection.asOfDate)) {
        addIssue(issues, "out-of-range", movementPath + ".accountingDate", "Movement date must be valid and no later than the projection cut-off.");
      }
      const validMovementAmount = movement.amount instanceof MajikMoney &&
        movement.amount.currency.code === projection.currencyCode &&
        movement.amount.toMinorBigInt() > 0n;
      if (!validMovementAmount) {
        addIssue(issues, "invalid-value", movementPath + ".amount", "Movement amount must be positive MajikMoney in the projection currency.");
      } else if (movement.direction === "increase") {
        movementIncreasesMinorUnits += movement.amount.toMinorBigInt();
      } else if (movement.direction === "decrease") {
        movementDecreasesMinorUnits += movement.amount.toMinorBigInt();
      }
      provenanceIssues(movement.sourceReference, movementPath + ".sourceReference", issues);
      const journalLink = movement.journalLink;
      if (journalLink === null || typeof journalLink !== "object") {
        addIssue(issues, "required", movementPath + ".journalLink", "Posted journal-link evidence is required.");
        continue;
      }
      if (journalLink.domain !== "fund-accounting" ||
          journalLink.entityId !== projection.entityId ||
          journalLink.bookId !== projection.bookId ||
          journalLink.accountingBasisId !== projection.accountingBasisId ||
          journalLink.accountId !== projection.controlAccountId ||
          journalLink.currencyCode !== projection.currencyCode ||
          journalLink.accountingDate !== movement.accountingDate ||
          (journalLink.side !== "debit" && journalLink.side !== "credit")) {
        addIssue(issues, "inconsistent", movementPath + ".journalLink", "Posted journal-link scope must exactly match the fund projection and movement.");
      }
      if (!(journalLink.amount instanceof MajikMoney) ||
          !(movement.amount instanceof MajikMoney) ||
          journalLink.amount.currency.code !== projection.currencyCode ||
          journalLink.amount.toMinorBigInt() !== movement.amount.toMinorBigInt()) {
        addIssue(issues, "inconsistent", movementPath + ".journalLink.amount", "Posted journal amount must exactly match the fund movement.");
      }
      if (journalLink.journal === null || typeof journalLink.journal !== "object") {
        addIssue(issues, "required", movementPath + ".journalLink.journal", "Posted journal identity is required.");
      } else {
        if (!isAccountingIdentifier(journalLink.journal.journalId) ||
            !isAccountingIdentifier(journalLink.journal.journalLineId) ||
            !isAccountingIdentifier(journalLink.journal.postingBatchId)) {
          addIssue(issues, "invalid-value", movementPath + ".journalLink.journal", "Posted journal identity must be valid.");
        }
        const journalLineKey = String(journalLink.journal.journalId) + ":" + String(journalLink.journal.journalLineId);
        if (journalLineIds.has(journalLineKey)) addIssue(issues, "duplicate", movementPath + ".journalLink.journal", "A posted journal line cannot support more than one movement.");
        journalLineIds.add(journalLineKey);
      }
      provenanceIssues(journalLink.provenance, movementPath + ".journalLink.provenance", issues);
      if (journalLink.provenance?.eventId !== movement.sourceReference?.eventId) {
        addIssue(issues, "inconsistent", movementPath + ".journalLink.provenance.eventId", "Journal provenance must identify the same source event as the movement.");
      }
      if (typeof journalLink.postedAt !== "string" || !isValidAccountingInstant(journalLink.postedAt)) {
        addIssue(issues, "invalid-format", movementPath + ".journalLink.postedAt", "Posted timestamp must include a valid timezone.");
      }
      if (journalLink.postedBy === null || typeof journalLink.postedBy !== "object") {
        addIssue(issues, "required", movementPath + ".journalLink.postedBy", "Posting actor is required.");
      } else if (!isNonEmptyString(journalLink.postedBy.id, 128) ||
          !["user", "system", "service", "integration"].includes(journalLink.postedBy.kind)) {
        addIssue(issues, "invalid-value", movementPath + ".journalLink.postedBy", "Posting actor identity and kind must be valid.");
      }
      if (!isNonEmptyString(journalLink.journalRequestFingerprint, 512)) {
        addIssue(issues, "required", movementPath + ".journalLink.journalRequestFingerprint", "Journal request fingerprint is required.");
      }
    }
    if (projection.increases instanceof MajikMoney &&
        projection.increases.currency.code === projection.currencyCode &&
        projection.increases.toMinorBigInt() !== movementIncreasesMinorUnits) {
      addIssue(issues, "inconsistent", "projection.increases", "Projection increases must exactly equal the sum of its included increase movements.");
    }
    if (projection.decreases instanceof MajikMoney &&
        projection.decreases.currency.code === projection.currencyCode &&
        projection.decreases.toMinorBigInt() !== movementDecreasesMinorUnits) {
      addIssue(issues, "inconsistent", "projection.decreases", "Projection decreases must exactly equal the sum of its included decrease movements.");
    }
  }
  if (input.fundId !== projection.fundId ||
      input.entityId !== projection.entityId ||
      input.bookId !== projection.bookId ||
      input.accountingBasisId !== projection.accountingBasisId ||
      input.controlAccountId !== projection.controlAccountId ||
      input.currencyCode !== projection.currencyCode ||
      input.asOfDate !== projection.asOfDate) {
    addIssue(issues, "inconsistent", "generalLedgerBalance", "General Ledger balance must match the exact fund entity, book, basis, control account, currency and as-of date.");
  }
  if (!(input.fundBalanceEquivalent instanceof MajikMoney) ||
      input.fundBalanceEquivalent.currency.code !== projection.currencyCode ||
      input.fundBalanceEquivalent.toMinorBigInt() < 0n) {
    addIssue(issues, "invalid-value", "fundBalanceEquivalent", "A non-negative MajikMoney fund-equivalent balance in the projection currency is required.");
  }
  if (!Number.isSafeInteger(input.ledgerRevision) || input.ledgerRevision < 1) {
    addIssue(issues, "out-of-range", "ledgerRevision", "General Ledger revision must be a positive safe integer.");
  }
  provenanceIssues(input.provenance, "provenance", issues);
  return Object.freeze(issues.map((item) => Object.freeze({ ...item })));
}

/**
 * Compares a fund projection with a caller-verified General Ledger balance.
 * The caller must normalize the account's natural debit/credit side to a positive
 * fund-equivalent amount; no accounting-side sign or journal treatment is inferred.
 */
export function reconcileFundBalanceToGeneralLedger(
  projection: FundBalanceProjection,
  input: FundGeneralLedgerControlBalance,
): FundGeneralLedgerReconciliation {
  const issues = validateFundGeneralLedgerControlBalance(projection, input);
  if (issues.length > 0) throw new FundAccountingValidationError(issues);
  const varianceMinorUnits = input.fundBalanceEquivalent.toMinorBigInt() - projection.closingBalance.toMinorBigInt();
  const variance = MajikMoney.fromMinor(varianceMinorUnits.toString(), projection.currencyCode);
  Object.freeze(variance);
  return Object.freeze({
    status: varianceMinorUnits === 0n ? "matched" : "out-of-balance",
    fundProjection: snapshotFundProjection(projection),
    generalLedgerBalance: Object.freeze({
      ...input,
      fundBalanceEquivalent: cloneMoney(input.fundBalanceEquivalent),
      provenance: cloneAndFreeze(input.provenance),
    }),
    variance,
  });
}

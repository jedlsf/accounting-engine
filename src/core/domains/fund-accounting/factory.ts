import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate, isValidAccountingInstant } from "../common/validation.js";
import type { AccountingDate, AccountingValidationIssue } from "../common/types.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { FundAccountingValidationError } from "./errors.js";
import { FUND_ACCOUNTING_LIMITS } from "./types.js";
import type { FundBalanceProjection, FundDefinition, FundMovement } from "./types.js";

const MAX_MOVEMENTS = FUND_ACCOUNTING_LIMITS.maxMovementsPerProjection;
const VALID_RESTRICTIONS = ["unrestricted", "donor-restricted", "statutory-restricted", "board-designated"] as const;
const VALID_MOVEMENT_KINDS = ["contribution", "funded-expense", "adjustment", "transfer", "release"] as const;
const VALID_DIRECTIONS = ["increase", "decrease"] as const;

function issue(issues: AccountingValidationIssue[], code: AccountingValidationIssue["code"], path: string, message: string): void {
  issues.push({ code, path, message });
}

function cloneMoney(amount: MajikMoney): MajikMoney {
  return cloneSubledgerMoney(amount);
}

function validateProvenanceRecord(provenance: SubledgerProvenance, path: string, issues: AccountingValidationIssue[]): void {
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

function validatePolicyAtDate(
  fund: Pick<FundDefinition, "entityId" | "bookId" | "accountingBasisId" | "policy">,
  asOfDate: AccountingDate,
  issues: AccountingValidationIssue[],
): void {
  const policy = fund.policy;
  if (policy === null || typeof policy !== "object") {
    issue(issues, "required", "policy", "An approved fund-accounting policy is required.");
    return;
  }
  if (
    policy.subjectCode !== "fund-accounting" ||
    policy.entityId !== fund.entityId ||
    policy.bookId !== fund.bookId ||
    policy.accountingBasisId !== fund.accountingBasisId
  ) {
    issue(issues, "inconsistent", "policy", "Fund policy must match the exact entity, book, basis and subject.");
    return;
  }
  try {
    resolveAccountingPolicyReference([policy], {
      entityId: fund.entityId,
      bookId: fund.bookId,
      accountingBasisId: fund.accountingBasisId,
      kind: policy.kind,
      subjectCode: "fund-accounting",
      asOfDate,
    });
  } catch {
    issue(issues, "inconsistent", "policy", "Fund policy must be approved and effective on the relevant accounting date.");
  }
}

/** Returns deterministic validation findings for a fund definition without throwing. */
export function validateFundDefinition(input: FundDefinition): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    return Object.freeze([{ code: "required", path: "fund", message: "Fund definition must be an object." }]);
  }
  if (!isNonEmptyString(input.id, FUND_ACCOUNTING_LIMITS.maxIdentifierLength)) issue(issues, "required", "id", "Fund identifier is required and must be at most 256 characters.");
  if (!isAccountingIdentifier(input.entityId)) issue(issues, "invalid-value", "entityId", "A valid accounting entity identifier is required.");
  if (!isAccountingIdentifier(input.bookId)) issue(issues, "invalid-value", "bookId", "A valid ledger book identifier is required.");
  if (!isAccountingIdentifier(input.accountingBasisId)) issue(issues, "invalid-value", "accountingBasisId", "A valid accounting basis identifier is required.");
  if (!isAccountingIdentifier(input.controlAccountId)) issue(issues, "invalid-value", "controlAccountId", "A valid control-account identifier is required.");
  if (!VALID_RESTRICTIONS.includes(input.restriction)) issue(issues, "unsupported-value", "restriction", "Fund restriction classification is not supported.");
  if (!(input.openingBalance instanceof MajikMoney)) {
    issue(issues, "invalid-value", "openingBalance", "Opening balance must be a MajikMoney instance.");
  } else if (input.openingBalance.toMinorBigInt() < 0n) {
    issue(issues, "out-of-range", "openingBalance", "Opening balance cannot be negative.");
  }
  if (!isValidAccountingDate(input.openingBalanceAsOfDate)) {
    issue(issues, "invalid-format", "openingBalanceAsOfDate", "Opening-balance date must be a valid accounting date.");
  }
  if (input.restriction !== "unrestricted" &&
      !isNonEmptyString(input.restrictionReference ?? "", FUND_ACCOUNTING_LIMITS.maxRestrictionReferenceLength)) {
    issue(issues, "required", "restrictionReference", "Restricted funds require a source or designation reference.");
  }
  if (isValidAccountingDate(input.openingBalanceAsOfDate)) {
    validatePolicyAtDate(input, input.openingBalanceAsOfDate, issues);
  } else if (input.policy === null || typeof input.policy !== "object") {
    issue(issues, "required", "policy", "An approved fund-accounting policy is required.");
  }
  validateProvenanceRecord(input.provenance, "provenance", issues);
  return Object.freeze(issues.map((finding) => Object.freeze({ ...finding })));
}

/** Creates a detached immutable fund definition after validating scope, policy and provenance. */
export function createFundDefinition(input: FundDefinition): FundDefinition {
  const issues = validateFundDefinition(input);
  if (issues.length > 0) throw new FundAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    openingBalance: cloneMoney(input.openingBalance),
    policy: cloneAndFreeze(input.policy),
    provenance: cloneAndFreeze(input.provenance),
  });
}

function validateJournalLink(link: SubledgerJournalLink, fund: FundDefinition, movement: FundMovement, issues: AccountingValidationIssue[]): void {
  if (link === null || typeof link !== "object") {
    issue(issues, "required", "journalLink", "Posted journal-link evidence is required.");
    return;
  }
  const journal = link.journal;
  const provenance = link.provenance;
  const actor = link.postedBy;
  if (
    journal === null || typeof journal !== "object" ||
    provenance === null || typeof provenance !== "object" ||
    actor === null || typeof actor !== "object"
  ) {
    issue(issues, "invalid-value", "journalLink", "Journal identity, provenance and posting actor are required.");
    return;
  }
  const movementEventId = movement.sourceReference !== null && typeof movement.sourceReference === "object"
    ? movement.sourceReference.eventId
    : "";
  if (
    link.domain !== "fund-accounting" ||
    link.entityId !== fund.entityId ||
    link.bookId !== fund.bookId ||
    link.accountingBasisId !== fund.accountingBasisId ||
    link.accountId !== fund.controlAccountId ||
    link.currencyCode !== fund.openingBalance.currency.code ||
    link.accountingDate !== movement.accountingDate ||
    (link.side !== "debit" && link.side !== "credit") ||
    provenance.eventId !== movementEventId ||
    !isNonEmptyString(link.journalRequestFingerprint, 2_000) ||
    !isAccountingIdentifier(journal.journalId) ||
    !isAccountingIdentifier(journal.journalLineId) ||
    !isAccountingIdentifier(journal.postingBatchId) ||
    !isValidAccountingInstant(link.postedAt) ||
    !isNonEmptyString(actor.id, 128) ||
    !["user", "system", "service", "integration"].includes(actor.kind)
  ) {
    issue(issues, "inconsistent", "journalLink", "Journal link must match fund scope, control account, date, source event and posted identity.");
  }
  if (
    !(link.amount instanceof MajikMoney) ||
    !(movement.amount instanceof MajikMoney) ||
    link.amount.currency.code !== fund.openingBalance.currency.code ||
    link.amount.toMinorBigInt() !== movement.amount.toMinorBigInt()
  ) {
    issue(issues, "inconsistent", "journalLink.amount", "Posted control-account amount must exactly match the positive fund movement.");
  }
  validateProvenanceRecord(provenance, "journalLink.provenance", issues);
}

function validateFundMovementInternal(fund: FundDefinition, movement: FundMovement): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (movement === null || typeof movement !== "object") {
    return Object.freeze([{ code: "required", path: "movement", message: "Fund movement must be an object." }]);
  }
  if (!isNonEmptyString(movement.id, FUND_ACCOUNTING_LIMITS.maxIdentifierLength)) issue(issues, "required", "id", "Movement identifier is required and must be at most 256 characters.");
  if (movement.fundId !== fund.id) issue(issues, "inconsistent", "fundId", "Movement must reference the selected fund.");
  if (!VALID_MOVEMENT_KINDS.includes(movement.kind)) issue(issues, "unsupported-value", "kind", "Fund movement kind is not supported.");
  if (!VALID_DIRECTIONS.includes(movement.direction)) issue(issues, "unsupported-value", "direction", "Fund movement direction must be increase or decrease.");
  if (!(movement.amount instanceof MajikMoney)) {
    issue(issues, "invalid-value", "amount", "Movement amount must be a MajikMoney instance.");
  } else if (movement.amount.toMinorBigInt() <= 0n) {
    issue(issues, "out-of-range", "amount", "Fund movement amount must be positive.");
  } else if (movement.amount.currency.code !== fund.openingBalance.currency.code) {
    issue(issues, "inconsistent", "amount", "Movement currency must match the fund's functional currency.");
  }
  if (!isValidAccountingDate(movement.accountingDate)) {
    issue(issues, "invalid-format", "accountingDate", "Movement accounting date must be valid.");
  } else if (movement.accountingDate < fund.openingBalanceAsOfDate) {
    issue(issues, "out-of-range", "accountingDate", "Movement cannot predate the fund's opening balance.");
  } else {
    validatePolicyAtDate(fund, movement.accountingDate, issues);
  }
  validateProvenanceRecord(movement.sourceReference, "sourceReference", issues);
  validateJournalLink(movement.journalLink, fund, movement, issues);
  return Object.freeze(issues.map((finding) => Object.freeze({ ...finding })));
}

/** Returns deterministic validation findings for a posted fund movement without throwing. */
export function validateFundMovement(fund: FundDefinition, movement: FundMovement): readonly AccountingValidationIssue[] {
  if (fund === null || typeof fund !== "object") {
    return Object.freeze([{ code: "required", path: "fund", message: "A fund definition is required." }]);
  }
  const fundIssues = validateFundDefinition(fund);
  if (fundIssues.length > 0) return fundIssues;
  return validateFundMovementInternal(fund, movement);
}

/** Creates a detached immutable posted fund movement after exact journal and source validation. */
export function createFundMovement(fund: FundDefinition, input: FundMovement): FundMovement {
  const issues = validateFundMovement(fund, input);
  if (issues.length > 0) throw new FundAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    amount: cloneMoney(input.amount),
    journalLink: Object.freeze({
      ...input.journalLink,
      amount: cloneMoney(input.journalLink.amount),
      journal: Object.freeze({ ...input.journalLink.journal }),
      provenance: cloneAndFreeze(input.journalLink.provenance),
      postedBy: Object.freeze({ ...input.journalLink.postedBy }),
    }),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

/** Projects an exact, immutable fund balance from already-posted, source-linked movements. */
export function projectFundBalance(
  fund: FundDefinition,
  movements: readonly FundMovement[],
  asOfDate: AccountingDate,
): FundBalanceProjection {
  if (fund === null || typeof fund !== "object") {
    throw new FundAccountingValidationError([{ code: "required", path: "fund", message: "Fund definition must be an object." }]);
  }
  const issues: AccountingValidationIssue[] = [];
  if (!isValidAccountingDate(asOfDate)) {
    issue(issues, "invalid-format", "asOfDate", "Projection date must be a valid accounting date.");
  } else if (asOfDate < fund.openingBalanceAsOfDate) {
    issue(issues, "out-of-range", "asOfDate", "Projection date cannot precede the fund opening-balance date.");
  } else {
    validatePolicyAtDate(fund, asOfDate, issues);
  }
  issues.push(...validateFundDefinition(fund));
  if (!Array.isArray(movements)) {
    issue(issues, "invalid-value", "movements", "Fund movements must be an array.");
  } else if (movements.length > MAX_MOVEMENTS) {
    issue(issues, "resource-limit", "movements", "Fund movement history exceeds the configured limit.");
  }
  if (issues.length > 0) throw new FundAccountingValidationError(issues);

  const movementIds = new Set<string>();
  const journalLineIds = new Set<string>();
  const included: FundMovement[] = [];
  let increasesMinorUnits = 0n;
  let decreasesMinorUnits = 0n;

  for (const [index, movement] of movements.entries()) {
    const movementIssues = validateFundMovementInternal(fund, movement);
    for (const finding of movementIssues) issues.push({ ...finding, path: "movements[" + index + "]." + finding.path });
    if (movement === null || typeof movement !== "object") continue;
    if (movementIds.has(movement.id)) issue(issues, "duplicate", "movements[" + index + "].id", "Fund movement identifiers must be unique.");
    else movementIds.add(movement.id);

    const journal = movement.journalLink?.journal;
    if (journal !== null && typeof journal === "object") {
      const journalLineKey = String(journal.journalId) + ":" + String(journal.journalLineId);
      if (journalLineIds.has(journalLineKey)) issue(issues, "duplicate", "movements[" + index + "].journalLink", "A posted journal line cannot support more than one fund movement.");
      else journalLineIds.add(journalLineKey);
    }
    if (
      movementIssues.length === 0 &&
      isValidAccountingDate(movement.accountingDate) &&
      movement.accountingDate <= asOfDate
    ) {
      if (movement.direction === "increase") increasesMinorUnits += movement.amount.toMinorBigInt();
      else if (movement.direction === "decrease") decreasesMinorUnits += movement.amount.toMinorBigInt();
      included.push(movement);
    }
  }

  if (issues.length > 0) throw new FundAccountingValidationError(issues);
  const closingMinorUnits = fund.openingBalance.toMinorBigInt() + increasesMinorUnits - decreasesMinorUnits;
  if (closingMinorUnits < 0n) {
    throw new FundAccountingValidationError([{
      code: "out-of-range",
      path: "closingBalance",
      message: "Fund balance cannot fall below zero.",
    }]);
  }

  const currencyCode = fund.openingBalance.currency.code;
  const amount = (minorUnits: bigint): MajikMoney => cloneMoney(MajikMoney.fromMinor(minorUnits.toString(), currencyCode));
  const frozenMovements = Object.freeze(included.map((movement) => createFundMovement(fund, movement)));
  return Object.freeze({
    fundId: fund.id,
    entityId: fund.entityId,
    bookId: fund.bookId,
    accountingBasisId: fund.accountingBasisId,
    controlAccountId: fund.controlAccountId,
    currencyCode,
    asOfDate,
    openingBalance: cloneMoney(fund.openingBalance),
    increases: amount(increasesMinorUnits),
    decreases: amount(decreasesMinorUnits),
    closingBalance: amount(closingMinorUnits),
    movements: frozenMovements,
    movementCount: frozenMovements.length,
  });
}

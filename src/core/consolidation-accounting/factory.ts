import { MajikMoney } from "@thezelijah/majik-money";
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
import { convertForeignCurrencyAmount } from "../foreign-currency-accounting/factory.js";
import type { ForeignCurrencyExchangeRateQuote } from "../foreign-currency-accounting/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { ConsolidationAccountingValidationError } from "./errors.js";
import { CONSOLIDATION_ACCOUNTING_LIMITS } from "./types.js";
import type {
  ConsolidatedBalanceProjection,
  ConsolidationBalanceComponent,
  ConsolidationBalanceComponentSet,
  ConsolidationBalanceComponentSetInput,
  ConsolidationEliminationEvidence,
  ConsolidationScopeInput,
  ConsolidationScopeSnapshot,
} from "./types.js";

const SUBJECT_CODE = "consolidation-accounting";
const MAX_TOTAL_COMPONENTS = CONSOLIDATION_ACCOUNTING_LIMITS.maxTotalComponents;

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

function validateScopeFields(input: ConsolidationScopeInput | ConsolidationScopeSnapshot): AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    issue(issues, "required", "scope", "A consolidation scope object is required.");
    return issues;
  }
  if (!isNonEmptyString(input.id, CONSOLIDATION_ACCOUNTING_LIMITS.maxIdentifierLength)) {
    issue(issues, "required", "id", "A bounded consolidation-scope identifier is required.");
  }
  if (!isAccountingIdentifier(input.parentEntityId)) issue(issues, "invalid-format", "parentEntityId", "Parent entity identifier is malformed.");
  if (!isAccountingIdentifier(input.consolidationBookId)) issue(issues, "invalid-format", "consolidationBookId", "Consolidation book identifier is malformed.");
  if (!isAccountingIdentifier(input.consolidationBasisId)) issue(issues, "invalid-format", "consolidationBasisId", "Consolidation basis identifier is malformed.");
  if (!isSupportedCurrencyCode(input.reportingCurrencyCode)) issue(issues, "invalid-format", "reportingCurrencyCode", "Reporting currency must be a supported three-letter code.");
  if (!isValidAccountingDate(input.periodStartDateInclusive)) issue(issues, "invalid-format", "periodStartDateInclusive", "Period start must be a valid accounting date.");
  if (!isValidAccountingDate(input.periodEndDateExclusive)) issue(issues, "invalid-format", "periodEndDateExclusive", "Period end must be a valid accounting date.");
  if (!isValidAccountingDate(input.asOfDate)) issue(issues, "invalid-format", "asOfDate", "Consolidation cut-off must be a valid accounting date.");
  if (
    isValidAccountingDate(input.periodStartDateInclusive) &&
    isValidAccountingDate(input.periodEndDateExclusive) &&
    isValidAccountingDate(input.asOfDate) &&
    (input.periodStartDateInclusive >= input.periodEndDateExclusive ||
      input.asOfDate < input.periodStartDateInclusive ||
      input.asOfDate >= input.periodEndDateExclusive)
  ) {
    issue(issues, "inconsistent", "asOfDate", "The cut-off must fall inside the selected half-open reporting period.");
  }
  if (!Array.isArray(input.entities) || input.entities.length === 0 || input.entities.length > CONSOLIDATION_ACCOUNTING_LIMITS.maxEntities) {
    issue(issues, "invalid-value", "entities", "A non-empty, bounded consolidation membership list is required.");
  } else {
    const seen = new Set<string>();
    let parentMembershipCount = 0;
    for (const [index, member] of input.entities.entries()) {
      const path = `entities[${index}]`;
      if (member === null || typeof member !== "object") {
        issue(issues, "invalid-value", path, "Membership must be an object.");
        continue;
      }
      if (!isAccountingIdentifier(member.entityId)) issue(issues, "invalid-format", path + ".entityId", "Entity identifier is malformed.");
      if (!isAccountingIdentifier(member.bookId)) issue(issues, "invalid-format", path + ".bookId", "Ledger-book identifier is malformed.");
      if (!isAccountingIdentifier(member.accountingBasisId)) issue(issues, "invalid-format", path + ".accountingBasisId", "Accounting-basis identifier is malformed.");
      if (isAccountingIdentifier(member.accountingBasisId) && member.accountingBasisId !== input.consolidationBasisId) {
        issue(issues, "inconsistent", path + ".accountingBasisId", "Every member must use the consolidation accounting basis; basis conversion is outside this module.");
      }
      if (seen.has(member.entityId)) issue(issues, "duplicate", path + ".entityId", "Each legal entity may appear only once in a scope snapshot.");
      seen.add(member.entityId);
      if (member.entityId === input.parentEntityId) {
        parentMembershipCount += 1;
        if (
          member.bookId !== input.consolidationBookId ||
          member.accountingBasisId !== input.consolidationBasisId ||
          member.method !== "full" ||
          member.ownershipPercentageBasisPoints !== 10_000
        ) {
          issue(issues, "inconsistent", path, "The parent must use the consolidation book/basis, full method and 100% scope share.");
        }
      }
      if (member.method !== "full" && member.method !== "proportionate" && member.method !== "equity") {
        issue(issues, "unsupported-value", path + ".method", "Consolidation method is unsupported.");
      }
      if (
        !Number.isSafeInteger(member.ownershipPercentageBasisPoints) ||
        member.ownershipPercentageBasisPoints <= 0 ||
        member.ownershipPercentageBasisPoints > 10_000
      ) {
        issue(issues, "invalid-value", path + ".ownershipPercentageBasisPoints", "Ownership percentage must be between 1 and 10,000 basis points.");
      }
      if (!isValidAccountingDate(member.effectiveFrom)) issue(issues, "invalid-format", path + ".effectiveFrom", "Membership effective-from date must be valid.");
      if (
        member.effectiveToExclusive !== undefined &&
        (!isValidAccountingDate(member.effectiveToExclusive) || member.effectiveToExclusive <= member.effectiveFrom)
      ) {
        issue(issues, "inconsistent", path + ".effectiveToExclusive", "Exclusive effective-to date must follow effective-from.");
      }
      if (
        isValidAccountingDate(input.asOfDate) &&
        isValidAccountingDate(member.effectiveFrom) &&
        (member.effectiveFrom > input.asOfDate ||
          (member.effectiveToExclusive !== undefined && member.effectiveToExclusive <= input.asOfDate))
      ) {
        issue(issues, "inconsistent", path, "Membership must be effective at the consolidation cut-off.");
      }
      validateProvenanceRecord(member.sourceReference, path + ".sourceReference", issues);
    }
    if (parentMembershipCount !== 1) issue(issues, "inconsistent", "parentEntityId", "The parent entity must occur exactly once in the membership list.");
  }
  if (input.policy === null || typeof input.policy !== "object") {
    issue(issues, "required", "policy", "An approved consolidation accounting policy is required.");
  } else if (
    input.policy.subjectCode !== SUBJECT_CODE ||
    input.policy.entityId !== input.parentEntityId ||
    input.policy.bookId !== input.consolidationBookId ||
    input.policy.accountingBasisId !== input.consolidationBasisId
  ) {
    issue(issues, "inconsistent", "policy", "Consolidation policy must match the parent, consolidation book/basis and consolidation-accounting subject.");
  } else {
    try {
      resolveAccountingPolicyReference([input.policy], {
        entityId: input.parentEntityId,
        bookId: input.consolidationBookId,
        accountingBasisId: input.consolidationBasisId,
        kind: input.policy.kind,
        subjectCode: SUBJECT_CODE,
        asOfDate: input.asOfDate as AccountingDate,
      });
    } catch {
      issue(issues, "inconsistent", "policy", "Consolidation policy must be approved and effective at the consolidation cut-off.");
    }
  }
  validateProvenanceRecord(input.provenance, "provenance", issues);
  if ("version" in input && !isPositiveSafeInteger(input.version)) issue(issues, "invalid-value", "version", "Scope version must be a positive safe integer.");
  return issues;
}

/** Validates a proposed consolidation perimeter and its exact approved policy scope. */
export function validateConsolidationScopeInput(input: ConsolidationScopeInput): readonly AccountingValidationIssue[] {
  return Object.freeze(validateScopeFields(input));
}

/** Validates an immutable consolidation-scope snapshot. */
export function validateConsolidationScopeSnapshot(input: ConsolidationScopeSnapshot): readonly AccountingValidationIssue[] {
  return Object.freeze(validateScopeFields(input));
}

/** Creates a detached immutable scope snapshot from caller-resolved legal/control determinations. */
export function createConsolidationScopeSnapshot(input: ConsolidationScopeInput): ConsolidationScopeSnapshot {
  const issues = validateConsolidationScopeInput(input);
  if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
  return cloneAndFreeze({ ...input, version: 1 });
}

function validateScopeForUse(scope: ConsolidationScopeSnapshot): AccountingValidationIssue[] {
  return validateScopeFields(scope);
}

function findMember(
  scope: ConsolidationScopeSnapshot,
  entityId: string,
  bookId: string,
  accountingBasisId: string,
): ConsolidationScopeSnapshot["entities"][number] | undefined {
  return scope.entities.find((member) =>
    member.entityId === entityId &&
    member.bookId === bookId &&
    member.accountingBasisId === accountingBasisId
  );
}

function validateComponent(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponent,
  path: string,
): AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    issue(issues, "required", path, "Consolidation component must be an object.");
    return issues;
  }
  const member = findMember(scope, input.entityId, input.sourceBookId, input.sourceBasisId);
  if (!isNonEmptyString(input.id, CONSOLIDATION_ACCOUNTING_LIMITS.maxIdentifierLength)) issue(issues, "required", path + ".id", "Component identifier is required and bounded.");
  if (!isAccountingIdentifier(input.entityId)) issue(issues, "invalid-format", path + ".entityId", "Component entity identifier is malformed.");
  if (!isAccountingIdentifier(input.sourceBookId)) issue(issues, "invalid-format", path + ".sourceBookId", "Source book identifier is malformed.");
  if (!isAccountingIdentifier(input.sourceBasisId)) issue(issues, "invalid-format", path + ".sourceBasisId", "Source basis identifier is malformed.");
  if (!isAccountingIdentifier(input.sourceAccountId)) issue(issues, "invalid-format", path + ".sourceAccountId", "Source account identifier is malformed.");
  if (!isAccountingIdentifier(input.consolidationAccountId)) issue(issues, "invalid-format", path + ".consolidationAccountId", "Consolidation account identifier is malformed.");
  if (member === undefined) issue(issues, "inconsistent", path, "Component must match an effective entity/book/basis membership in the scope.");
  if (input.scopeMethodApplied !== true) issue(issues, "inconsistent", path + ".scopeMethodApplied", "The selected consolidation method must already have been applied by the caller.");
  if (!(input.sourceBalance instanceof MajikMoney)) {
    issue(issues, "invalid-value", path + ".sourceBalance", "Source balance must be MajikMoney.");
  }
  if (!(input.translatedBalance instanceof MajikMoney)) {
    issue(issues, "invalid-value", path + ".translatedBalance", "Translated balance must be MajikMoney.");
  }
  if (input.sourceBalance instanceof MajikMoney && input.translatedBalance instanceof MajikMoney) {
    if (input.translatedBalance.currency.code !== scope.reportingCurrencyCode) {
      issue(issues, "inconsistent", path + ".translatedBalance", "Translated balance must use the consolidation reporting currency.");
    }
    if (input.sourceBalance.currency.code === scope.reportingCurrencyCode) {
      if (input.translation !== undefined) {
        issue(issues, "inconsistent", path + ".translation", "Same-currency components must not include an FX conversion.");
      }
      if (input.translatedBalance.toMinorBigInt() !== input.sourceBalance.toMinorBigInt()) {
        issue(issues, "inconsistent", path + ".translatedBalance", "Same-currency component balance must be unchanged by translation.");
      }
    } else if (
      input.translation === undefined ||
      input.translation === null ||
      typeof input.translation !== "object"
    ) {
      issue(issues, "required", path + ".translation", "Cross-currency components require exact closing-rate quote and rounding evidence.");
    } else if (member !== undefined) {
      const quote = input.translation.quote as ForeignCurrencyExchangeRateQuote | null | undefined;
      const quotePolicy = quote !== null && typeof quote === "object" ? quote.policy : undefined;
      if (
        quote === null || typeof quote !== "object" ||
        quotePolicy === null || typeof quotePolicy !== "object" ||
        quote.sourceCurrencyCode !== input.sourceBalance.currency.code ||
        quote.targetCurrencyCode !== scope.reportingCurrencyCode ||
        quote.kind !== "closing" ||
        quote.rateDate !== scope.asOfDate ||
        quotePolicy.entityId !== member.entityId ||
        quotePolicy.bookId !== member.bookId ||
        quotePolicy.accountingBasisId !== member.accountingBasisId ||
        quotePolicy.subjectCode !== "foreign-currency-accounting" ||
        input.translation.conversionDate !== scope.asOfDate
      ) {
        issue(issues, "inconsistent", path + ".translation", "FX evidence must be a closing quote dated at the consolidation cut-off, with direction and source policy scope matching the component.");
      } else {
        try {
          const sourceMinor = input.sourceBalance.toMinorBigInt();
          const absoluteMinor = sourceMinor < 0n ? -sourceMinor : sourceMinor;
          const magnitude = MajikMoney.fromMinor(absoluteMinor.toString(), input.sourceBalance.currency.code);
          const conversion = convertForeignCurrencyAmount(magnitude, quote, input.translation.roundingMode, input.translation.conversionDate);
          const translatedSigned = sourceMinor < 0n
            ? -conversion.targetAmount.toMinorBigInt()
            : conversion.targetAmount.toMinorBigInt();
          if (translatedSigned !== input.translatedBalance.toMinorBigInt()) {
            issue(issues, "inconsistent", path + ".translatedBalance", "Translated balance does not match the exact closing FX quote and selected rounding mode.");
          }
        } catch {
          issue(issues, "inconsistent", path + ".translation", "FX quote, policy, effective date or conversion evidence is invalid.");
        }
      }
    }
  }
  validateProvenanceRecord(input.methodApplicationReference, path + ".methodApplicationReference", issues);
  validateProvenanceRecord(input.sourceReference, path + ".sourceReference", issues);
  return issues;
}

/** Validates one balance component against the exact scope and source membership. */
export function validateConsolidationBalanceComponent(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponent,
): readonly AccountingValidationIssue[] {
  const scopeIssues = validateScopeForUse(scope);
  if (scopeIssues.length > 0) return Object.freeze(scopeIssues);
  return Object.freeze(validateComponent(scope, input, "component"));
}

/** Creates a detached immutable component after checking method and FX evidence. */
export function createConsolidationBalanceComponent(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponent,
): ConsolidationBalanceComponent {
  const issues = validateConsolidationBalanceComponent(scope, input);
  if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
  const translation = input.translation === undefined
    ? undefined
    : cloneAndFreeze(input.translation);
  return Object.freeze({
    ...input,
    sourceBalance: cloneMoney(input.sourceBalance),
    translatedBalance: cloneMoney(input.translatedBalance),
    methodApplicationReference: cloneAndFreeze(input.methodApplicationReference),
    ...(translation === undefined ? {} : { translation }),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

function validateComponentSet(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponentSetInput,
  path: string,
): AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    issue(issues, "required", path, "A complete consolidation component set is required.");
    return issues;
  }
  if (!isNonEmptyString(input.id, CONSOLIDATION_ACCOUNTING_LIMITS.maxIdentifierLength)) issue(issues, "required", path + ".id", "Component-set identifier is required and bounded.");
  const member = findMember(scope, input.entityId, input.bookId, input.accountingBasisId);
  if (member === undefined) issue(issues, "inconsistent", path, "Component set must match one exact in-scope entity/book/basis membership.");
  if (input.asOfDate !== scope.asOfDate) issue(issues, "inconsistent", path + ".asOfDate", "Every entity component set must use the exact consolidation cut-off date.");
  if (input.complete !== true) issue(issues, "inconsistent", path + ".complete", "Only caller-attested complete source snapshots can be projected.");
  if (!isPositiveSafeInteger(input.version)) issue(issues, "invalid-value", path + ".version", "Source component-set version must be positive.");
  if (!Array.isArray(input.components) || input.components.length > CONSOLIDATION_ACCOUNTING_LIMITS.maxComponentsPerEntity) {
    issue(issues, "invalid-value", path + ".components", "Component list must be an array within the per-entity limit.");
  } else {
    const ids = new Set<string>();
    for (const [index, component] of input.components.entries()) {
      if (component !== null && typeof component === "object") {
        if (ids.has(component.id)) issue(issues, "duplicate", path + ".components[" + index + "].id", "Component IDs must be unique within the source set.");
        ids.add(component.id);
      }
      issues.push(...validateComponent(scope, component, path + ".components[" + index + "]"));
      if (component !== null && typeof component === "object" &&
          (component.entityId !== input.entityId || component.sourceBookId !== input.bookId || component.sourceBasisId !== input.accountingBasisId)) {
        issue(issues, "inconsistent", path + ".components[" + index + "]", "Component entity/book/basis must match its containing source set.");
      }
    }
  }
  validateProvenanceRecord(input.sourceReference, path + ".sourceReference", issues);
  return issues;
}

/** Validates one caller-attested complete source-book balance set. */
export function validateConsolidationBalanceComponentSet(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponentSetInput,
): readonly AccountingValidationIssue[] {
  const scopeIssues = validateScopeForUse(scope);
  if (scopeIssues.length > 0) return Object.freeze(scopeIssues);
  return Object.freeze(validateComponentSet(scope, input, "componentSet"));
}

/** Creates a detached immutable source component set. */
export function createConsolidationBalanceComponentSet(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationBalanceComponentSetInput,
): ConsolidationBalanceComponentSet {
  const issues = validateConsolidationBalanceComponentSet(scope, input);
  if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
  return Object.freeze({
    ...input,
    components: Object.freeze(input.components.map((component) => createConsolidationBalanceComponent(scope, component))),
    sourceReference: cloneAndFreeze(input.sourceReference),
  });
}

function validateElimination(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationEliminationEvidence,
  path: string,
): AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object") {
    issue(issues, "required", path, "Elimination evidence must be an object.");
    return issues;
  }
  if (!isNonEmptyString(input.id, CONSOLIDATION_ACCOUNTING_LIMITS.maxIdentifierLength)) issue(issues, "required", path + ".id", "Elimination identifier is required and bounded.");
  if (!["investment", "intercompany", "unrealized-profit", "other"].includes(input.kind)) issue(issues, "unsupported-value", path + ".kind", "Elimination kind is unsupported.");
  if (!isAccountingIdentifier(input.consolidationAccountId)) issue(issues, "invalid-format", path + ".consolidationAccountId", "Consolidation account identifier is malformed.");
  if (input.side !== "debit" && input.side !== "credit") issue(issues, "unsupported-value", path + ".side", "Elimination side must be debit or credit.");
  if (!isValidAccountingDate(input.accountingDate) ||
      input.accountingDate < scope.periodStartDateInclusive ||
      input.accountingDate >= scope.periodEndDateExclusive ||
      input.accountingDate > scope.asOfDate) {
    issue(issues, "inconsistent", path + ".accountingDate", "Elimination date must fall inside the reporting period and not follow the consolidation cut-off.");
  }
  if (!(input.amount instanceof MajikMoney) || input.amount.toMinorBigInt() <= 0n || input.amount.currency.code !== scope.reportingCurrencyCode) {
    issue(issues, "invalid-value", path + ".amount", "Elimination amount must be a positive MajikMoney magnitude in the reporting currency.");
  }
  if (!Array.isArray(input.sourceEntityIds) || input.sourceEntityIds.length < 2) {
    issue(issues, "invalid-value", path + ".sourceEntityIds", "Elimination must identify at least two source entities.");
  } else {
    const seen = new Set<string>();
    for (const entityId of input.sourceEntityIds) {
      if (seen.has(entityId)) issue(issues, "duplicate", path + ".sourceEntityIds", "Source entities must be unique.");
      seen.add(entityId);
      const sourceMember = scope.entities.find((member) => member.entityId === entityId);
      if (sourceMember === undefined) {
        issue(issues, "inconsistent", path + ".sourceEntityIds", "Every elimination source must belong to the consolidation scope.");
      } else if (
        isValidAccountingDate(input.accountingDate) &&
        (input.accountingDate < sourceMember.effectiveFrom ||
          (sourceMember.effectiveToExclusive !== undefined && input.accountingDate >= sourceMember.effectiveToExclusive))
      ) {
        issue(issues, "inconsistent", path + ".sourceEntityIds", "Every elimination source must be in the group perimeter on the elimination date.");
      }
    }
  }
  validateProvenanceRecord(input.sourceReference, path + ".sourceReference", issues);
  const link = input.journalLink;
  if (link === null || typeof link !== "object") {
    issue(issues, "required", path + ".journalLink", "Posted consolidation journal-link evidence is required.");
    return issues;
  }
  if (
    link.domain !== "consolidation-accounting" ||
    link.entityId !== scope.parentEntityId ||
    link.bookId !== scope.consolidationBookId ||
    link.accountingBasisId !== scope.consolidationBasisId ||
    link.accountId !== input.consolidationAccountId ||
    link.side !== input.side ||
    link.currencyCode !== scope.reportingCurrencyCode ||
    link.accountingDate !== input.accountingDate ||
    link.provenance?.eventId !== input.sourceReference?.eventId ||
    !isNonEmptyString(link.journalRequestFingerprint, 2_000) ||
    !isAccountingIdentifier(link.journal?.journalId) ||
    !isAccountingIdentifier(link.journal?.journalLineId) ||
    !isAccountingIdentifier(link.journal?.postingBatchId) ||
    !isValidAccountingInstant(link.postedAt) ||
    !isNonEmptyString(link.postedBy?.id, 128) ||
    !["user", "system", "service", "integration"].includes(link.postedBy?.kind)
  ) {
    issue(issues, "inconsistent", path + ".journalLink", "Posted journal link must match the consolidation entity/book/basis, account, side, date and source event.");
  }
  if (
    !(link.amount instanceof MajikMoney) ||
    !(input.amount instanceof MajikMoney) ||
    link.amount.currency.code !== scope.reportingCurrencyCode ||
    link.amount.toMinorBigInt() !== input.amount.toMinorBigInt()
  ) {
    issue(issues, "inconsistent", path + ".journalLink.amount", "Posted journal-link amount must exactly equal the elimination magnitude.");
  }
  validateProvenanceRecord(link.provenance, path + ".journalLink.provenance", issues);
  return issues;
}

/** Validates one posted elimination account effect and exact source/journal evidence. */
export function validateConsolidationEliminationEvidence(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationEliminationEvidence,
): readonly AccountingValidationIssue[] {
  const scopeIssues = validateScopeForUse(scope);
  if (scopeIssues.length > 0) return Object.freeze(scopeIssues);
  return Object.freeze(validateElimination(scope, input, "elimination"));
}

/** Creates a detached immutable elimination record from an already-posted consolidation journal line. */
export function createConsolidationEliminationEvidence(
  scope: ConsolidationScopeSnapshot,
  input: ConsolidationEliminationEvidence,
): ConsolidationEliminationEvidence {
  const issues = validateConsolidationEliminationEvidence(scope, input);
  if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
  const link = input.journalLink;
  return Object.freeze({
    ...input,
    amount: cloneMoney(input.amount),
    sourceEntityIds: Object.freeze([...input.sourceEntityIds]),
    sourceReference: cloneAndFreeze(input.sourceReference),
    journalLink: Object.freeze({
      ...link,
      amount: cloneMoney(link.amount),
      journal: Object.freeze({ ...link.journal }),
      provenance: cloneAndFreeze(link.provenance),
      postedBy: Object.freeze({ ...link.postedBy }),
    }),
  });
}

/**
 * Projects a complete set of caller-supplied entity balances and already-posted eliminations.
 * Each in-scope entity must supply exactly one complete snapshot at the same cut-off.
 */
export function projectConsolidatedBalances(
  scope: ConsolidationScopeSnapshot,
  componentSets: readonly ConsolidationBalanceComponentSet[],
  eliminations: readonly ConsolidationEliminationEvidence[],
): readonly ConsolidatedBalanceProjection[] {
  const scopeIssues = validateScopeForUse(scope);
  if (scopeIssues.length > 0) throw new ConsolidationAccountingValidationError(scopeIssues);
  if (!Array.isArray(componentSets) || componentSets.length > CONSOLIDATION_ACCOUNTING_LIMITS.maxComponentSets) {
    throw new ConsolidationAccountingValidationError([{
      code: "invalid-value",
      path: "componentSets",
      message: "Component-set list must be an array within the supported limit.",
    }]);
  }
  if (!Array.isArray(eliminations) || eliminations.length > CONSOLIDATION_ACCOUNTING_LIMITS.maxEliminations) {
    throw new ConsolidationAccountingValidationError([{
      code: "invalid-value",
      path: "eliminations",
      message: "Elimination list must be an array within the supported limit.",
    }]);
  }
  const setEntities = new Set<string>();
  const setIds = new Set<string>();
  const componentIds = new Set<string>();
  const groups = new Map<string, {
    total: bigint;
    components: ConsolidationBalanceComponent[];
    eliminations: ConsolidationEliminationEvidence[];
  }>();
  let totalComponents = 0;

  for (const [index, set] of componentSets.entries()) {
    const issues = validateComponentSet(scope, set, "componentSets[" + index + "]");
    if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
    if (setEntities.has(set.entityId)) {
      throw new ConsolidationAccountingValidationError([{
        code: "duplicate",
        path: "componentSets[" + index + "].entityId",
        message: "Exactly one source snapshot is allowed for each in-scope entity.",
      }]);
    }
    if (setIds.has(set.id)) {
      throw new ConsolidationAccountingValidationError([{
        code: "duplicate",
        path: "componentSets[" + index + "].id",
        message: "Component-set identifiers must be unique.",
      }]);
    }
    setEntities.add(set.entityId);
    setIds.add(set.id);
    totalComponents += set.components.length;
    if (totalComponents > MAX_TOTAL_COMPONENTS) {
      throw new ConsolidationAccountingValidationError([{
        code: "invalid-value",
        path: "componentSets",
        message: "Total consolidation component count exceeds the supported limit.",
      }]);
    }
    for (const component of set.components) {
      if (componentIds.has(component.id)) {
        throw new ConsolidationAccountingValidationError([{
          code: "duplicate",
          path: "componentSets",
          message: "Component identifiers must be unique across the complete scope.",
        }]);
      }
      componentIds.add(component.id);
      let group = groups.get(component.consolidationAccountId);
      if (group === undefined) {
        group = { total: 0n, components: [], eliminations: [] };
        groups.set(component.consolidationAccountId, group);
      }
      group.total += component.translatedBalance.toMinorBigInt();
      group.components.push(createConsolidationBalanceComponent(scope, component));
    }
  }

  if (setEntities.size !== scope.entities.length ||
      scope.entities.some((member) => !setEntities.has(member.entityId))) {
    throw new ConsolidationAccountingValidationError([{
      code: "inconsistent",
      path: "componentSets",
      message: "A complete, date-pinned source snapshot is required for every in-scope entity, including the parent.",
    }]);
  }

  const eliminationIds = new Set<string>();
  const journalLineIds = new Set<string>();
  for (const [index, elimination] of eliminations.entries()) {
    const issues = validateElimination(scope, elimination, "eliminations[" + index + "]");
    if (issues.length > 0) throw new ConsolidationAccountingValidationError(issues);
    if (eliminationIds.has(elimination.id) || journalLineIds.has(elimination.journalLink.journal.journalLineId)) {
      throw new ConsolidationAccountingValidationError([{
        code: "duplicate",
        path: "eliminations[" + index + "]",
        message: "Elimination IDs and posted journal-line references must be unique in one projection.",
      }]);
    }
    eliminationIds.add(elimination.id);
    journalLineIds.add(elimination.journalLink.journal.journalLineId);
    let group = groups.get(elimination.consolidationAccountId);
    if (group === undefined) {
      group = { total: 0n, components: [], eliminations: [] };
      groups.set(elimination.consolidationAccountId, group);
    }
    const signedAmount = elimination.side === "debit"
      ? elimination.amount.toMinorBigInt()
      : -elimination.amount.toMinorBigInt();
    group.total += signedAmount;
    group.eliminations.push(createConsolidationEliminationEvidence(scope, elimination));
  }

  return Object.freeze([...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([accountId, group]) => {
      const balance = MajikMoney.fromMinor(group.total.toString(), scope.reportingCurrencyCode);
      Object.freeze(balance);
      return Object.freeze({
        consolidationAccountId: accountId as ConsolidationBalanceComponent["consolidationAccountId"],
        balance,
        componentSources: Object.freeze(group.components),
        eliminationSources: Object.freeze(group.eliminations),
      });
    }));
}

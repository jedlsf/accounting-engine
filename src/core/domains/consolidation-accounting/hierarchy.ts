import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreezeWithMoney } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import { resolveAccountingPolicyReference } from "../financial-accounting/factory.js";
import type { AccountingDate } from "../common/types.js";
import type { AccountingEntityId, AccountingBasisId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import { createConsolidationScopeSnapshot } from "./factory.js";
import type { ConsolidationScopeInput, ConsolidationScopeSnapshot, ConsolidationScopeMethod } from "./types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";
import { ConsolidationAccountingValidationError } from "./errors.js";

/** Caller-recorded control conclusion; the SDK never determines control or significant influence. */
export type ConsolidationControlConclusion =
  | "controlled"
  | "joint-control"
  | "significant-influence"
  | "no-control";

/** Caller-selected accounting method for one ownership edge. */
export type ConsolidationOwnershipMethod = "full" | "proportionate" | "equity" | "excluded";

/** One effective-dated parent-to-subsidiary ownership and control decision. */
export interface ConsolidationOwnershipRelationship {
  readonly id: string;
  readonly parentEntityId: AccountingEntityId;
  readonly subsidiaryEntityId: AccountingEntityId;
  /** Caller-provided direct ownership numerator. */
  readonly ownershipNumerator: string;
  /** Caller-provided direct ownership denominator. */
  readonly ownershipDenominator: string;
  readonly controlConclusion: ConsolidationControlConclusion;
  readonly method: ConsolidationOwnershipMethod;
  readonly effectiveFrom: AccountingDate;
  readonly effectiveToExclusive?: AccountingDate;
  /** Decision explanation and ownership/control evidence are retained verbatim. */
  readonly decisionReason: string;
  readonly provenance: SubledgerProvenance;
}

/** Versioned hierarchy snapshot for one parent group at a reporting cut-off. */
export interface ConsolidationHierarchySnapshot {
  readonly id: string;
  readonly parentEntityId: AccountingEntityId;
  readonly consolidationBookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
  readonly reportingCurrencyCode: string;
  readonly asOfDate: AccountingDate;
  readonly relationships: readonly ConsolidationOwnershipRelationship[];
  readonly policy: AccountingPolicyReference;
  readonly provenance: SubledgerProvenance;
  readonly version: number;
  readonly ownershipChanges: readonly ConsolidationOwnershipChangeEvent[];
}

/** Input for a new effective-dated consolidation hierarchy. */
export type ConsolidationHierarchyInput = Omit<ConsolidationHierarchySnapshot, "version" | "ownershipChanges">;

/** Exact normalized direct or indirect ownership share for one group member. */
export interface ConsolidationEffectiveOwnership {
  readonly entityId: AccountingEntityId;
  readonly pathEntityIds: readonly AccountingEntityId[];
  readonly ownershipNumerator: string;
  readonly ownershipDenominator: string;
  /** Nearest whole basis point for display; the numerator/denominator remain authoritative. */
  readonly effectiveOwnershipBasisPoints: number;
  readonly method: ConsolidationOwnershipMethod;
  readonly controlConclusion: ConsolidationControlConclusion;
  readonly relationshipIds: readonly string[];
  readonly sourceReferences: readonly SubledgerProvenance[];
}

/** Caller-authorized change to an existing ownership/control relationship. */
export interface ConsolidationOwnershipChangeInput {
  readonly eventId: string;
  readonly relationshipId: string;
  readonly effectiveDate: AccountingDate;
  readonly newOwnershipNumerator: string;
  readonly newOwnershipDenominator: string;
  readonly newControlConclusion: ConsolidationControlConclusion;
  readonly newMethod: ConsolidationOwnershipMethod;
  readonly decisionReason: string;
  readonly provenance: SubledgerProvenance;
}

/** Append-only ownership change history, including old and new decisions. */
export interface ConsolidationOwnershipChangeEvent extends ConsolidationOwnershipChangeInput {
  readonly previousOwnershipNumerator: string;
  readonly previousOwnershipDenominator: string;
  readonly previousControlConclusion: ConsolidationControlConclusion;
  readonly previousMethod: ConsolidationOwnershipMethod;
  readonly previousRelationshipId: string;
  /** Complete prior relationship, including its original evidence and effective dates. */
  readonly previousRelationship: ConsolidationOwnershipRelationship;
  readonly replacementRelationshipId: string;
  readonly version: number;
}

/** Signed attribution base and exact share used for NCI allocation. */
export interface NonControllingInterestInput {
  readonly hierarchy: ConsolidationHierarchySnapshot;
  readonly subsidiaryEntityId: AccountingEntityId;
  /** Explicit basis of the signed subsidiary amount selected by the reporting owner. */
  readonly attributionKind: "net-assets" | "profit-or-loss" | "other-comprehensive-income";
  readonly attributableAmount: MajikMoney;
  readonly roundingMode: "half-up" | "down" | "up";
  readonly measurementDate: AccountingDate;
  /** Approved policy decision and source for the attribution base. */
  readonly provenance: SubledgerProvenance;
}

/** Reproducible NCI calculation with effective ownership and source evidence. */
export interface NonControllingInterestResult {
  readonly subsidiaryEntityId: AccountingEntityId;
  readonly attributionKind: "net-assets" | "profit-or-loss" | "other-comprehensive-income";
  readonly measurementDate: AccountingDate;
  readonly attributableAmount: MajikMoney;
  readonly groupOwnershipNumerator: string;
  readonly groupOwnershipDenominator: string;
  readonly nonControllingNumerator: string;
  readonly nonControllingDenominator: string;
  readonly nonControllingInterestAmount: MajikMoney;
  readonly method: ConsolidationOwnershipMethod;
  readonly controlConclusion: ConsolidationControlConclusion;
  readonly sourceRelationshipIds: readonly string[];
  readonly provenance: SubledgerProvenance;
  readonly policy: AccountingPolicyReference;
}

const MAX_RELATIONSHIPS = 10_000;
const MAX_HIERARCHY_DEPTH = 64;

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a === 0n ? 1n : a;
}

function normalizeRatio(numerator: bigint, denominator: bigint): { numerator: bigint; denominator: bigint } {
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function validateRelationship(
  relationship: ConsolidationOwnershipRelationship,
  asOfDate: AccountingDate,
  path: string,
): void {
  if (!relationship.id || relationship.id.length > 256 ||
      !relationship.parentEntityId || !relationship.subsidiaryEntityId ||
      relationship.parentEntityId === relationship.subsidiaryEntityId) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path, message: "Ownership relationship identifiers must be distinct, non-empty and bounded." }]);
  }
  if (!/^[1-9]\d*$/.test(relationship.ownershipNumerator) ||
      !/^[1-9]\d*$/.test(relationship.ownershipDenominator) ||
      relationship.ownershipNumerator.length > 80 ||
      relationship.ownershipDenominator.length > 80 ||
      BigInt(relationship.ownershipNumerator) > BigInt(relationship.ownershipDenominator)) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: path + ".ownershipNumerator", message: "Direct ownership must be a positive rational share no greater than 100%, with each integer bounded to 80 digits." }]);
  }
  if (!isValidAccountingDate(relationship.effectiveFrom) ||
      (relationship.effectiveToExclusive !== undefined &&
        (!isValidAccountingDate(relationship.effectiveToExclusive) || relationship.effectiveToExclusive <= relationship.effectiveFrom)) ||
      relationship.effectiveFrom > asOfDate ||
      (relationship.effectiveToExclusive !== undefined && asOfDate >= relationship.effectiveToExclusive)) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: path + ".effectiveFrom", message: "Each hierarchy relationship must be effective at the snapshot cut-off." }]);
  }
  if (!relationship.decisionReason || relationship.decisionReason.length > 4_000 || !relationship.provenance) {
    throw new ConsolidationAccountingValidationError([{ code: "required", path: path + ".decisionReason", message: "The caller's control/method decision reason and source provenance are required." }]);
  }
  if (!["controlled", "joint-control", "significant-influence", "no-control"].includes(relationship.controlConclusion) ||
      !["full", "proportionate", "equity", "excluded"].includes(relationship.method)) {
    throw new ConsolidationAccountingValidationError([{ code: "unsupported-value", path, message: "Control conclusion or consolidation method is unsupported." }]);
  }
  if (relationship.controlConclusion === "controlled" && relationship.method !== "full") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: path + ".method", message: "A controlled subsidiary requires the caller to explicitly select the full-consolidation method for this workflow." }]);
  }
  if (relationship.controlConclusion === "significant-influence" && relationship.method !== "equity") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: path + ".method", message: "A significant-influence conclusion requires the caller-selected equity method in this hierarchy." }]);
  }
  if (relationship.controlConclusion === "no-control" && relationship.method !== "excluded") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: path + ".method", message: "A no-control conclusion must be explicitly excluded from this group hierarchy." }]);
  }
  if (relationship.controlConclusion === "joint-control" && relationship.method === "full") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: path + ".method", message: "Joint-control relationships cannot be silently classified as full consolidation." }]);
  }
}

/** Validate the hierarchy as a connected, acyclic, single-parent group tree. */
export function validateConsolidationHierarchy(snapshot: ConsolidationHierarchyInput | ConsolidationHierarchySnapshot): void {
  if (!snapshot || typeof snapshot !== "object" || !snapshot.id || !snapshot.parentEntityId ||
      !isValidAccountingDate(snapshot.asOfDate) ||
      !snapshot.policy || !snapshot.provenance ||
      !Array.isArray(snapshot.relationships) ||
      snapshot.relationships.length > MAX_RELATIONSHIPS) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "hierarchy", message: "A bounded, dated consolidation hierarchy with a parent entity is required." }]);
  }
  if (!/^[A-Z]{3}$/.test(snapshot.reportingCurrencyCode)) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-format", path: "reportingCurrencyCode", message: "A three-letter reporting currency code is required." }]);
  }
  try {
    resolveAccountingPolicyReference([snapshot.policy], {
      entityId: snapshot.parentEntityId,
      bookId: snapshot.consolidationBookId,
      accountingBasisId: snapshot.accountingBasisId,
      kind: snapshot.policy.kind,
      subjectCode: "consolidation-accounting",
      asOfDate: snapshot.asOfDate,
    });
  } catch {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "policy", message: "The hierarchy policy must be approved, effective and scoped to the root consolidation book/basis." }]);
  }
  const relationshipIds = new Set<string>();
  const parents = new Map<AccountingEntityId, AccountingEntityId>();
  const children = new Map<AccountingEntityId, ConsolidationOwnershipRelationship[]>();
  for (const [index, relationship] of snapshot.relationships.entries()) {
    validateRelationship(relationship, snapshot.asOfDate, "relationships[" + index + "]");
    if (relationshipIds.has(relationship.id)) {
      throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "relationships[" + index + "].id", message: "Relationship identifiers must be unique within a hierarchy snapshot." }]);
    }
    relationshipIds.add(relationship.id);
    if (relationship.subsidiaryEntityId === snapshot.parentEntityId) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "relationships[" + index + "]", message: "The group parent cannot be a subsidiary of another entity in its own hierarchy." }]);
    }
    if (parents.has(relationship.subsidiaryEntityId)) {
      throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "relationships[" + index + "].subsidiaryEntityId", message: "A subsidiary may have only one direct parent in one hierarchy snapshot." }]);
    }
    parents.set(relationship.subsidiaryEntityId, relationship.parentEntityId);
    const siblings = children.get(relationship.parentEntityId) ?? [];
    siblings.push(relationship);
    children.set(relationship.parentEntityId, siblings);
  }
  const visited = new Set<AccountingEntityId>([snapshot.parentEntityId]);
  const active = new Set<AccountingEntityId>();
  const walk = (entityId: AccountingEntityId, depth: number): void => {
    if (depth > MAX_HIERARCHY_DEPTH) {
      throw new ConsolidationAccountingValidationError([{ code: "resource-limit", path: "relationships", message: "Nested consolidation hierarchy exceeds the supported depth of 64." }]);
    }
    if (active.has(entityId)) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "relationships", message: "A cycle exists in the nested consolidation hierarchy." }]);
    }
    active.add(entityId);
    for (const relationship of children.get(entityId) ?? []) {
      if (visited.has(relationship.subsidiaryEntityId)) {
        throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "relationships", message: "The same entity is reachable more than once in the group hierarchy." }]);
      }
      visited.add(relationship.subsidiaryEntityId);
      walk(relationship.subsidiaryEntityId, depth + 1);
    }
    active.delete(entityId);
  };
  walk(snapshot.parentEntityId, 0);
  if (visited.size !== relationshipIds.size + 1) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "relationships", message: "Every ownership relationship must be reachable from the root group parent." }]);
  }
}

/** Create a detached hierarchy snapshot after validating caller-provided ownership and control decisions. */
export function createConsolidationHierarchySnapshot(input: ConsolidationHierarchyInput): ConsolidationHierarchySnapshot {
  validateConsolidationHierarchy(input);
  return cloneAndFreezeWithMoney({ ...input, relationships: [...input.relationships], version: 1, ownershipChanges: [] });
}

/** Resolve exact direct and indirect group ownership by multiplying caller-supplied rational interests. */
export function resolveConsolidationOwnership(
  hierarchy: ConsolidationHierarchySnapshot,
): readonly ConsolidationEffectiveOwnership[] {
  validateConsolidationHierarchy(hierarchy);
  const children = new Map<AccountingEntityId, ConsolidationOwnershipRelationship[]>();
  for (const relationship of hierarchy.relationships) {
    const values = children.get(relationship.parentEntityId) ?? [];
    values.push(relationship);
    children.set(relationship.parentEntityId, values);
  }
  const resolved: ConsolidationEffectiveOwnership[] = [];
  const walk = (
    parentId: AccountingEntityId,
    parentRatio: { numerator: bigint; denominator: bigint },
    path: readonly AccountingEntityId[],
    relationshipIds: readonly string[],
    sources: readonly SubledgerProvenance[],
    depth: number,
    inheritedMethod: ConsolidationOwnershipMethod,
  ): void => {
    if (depth > MAX_HIERARCHY_DEPTH) return;
    for (const relationship of children.get(parentId) ?? []) {
      const direct = normalizeRatio(BigInt(relationship.ownershipNumerator), BigInt(relationship.ownershipDenominator));
      const effective = normalizeRatio(
        parentRatio.numerator * direct.numerator,
        parentRatio.denominator * direct.denominator,
      );
      if (effective.numerator.toString().length > 160 || effective.denominator.toString().length > 160) {
        throw new ConsolidationAccountingValidationError([{ code: "resource-limit", path: "relationships", message: "Exact nested ownership rational exceeds the supported 160-digit normalized bound." }]);
      }
      const effectiveMethod: ConsolidationOwnershipMethod =
        inheritedMethod === "proportionate" || relationship.method === "proportionate"
          ? "proportionate"
          : relationship.method;
      const currentPath: AccountingEntityId[] = [...path, relationship.subsidiaryEntityId];
      const currentRelationshipIds = [...relationshipIds, relationship.id];
      const currentSources = [...sources, relationship.provenance];
      const basisPoints = Number((effective.numerator * 10_000n * 2n + effective.denominator) / (2n * effective.denominator));
      resolved.push(cloneAndFreezeWithMoney({
        entityId: relationship.subsidiaryEntityId,
        pathEntityIds: currentPath,
        ownershipNumerator: effective.numerator.toString(),
        ownershipDenominator: effective.denominator.toString(),
        effectiveOwnershipBasisPoints: basisPoints,
        method: effectiveMethod,
        controlConclusion: relationship.controlConclusion,
        relationshipIds: currentRelationshipIds,
        sourceReferences: currentSources,
      }));
      if (relationship.method === "full" || relationship.method === "proportionate") {
        walk(relationship.subsidiaryEntityId, effective, currentPath, currentRelationshipIds, currentSources, depth + 1, effectiveMethod);
      }
    }
  };
  walk(hierarchy.parentEntityId, { numerator: 1n, denominator: 1n }, [hierarchy.parentEntityId], [], [], 0, "full");
  return Object.freeze(resolved);
}

/** Apply an effective-dated ownership/control change without mutating the prior snapshot. */
export function recordConsolidationOwnershipChange(
  snapshot: ConsolidationHierarchySnapshot,
  input: ConsolidationOwnershipChangeInput,
): ConsolidationHierarchySnapshot {
  validateConsolidationHierarchy(snapshot);
  if (!input.eventId || input.eventId.length > 256 || !input.provenance ||
      snapshot.ownershipChanges.some((event) => event.eventId === input.eventId) ||
      !isValidAccountingDate(input.effectiveDate) || input.effectiveDate <= snapshot.asOfDate) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "effectiveDate", message: "Ownership change requires a unique event and a valid effective date after the prior hierarchy cut-off." }]);
  }
  const previous = snapshot.relationships.find((relationship) => relationship.id === input.relationshipId);
  if (!previous) {
    throw new ConsolidationAccountingValidationError([{ code: "missing-reference", path: "relationshipId", message: "The relationship being changed does not exist in the prior hierarchy snapshot." }]);
  }
  const replacementId = input.relationshipId + ":v" + (snapshot.version + 1);
  const nextRelationship: ConsolidationOwnershipRelationship = {
    ...previous,
    id: replacementId,
    ownershipNumerator: input.newOwnershipNumerator,
    ownershipDenominator: input.newOwnershipDenominator,
    controlConclusion: input.newControlConclusion,
    method: input.newMethod,
    effectiveFrom: input.effectiveDate,
    ...(previous.effectiveToExclusive === undefined ? {} : { effectiveToExclusive: previous.effectiveToExclusive }),
    decisionReason: input.decisionReason,
    provenance: input.provenance,
  };
  if (previous.effectiveToExclusive !== undefined && input.effectiveDate >= previous.effectiveToExclusive) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "effectiveDate", message: "Ownership change must occur before the current relationship's previously declared end date." }]);
  }
  const relationships = snapshot.relationships.filter((relationship) => relationship.id !== previous.id).concat(nextRelationship);
  const event: ConsolidationOwnershipChangeEvent = cloneAndFreezeWithMoney({
    ...input,
    previousOwnershipNumerator: previous.ownershipNumerator,
    previousOwnershipDenominator: previous.ownershipDenominator,
    previousControlConclusion: previous.controlConclusion,
    previousMethod: previous.method,
    previousRelationshipId: previous.id,
    previousRelationship: previous,
    replacementRelationshipId: replacementId,
    version: snapshot.ownershipChanges.length + 1,
  });
  const next = cloneAndFreezeWithMoney({
    ...snapshot,
    asOfDate: input.effectiveDate,
    relationships,
    ownershipChanges: [...snapshot.ownershipChanges, event],
    version: snapshot.version + 1,
  });
  validateConsolidationHierarchy(next);
  return next;
}

/** Calculate NCI from the caller-selected attribution base and exact effective group ownership. */
export function calculateNonControllingInterest(input: NonControllingInterestInput): NonControllingInterestResult {
  if (!isValidAccountingDate(input.measurementDate) || input.measurementDate !== input.hierarchy.asOfDate ||
      !(input.attributableAmount instanceof MajikMoney) ||
      input.attributableAmount.currency.code !== input.hierarchy.reportingCurrencyCode) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "measurementDate", message: "NCI calculation must use the exact hierarchy cut-off and a MajikMoney attribution base." }]);
  }
  const ownership = resolveConsolidationOwnership(input.hierarchy).find((entry) => entry.entityId === input.subsidiaryEntityId);
  if (!ownership || ownership.method !== "full" || ownership.controlConclusion !== "controlled") {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "subsidiaryEntityId", message: "NCI is calculated only for a subsidiary whose caller-provided decision is controlled/full consolidation." }]);
  }
  const ownershipNumerator = BigInt(ownership.ownershipNumerator);
  const ownershipDenominator = BigInt(ownership.ownershipDenominator);
  const nciNumerator = ownershipDenominator - ownershipNumerator;
  const amount = input.attributableAmount.toMinorBigInt();
  const absolute = amount < 0n ? -amount : amount;
  const quotient = absolute * nciNumerator / ownershipDenominator;
  const remainder = absolute * nciNumerator % ownershipDenominator;
  const roundUp = input.roundingMode === "up" ? remainder > 0n :
    input.roundingMode === "half-up" ? remainder * 2n >= ownershipDenominator : false;
  const rounded = (roundUp ? quotient + 1n : quotient) * (amount < 0n ? -1n : 1n);
  return cloneAndFreezeWithMoney({
    subsidiaryEntityId: input.subsidiaryEntityId,
    attributionKind: input.attributionKind,
    measurementDate: input.measurementDate,
    attributableAmount: input.attributableAmount,
    groupOwnershipNumerator: ownershipNumerator.toString(),
    groupOwnershipDenominator: ownershipDenominator.toString(),
    nonControllingNumerator: nciNumerator.toString(),
    nonControllingDenominator: ownershipDenominator.toString(),
    nonControllingInterestAmount: MajikMoney.fromMinor(rounded.toString(), input.attributableAmount.currency.code),
    method: ownership.method,
    controlConclusion: ownership.controlConclusion,
    sourceRelationshipIds: ownership.relationshipIds,
    provenance: input.provenance,
    policy: input.hierarchy.policy,
  });
}

/** Ledger book assignment supplied by the caller for each hierarchy member. */
export interface ConsolidationMemberBookAssignment {
  readonly entityId: AccountingEntityId;
  readonly bookId: LedgerBookId;
  readonly accountingBasisId: AccountingBasisId;
}

/** Build the existing flat consolidation scope contract from a resolved nested hierarchy. */
export function createConsolidationScopeFromHierarchy(input: {
  readonly hierarchy: ConsolidationHierarchySnapshot;
  readonly scopeId: string;
  readonly periodStartDateInclusive: AccountingDate;
  readonly periodEndDateExclusive: AccountingDate;
  readonly memberBooks: readonly ConsolidationMemberBookAssignment[];
}): ConsolidationScopeSnapshot {
  const hierarchy = input.hierarchy;
  validateConsolidationHierarchy(hierarchy);
  if (!input.scopeId || input.scopeId.length > 256 ||
      !isValidAccountingDate(input.periodStartDateInclusive) ||
      !isValidAccountingDate(input.periodEndDateExclusive) ||
      input.periodStartDateInclusive >= input.periodEndDateExclusive ||
      hierarchy.asOfDate < input.periodStartDateInclusive ||
      hierarchy.asOfDate >= input.periodEndDateExclusive) {
    throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "scopeId", message: "A bounded scope ID and valid reporting period containing the hierarchy cut-off are required." }]);
  }
  if (!Array.isArray(input.memberBooks) || input.memberBooks.length > MAX_RELATIONSHIPS) {
    throw new ConsolidationAccountingValidationError([{ code: "resource-limit", path: "memberBooks", message: "Member-book assignments must be a bounded array." }]);
  }
  const assignments = new Map<AccountingEntityId, ConsolidationMemberBookAssignment>();
  for (const [index, assignment] of input.memberBooks.entries()) {
    if (!assignment || !assignment.entityId || !assignment.bookId || !assignment.accountingBasisId ||
        assignments.has(assignment.entityId)) {
      throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "memberBooks[" + index + "]", message: "Member-book assignments require unique entity IDs and complete book/basis identities." }]);
    }
    assignments.set(assignment.entityId, assignment);
  }
  const effective = resolveConsolidationOwnership(hierarchy);
  const includedEntityIds = new Set<AccountingEntityId>(effective.filter((member) => member.method !== "excluded").map((member) => member.entityId));
  for (const assignedEntityId of assignments.keys()) {
    if (!includedEntityIds.has(assignedEntityId)) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "memberBooks." + assignedEntityId, message: "A book assignment was supplied for an entity excluded from the selected consolidation hierarchy." }]);
    }
  }
  const entities: ConsolidationScopeInput["entities"][number][] = [{
    entityId: hierarchy.parentEntityId,
    bookId: hierarchy.consolidationBookId,
    accountingBasisId: hierarchy.accountingBasisId,
    method: "full",
    ownershipPercentageBasisPoints: 10_000,
    effectiveFrom: input.periodStartDateInclusive,
    sourceReference: hierarchy.provenance,
  }];
  for (const member of effective) {
    if (member.method === "excluded") continue;
    const assignment = assignments.get(member.entityId);
    if (!assignment || assignment.accountingBasisId !== hierarchy.accountingBasisId) {
      throw new ConsolidationAccountingValidationError([{ code: "missing-reference", path: "memberBooks." + member.entityId, message: "Every included subsidiary requires a caller-supplied ledger book using the group's accounting basis." }]);
    }
    const method = member.method as ConsolidationScopeMethod;
    const relationship = hierarchy.relationships.find((candidate) => candidate.id === member.relationshipIds[member.relationshipIds.length - 1]);
    if (!relationship) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "relationships", message: "Resolved ownership path lost its final relationship source." }]);
    }
    const pathRelationships = member.relationshipIds.map((id) => hierarchy.relationships.find((candidate) => candidate.id === id));
    if (pathRelationships.some((candidate) => candidate === undefined)) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "relationships", message: "Resolved ownership path contains a missing relationship." }]);
    }
    const validPathRelationships = pathRelationships.filter((candidate): candidate is ConsolidationOwnershipRelationship => candidate !== undefined);
    const starts = validPathRelationships.map((candidate) => candidate.effectiveFrom).sort();
    const endDates = validPathRelationships.flatMap((candidate) => candidate.effectiveToExclusive === undefined ? [] : [candidate.effectiveToExclusive]).sort();
    const effectiveFrom = starts[starts.length - 1]!;
    const effectiveToExclusive = endDates[0];
    if (effectiveToExclusive !== undefined && hierarchy.asOfDate >= effectiveToExclusive) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "memberBooks." + member.entityId, message: "A nested membership is not effective at the hierarchy reporting cut-off." }]);
    }
    const exactBasisPointNumerator = BigInt(member.ownershipNumerator) * 10_000n;
    const exactBasisPointDenominator = BigInt(member.ownershipDenominator);
    if (exactBasisPointNumerator % exactBasisPointDenominator !== 0n) {
      throw new ConsolidationAccountingValidationError([{ code: "out-of-range", path: "memberBooks." + member.entityId, message: "The exact effective ownership fraction cannot be represented by the existing whole-basis-point flat-scope contract without precision loss; use the exact hierarchy APIs or a scope model that preserves rational ownership." }]);
    }
    const exactBasisPoints = Number(exactBasisPointNumerator / exactBasisPointDenominator);
    if (exactBasisPoints < 1 || exactBasisPoints > 10_000 || !Number.isSafeInteger(exactBasisPoints)) {
      throw new ConsolidationAccountingValidationError([{ code: "out-of-range", path: "memberBooks." + member.entityId, message: "Effective ownership is outside the representable flat-scope basis-point range." }]);
    }
    entities.push({
      entityId: member.entityId,
      bookId: assignment.bookId,
      accountingBasisId: assignment.accountingBasisId,
      method,
      ownershipPercentageBasisPoints: exactBasisPoints,
      effectiveFrom,
      ...(effectiveToExclusive === undefined ? {} : { effectiveToExclusive }),
      sourceReference: relationship.provenance,
    });
  }
  const scopeInput: ConsolidationScopeInput = {
    id: input.scopeId,
    parentEntityId: hierarchy.parentEntityId,
    consolidationBookId: hierarchy.consolidationBookId,
    consolidationBasisId: hierarchy.accountingBasisId,
    reportingCurrencyCode: hierarchy.reportingCurrencyCode as ConsolidationScopeInput["reportingCurrencyCode"],
    periodStartDateInclusive: input.periodStartDateInclusive,
    periodEndDateExclusive: input.periodEndDateExclusive,
    asOfDate: hierarchy.asOfDate,
    entities,
    policy: hierarchy.policy,
    provenance: hierarchy.provenance,
  };
  return createConsolidationScopeSnapshot(scopeInput);
}

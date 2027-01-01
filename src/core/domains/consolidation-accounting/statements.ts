import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreezeWithMoney } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingEntityId } from "../accounting-foundations/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import type { ConsolidationBalanceComponentSet, ConsolidationEliminationEvidence, ConsolidationScopeSnapshot } from "./types.js";
import type { NonControllingInterestResult } from "./hierarchy.js";
import { ConsolidationAccountingValidationError } from "./errors.js";
import { projectConsolidatedBalances, validateConsolidationScopeSnapshot } from "./factory.js";

/** Statement destinations supported by the consolidated reporting projection. */
export type ConsolidatedStatementType =
  | "statement-of-financial-position"
  | "statement-of-profit-or-loss"
  | "other-comprehensive-income"
  | "statement-of-changes-in-equity";

/** Classification used for exact total and reconciliation calculations. */
export type ConsolidatedStatementCategory =
  | "asset"
  | "liability"
  | "equity"
  | "income"
  | "expense"
  | "other-comprehensive-income"
  | "equity-movement";

/** Caller-approved mapping from a consolidation account to one statement line. */
export interface ConsolidatedStatementAccountMapping {
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  readonly statementType: ConsolidatedStatementType;
  readonly lineCode: string;
  readonly label: string;
  readonly category: ConsolidatedStatementCategory;
  readonly normalBalanceSide: "debit" | "credit";
  readonly displayOrder: number;
}

/** Period activity component already translated and scope-weighted by the caller. */
export interface ConsolidatedPeriodActivityInput {
  readonly id: string;
  readonly consolidationAccountId: AccountingIdentifier<"account">;
  readonly activityKind: "income" | "expense" | "other-comprehensive-income" | "equity-movement";
  readonly amount: MajikMoney;
  readonly side: "debit" | "credit";
  readonly accountingDate: AccountingDate;
  readonly sourceEntityIds: readonly ConsolidationScopeSnapshot["entities"][number]["entityId"][];
  readonly journalLink: SubledgerJournalLink;
  readonly provenance: SubledgerProvenance;
}

/** Source-backed cash-flow movement classified by the reporting owner. */
export interface ConsolidatedCashFlowMovementInput {
  readonly id: string;
  readonly classification: "operating" | "investing" | "financing";
  readonly direction: "inflow" | "outflow";
  readonly amount: MajikMoney;
  readonly accountingDate: AccountingDate;
  readonly sourceEntityIds: readonly ConsolidationScopeSnapshot["entities"][number]["entityId"][];
  readonly provenance: SubledgerProvenance;
}

/** One presentation-ready statement line with exact signed minor units. */
export interface ConsolidatedStatementLine {
  readonly lineCode: string;
  readonly label: string;
  readonly category: ConsolidatedStatementCategory;
  readonly signedMinorUnits: string;
  readonly amount: MajikMoney;
  readonly sourceAccountIds: readonly AccountingIdentifier<"account">[];
  readonly sourceReferences: readonly SubledgerProvenance[];
}

/** One consolidated statement projection. */
export interface ConsolidatedStatementProjection {
  readonly statementType: ConsolidatedStatementType;
  readonly lines: readonly ConsolidatedStatementLine[];
  readonly totalMinorUnits: string;
}

/** Operating/investing/financing statement section. */
export interface ConsolidatedCashFlowSection {
  readonly classification: "operating" | "investing" | "financing";
  readonly inflows: MajikMoney;
  readonly outflows: MajikMoney;
  readonly netMovement: MajikMoney;
  readonly movementIds: readonly string[];
  readonly sourceReferences: readonly SubledgerProvenance[];
}

/** Consolidated statement of cash flows with its opening-to-closing cash reconciliation. */
export interface ConsolidatedCashFlowStatement {
  readonly sections: readonly ConsolidatedCashFlowSection[];
  readonly openingCash: MajikMoney;
  readonly netCashMovement: MajikMoney;
  readonly closingCash: MajikMoney;
  readonly reconciled: boolean;
}

/** Four-statement consolidated reporting output and exact reconciliation evidence. */
export interface ConsolidatedFinancialStatements {
  readonly scopeId: string;
  readonly asOfDate: AccountingDate;
  readonly reportingCurrencyCode: string;
  readonly statementOfFinancialPosition: ConsolidatedStatementProjection;
  readonly statementOfProfitOrLoss: ConsolidatedStatementProjection;
  readonly otherComprehensiveIncome: ConsolidatedStatementProjection;
  readonly statementOfChangesInEquity: ConsolidatedStatementProjection;
  readonly statementOfCashFlows: ConsolidatedCashFlowStatement;
  readonly cashFlowSections: readonly ConsolidatedCashFlowSection[];
  readonly openingCash: MajikMoney;
  readonly netCashMovement: MajikMoney;
  readonly closingCash: MajikMoney;
  readonly profitOrLoss: MajikMoney;
  readonly profitOrLossAttributableToNonControllingInterests: MajikMoney;
  readonly profitOrLossAttributableToOwnersOfParent: MajikMoney;
  readonly totalOtherComprehensiveIncome: MajikMoney;
  readonly otherComprehensiveIncomeAttributableToNonControllingInterests: MajikMoney;
  readonly otherComprehensiveIncomeAttributableToOwnersOfParent: MajikMoney;
  readonly totalComprehensiveIncome: MajikMoney;
  readonly nonControllingInterests: readonly NonControllingInterestResult[];
  readonly assetsMinorUnits: string;
  readonly liabilitiesMinorUnits: string;
  readonly equityIncludingNciMinorUnits: string;
  readonly statementOfFinancialPositionDifferenceMinorUnits: string;
  readonly statementOfFinancialPositionReconciled: boolean;
  readonly cashFlowReconciled: boolean;
  readonly mappingSetVersion: number;
  readonly policy: ConsolidationScopeSnapshot["policy"];
  readonly sourceReferences: readonly SubledgerProvenance[];
}

function money(minor: bigint, currency: string): MajikMoney {
  return MajikMoney.fromMinor(minor.toString(), currency);
}

/** Project group balance snapshots and caller-supplied period activity into consolidated statements. */
export function projectConsolidatedFinancialStatements(input: {
  readonly scope: ConsolidationScopeSnapshot;
  readonly mappingSetVersion: number;
  readonly mappings: readonly ConsolidatedStatementAccountMapping[];
  /** Complete, date-pinned entity snapshots. Every in-scope member is required. */
  readonly balanceComponentSets: readonly ConsolidationBalanceComponentSet[];
  /** Posted elimination evidence already authorized and posted in the consolidation book. */
  readonly eliminationEvidence: readonly ConsolidationEliminationEvidence[];
  readonly periodActivity: readonly ConsolidatedPeriodActivityInput[];
  readonly cashFlowMovements: readonly ConsolidatedCashFlowMovementInput[];
  readonly openingCash: MajikMoney;
  readonly closingCash: MajikMoney;
  readonly nonControllingInterests: readonly NonControllingInterestResult[];
}): ConsolidatedFinancialStatements {
  const scopeIssues = validateConsolidationScopeSnapshot(input.scope);
  if (scopeIssues.length > 0) throw new ConsolidationAccountingValidationError(scopeIssues);
  const scope = input.scope;
  const currency = scope.reportingCurrencyCode;
  if (!Number.isSafeInteger(input.mappingSetVersion) || input.mappingSetVersion < 1 ||
      !Array.isArray(input.mappings) || input.mappings.length === 0 || input.mappings.length > 20_000 ||
      !Array.isArray(input.balanceComponentSets) || input.balanceComponentSets.length > 10_000 ||
      !Array.isArray(input.eliminationEvidence) || input.eliminationEvidence.length > 100_000 ||
      !Array.isArray(input.periodActivity) || input.periodActivity.length > 100_000 ||
      !Array.isArray(input.cashFlowMovements) || input.cashFlowMovements.length > 100_000) {
    throw new ConsolidationAccountingValidationError([{ code: "resource-limit", path: "mappings", message: "Statement mappings and source arrays must be present and within supported bounds." }]);
  }
  if (!(input.openingCash instanceof MajikMoney) || !(input.closingCash instanceof MajikMoney) ||
      input.openingCash.currency.code !== currency || input.closingCash.currency.code !== currency) {
    throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "openingCash", message: "Opening and closing cash must use the consolidation reporting currency." }]);
  }
  const balanceProjection = projectConsolidatedBalances(scope, input.balanceComponentSets, input.eliminationEvidence);
  const accountMappings = new Map<string, ConsolidatedStatementAccountMapping>();
  const lineBuckets = new Map<string, {
    type: ConsolidatedStatementType;
    code: string;
    label: string;
    category: ConsolidatedStatementCategory;
    order: number;
    total: bigint;
    accounts: Set<string>;
    sources: SubledgerProvenance[];
  }>();
  for (const [index, mapping] of input.mappings.entries()) {
    if (!mapping.consolidationAccountId || !mapping.lineCode || mapping.lineCode.length > 128 ||
        !mapping.label || mapping.label.length > 512 ||
        !Number.isSafeInteger(mapping.displayOrder) || mapping.displayOrder < 0) {
      throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "mappings[" + index + "]", message: "Each mapping requires bounded account/line identifiers, label and non-negative display order." }]);
    }
    if (accountMappings.has(mapping.consolidationAccountId)) {
      throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "mappings[" + index + "].consolidationAccountId", message: "A consolidation account may map to exactly one line in one consolidated reporting projection." }]);
    }
    accountMappings.set(mapping.consolidationAccountId, mapping);
  }
  const bucketFor = (mapping: ConsolidatedStatementAccountMapping) => {
    const key = mapping.statementType + ":" + mapping.lineCode;
    let bucket = lineBuckets.get(key);
    if (bucket === undefined) {
      bucket = {
        type: mapping.statementType,
        code: mapping.lineCode,
        label: mapping.label,
        category: mapping.category,
        order: mapping.displayOrder,
        total: 0n,
        accounts: new Set<string>(),
        sources: [],
      };
      lineBuckets.set(key, bucket);
    } else if (bucket.label !== mapping.label || bucket.category !== mapping.category) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "mappings", message: "Mappings sharing a statement line code must use the same label and category." }]);
    }
    return bucket;
  };
  const sourceRefs: SubledgerProvenance[] = [scope.provenance];
  const seenBalanceAccounts = new Set<string>();
  for (const [index, component] of balanceProjection.entries()) {
    if (!(component.balance instanceof MajikMoney) || component.balance.currency.code !== currency) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "balanceProjection[" + index + "]", message: "Balance projection amounts must use the group reporting currency." }]);
    }
    if (seenBalanceAccounts.has(component.consolidationAccountId)) {
      throw new ConsolidationAccountingValidationError([{ code: "duplicate", path: "balanceProjection[" + index + "]", message: "Consolidated balance projection must provide one amount per consolidation account." }]);
    }
    seenBalanceAccounts.add(component.consolidationAccountId);
    const mapping = accountMappings.get(component.consolidationAccountId);
    if (!mapping || mapping.statementType !== "statement-of-financial-position") {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "balanceProjection[" + index + "].consolidationAccountId", message: "Every projected balance account requires exactly one position-statement mapping." }]);
    }
    if (!["asset", "liability", "equity"].includes(mapping.category)) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "mappings", message: "Position statement mappings must be asset, liability or equity categories." }]);
    }
    const signed = component.balance.toMinorBigInt();
    const normalized = mapping.normalBalanceSide === "debit" ? signed : -signed;
    const bucket = bucketFor(mapping);
    bucket.total += normalized;
    bucket.accounts.add(component.consolidationAccountId);
    for (const source of component.componentSources) {
      bucket.sources.push(source.sourceReference, source.methodApplicationReference);
      sourceRefs.push(source.sourceReference, source.methodApplicationReference);
      if (source.translation !== undefined) sourceRefs.push(source.translation.quote.provenance);
    }
    for (const elimination of component.eliminationSources) {
      bucket.sources.push(elimination.sourceReference);
      sourceRefs.push(elimination.sourceReference, elimination.journalLink.provenance);
    }
  }
  const activityIds = new Set<string>();
  for (const [index, activity] of input.periodActivity.entries()) {
    if (!activity.id || activityIds.has(activity.id) || !isValidAccountingDate(activity.accountingDate) ||
        activity.accountingDate < scope.periodStartDateInclusive || activity.accountingDate >= scope.periodEndDateExclusive ||
        !(activity.amount instanceof MajikMoney) || activity.amount.toMinorBigInt() <= 0n ||
        activity.amount.currency.code !== currency ||
        activity.journalLink.amount.currency.code !== currency ||
        activity.journalLink.amount.toMinorBigInt() !== activity.amount.toMinorBigInt() ||
        activity.journalLink.side !== activity.side ||
        activity.journalLink.accountingDate !== activity.accountingDate) {
      throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "periodActivity[" + index + "]", message: "Period activity requires a positive source-backed amount, matching posted journal link, reporting currency and in-period date." }]);
    }
    if (activity.sourceEntityIds.length === 0 ||
        activity.sourceEntityIds.some((entityId: AccountingEntityId) => !scope.entities.some((member) => member.entityId === entityId))) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "periodActivity[" + index + "].sourceEntityIds", message: "Period activity source entities must be non-empty members of the selected group." }]);
    }
    activityIds.add(activity.id);
    const mapping = accountMappings.get(activity.consolidationAccountId);
    const expectedType = activity.activityKind === "income" || activity.activityKind === "expense"
      ? "statement-of-profit-or-loss"
      : activity.activityKind === "other-comprehensive-income"
        ? "other-comprehensive-income"
        : "statement-of-changes-in-equity";
    if (!mapping || mapping.statementType !== expectedType || mapping.category !== activity.activityKind) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "periodActivity[" + index + "].consolidationAccountId", message: "Period activity requires a matching caller-approved statement mapping and category." }]);
    }
    const isNormal = activity.side === mapping.normalBalanceSide;
    const amount = activity.amount.toMinorBigInt() * (isNormal ? 1n : -1n);
    const bucket = bucketFor(mapping);
    bucket.total += amount;
    bucket.accounts.add(activity.consolidationAccountId);
    bucket.sources.push(activity.provenance);
    sourceRefs.push(activity.provenance);
  }
  const statementTypes: readonly ConsolidatedStatementType[] = [
    "statement-of-financial-position",
    "statement-of-profit-or-loss",
    "other-comprehensive-income",
    "statement-of-changes-in-equity",
  ];
  const statements = new Map<ConsolidatedStatementType, ConsolidatedStatementProjection>();
  for (const type of statementTypes) {
    const lines = [...lineBuckets.values()]
      .filter((bucket) => bucket.type === type && bucket.total !== 0n)
      .sort((left, right) => left.order - right.order || left.code.localeCompare(right.code))
      .map((bucket) => {
        const amount = money(bucket.total, currency);
        return cloneAndFreezeWithMoney({
          lineCode: bucket.code,
          label: bucket.label,
          category: bucket.category,
          signedMinorUnits: bucket.total.toString(),
          amount,
          sourceAccountIds: [...bucket.accounts] as AccountingIdentifier<"account">[],
          sourceReferences: bucket.sources,
        });
      });
    const total = lines.reduce((sum, line) => sum + BigInt(line.signedMinorUnits), 0n);
    statements.set(type, cloneAndFreezeWithMoney({
      statementType: type,
      lines,
      totalMinorUnits: total.toString(),
    }));
  }
  const position = statements.get("statement-of-financial-position")!;
  const assets = position.lines.filter((line) => line.category === "asset").reduce((sum, line) => sum + BigInt(line.signedMinorUnits), 0n);
  const liabilities = position.lines.filter((line) => line.category === "liability").reduce((sum, line) => sum + BigInt(line.signedMinorUnits), 0n);
  const parentEquity = position.lines.filter((line) => line.category === "equity").reduce((sum, line) => sum + BigInt(line.signedMinorUnits), 0n);
  const nciKeys = new Set<string>();
  let nciNetAssets = 0n;
  let nciProfitOrLoss = 0n;
  let nciOci = 0n;
  for (const item of input.nonControllingInterests) {
    const key = item.subsidiaryEntityId + ":" + item.attributionKind;
    if (nciKeys.has(key) ||
        !scope.entities.some((member) => member.entityId === item.subsidiaryEntityId && member.method === "full") ||
        item.measurementDate !== scope.asOfDate ||
        item.nonControllingInterestAmount.currency.code !== currency ||
        item.policy.id !== scope.policy.id || item.policy.version !== scope.policy.version) {
      throw new ConsolidationAccountingValidationError([{ code: "inconsistent", path: "nonControllingInterests", message: "NCI results must be unique by entity/basis and match the group's full-consolidation membership, policy, reporting cut-off and currency." }]);
    }
    nciKeys.add(key);
    sourceRefs.push(item.provenance);
    if (item.attributionKind === "net-assets") nciNetAssets += item.nonControllingInterestAmount.toMinorBigInt();
    else if (item.attributionKind === "profit-or-loss") nciProfitOrLoss += item.nonControllingInterestAmount.toMinorBigInt();
    else nciOci += item.nonControllingInterestAmount.toMinorBigInt();
  }
  const nci = nciNetAssets;
  const equityIncludingNci = parentEquity + nci;
  const difference = assets - liabilities - equityIncludingNci;
  const positionWithNci = nci === 0n ? position : cloneAndFreezeWithMoney({
    ...position,
    lines: [...position.lines, {
      lineCode: "non-controlling-interests",
      label: "Non-controlling interests",
      category: "equity" as const,
      signedMinorUnits: nci.toString(),
      amount: money(nci, currency),
      sourceAccountIds: [] as AccountingIdentifier<"account">[],
      sourceReferences: input.nonControllingInterests.map((item) => item.provenance),
    }],
    totalMinorUnits: (BigInt(position.totalMinorUnits) + nci).toString(),
  });
  const profitStatement = statements.get("statement-of-profit-or-loss")!;
  const profitMinor = profitStatement.lines.reduce((sum, line) =>
    sum + (line.category === "income" ? BigInt(line.signedMinorUnits) : line.category === "expense" ? -BigInt(line.signedMinorUnits) : 0n), 0n);
  const ociStatement = statements.get("other-comprehensive-income")!;
  const ociMinor = ociStatement.lines.reduce((sum, line) => sum + BigInt(line.signedMinorUnits), 0n);
  const cashMovementIds = new Set<string>();
  const cashBuckets = new Map<"operating" | "investing" | "financing", {
    inflows: bigint; outflows: bigint; ids: string[]; sources: SubledgerProvenance[];
  }>();
  for (const key of ["operating", "investing", "financing"] as const) {
    cashBuckets.set(key, { inflows: 0n, outflows: 0n, ids: [], sources: [] });
  }
  for (const [index, movement] of input.cashFlowMovements.entries()) {
    if (!movement.id || cashMovementIds.has(movement.id) || !movement.provenance || !isValidAccountingDate(movement.accountingDate) ||
        movement.accountingDate < scope.periodStartDateInclusive || movement.accountingDate >= scope.periodEndDateExclusive ||
        !(movement.amount instanceof MajikMoney) || movement.amount.toMinorBigInt() <= 0n ||
        movement.amount.currency.code !== currency ||
        movement.sourceEntityIds.length === 0 ||
        movement.sourceEntityIds.some((entityId: AccountingEntityId) => !scope.entities.some((member) => member.entityId === entityId))) {
      throw new ConsolidationAccountingValidationError([{ code: "invalid-value", path: "cashFlowMovements[" + index + "]", message: "Cash-flow movement requires an in-period positive reporting-currency amount and in-scope source entities." }]);
    }
    cashMovementIds.add(movement.id);
    const bucket = cashBuckets.get(movement.classification)!;
    if (movement.direction === "inflow") bucket.inflows += movement.amount.toMinorBigInt();
    else bucket.outflows += movement.amount.toMinorBigInt();
    bucket.ids.push(movement.id);
    bucket.sources.push(movement.provenance);
    sourceRefs.push(movement.provenance);
  }
  const cashFlowSections = [...cashBuckets.entries()].map(([classification, bucket]) => cloneAndFreezeWithMoney({
    classification,
    inflows: money(bucket.inflows, currency),
    outflows: money(bucket.outflows, currency),
    netMovement: money(bucket.inflows - bucket.outflows, currency),
    movementIds: bucket.ids,
    sourceReferences: bucket.sources,
  }));
  const netCash = cashFlowSections.reduce((sum, section) => sum + section.netMovement.toMinorBigInt(), 0n);
  const openingCashMinor = input.openingCash.toMinorBigInt();
  const closingCashMinor = input.closingCash.toMinorBigInt();
  const cashFlowReconciled = openingCashMinor + netCash === closingCashMinor;
  return cloneAndFreezeWithMoney({
    scopeId: scope.id,
    asOfDate: scope.asOfDate,
    reportingCurrencyCode: currency,
    statementOfFinancialPosition: positionWithNci,
    statementOfProfitOrLoss: profitStatement,
    otherComprehensiveIncome: ociStatement,
    statementOfChangesInEquity: statements.get("statement-of-changes-in-equity")!,
    statementOfCashFlows: {
      sections: cashFlowSections,
      openingCash: input.openingCash,
      netCashMovement: money(netCash, currency),
      closingCash: input.closingCash,
      reconciled: cashFlowReconciled,
    },
    cashFlowSections,
    openingCash: input.openingCash,
    netCashMovement: money(netCash, currency),
    closingCash: input.closingCash,
    profitOrLoss: money(profitMinor, currency),
    profitOrLossAttributableToNonControllingInterests: money(nciProfitOrLoss, currency),
    profitOrLossAttributableToOwnersOfParent: money(profitMinor - nciProfitOrLoss, currency),
    totalOtherComprehensiveIncome: money(ociMinor, currency),
    otherComprehensiveIncomeAttributableToNonControllingInterests: money(nciOci, currency),
    otherComprehensiveIncomeAttributableToOwnersOfParent: money(ociMinor - nciOci, currency),
    totalComprehensiveIncome: money(profitMinor + ociMinor, currency),
    nonControllingInterests: input.nonControllingInterests,
    assetsMinorUnits: assets.toString(),
    liabilitiesMinorUnits: liabilities.toString(),
    equityIncludingNciMinorUnits: equityIncludingNci.toString(),
    statementOfFinancialPositionDifferenceMinorUnits: difference.toString(),
    statementOfFinancialPositionReconciled: difference === 0n,
    cashFlowReconciled,
    mappingSetVersion: input.mappingSetVersion,
    policy: scope.policy,
    sourceReferences: sourceRefs,
  });
}

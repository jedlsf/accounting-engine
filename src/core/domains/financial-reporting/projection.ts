import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { validateAccountingPolicyReference } from "../financial-accounting/validation.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import { isNonEmptyString, isValidAccountingDate } from "../common/validation.js";
import type { AccountingSourceReference } from "../common/audit.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { validateChartOfAccountsDefinition } from "../chart-of-accounts/validation.js";
import type { AccountDefinition } from "../chart-of-accounts/types.js";
import type {
  FinancialStatementAmount,
  FinancialStatementAmountBasis,
  FinancialStatementAccountSource,
  FinancialStatementLineDefinition,
  FinancialStatementLineValue,
  FinancialStatementMappingSet,
  FinancialStatementNote,
  FinancialStatementPeriodInput,
  FinancialStatementProjection,
  FinancialStatementProjectionColumn,
  FinancialStatementProjectionInput,
  FinancialStatementProjectionStatement,
  FinancialStatementReconciliation,
  FinancialStatementTrialBalanceSource,
  FinancialStatementType,
} from "./types.js";
import { FINANCIAL_REPORTING_LIMITS } from "./types.js";
import { FinancialStatementValidationError } from "./errors.js";
import { validateFinancialStatementMappingSet } from "./validation.js";
import { validateAccountingFrameworkSelection } from "../framework-support/validation.js";

const STATEMENT_ORDER: readonly FinancialStatementType[] = [
  "statement-of-financial-position",
  "income-statement",
  "cash-flow-statement",
  "statement-of-changes-in-equity",
];

/** Generates deterministic comparative financial statements from complete Trial Balance snapshots. */
export function projectFinancialStatements(
  input: FinancialStatementProjectionInput,
): FinancialStatementProjection {
  const issues: AccountingValidationIssue[] = [];
  const mappingSet = input.mappingSet;
  issues.push(...validateFinancialStatementMappingSet(mappingSet));
  if (input.periods.length < 1 || input.periods.length > FINANCIAL_REPORTING_LIMITS.maxPeriods) {
    add(issues, "resource-limit", "periods", "A financial statement projection must contain between 1 and 5 periods.");
  }
  const mappingLines = new Map(mappingSet.lines.map((line) => [line.id, line] as const));
  const labels = new Set<string>();
  const periodIds = new Set<string>();
  let commonEntityId: string | undefined;
  let commonBookId: string | undefined;
  let commonBasisId: string | undefined;
  let commonCurrency: string | undefined;
  let commonStage: string | undefined;

  const periodInputs = input.periods.map((period, index) => {
    validatePeriodInput(period, mappingSet, mappingLines, index, issues);
    if (labels.has(period.label)) add(issues, "duplicate", "periods[" + index + "].label", "Comparative labels must be unique.");
    labels.add(period.label);
    if (periodIds.has(period.context.accountingPeriod.id)) add(issues, "duplicate", "periods[" + index + "].context.accountingPeriod.id", "Comparative periods must be unique.");
    periodIds.add(period.context.accountingPeriod.id);
    commonEntityId ??= period.context.entity.id;
    commonBookId ??= period.context.ledgerBook.id;
    commonBasisId ??= period.context.accountingBasis.id;
    commonCurrency ??= period.context.ledgerBook.functionalCurrencyCode;
    commonStage ??= period.trialBalance.stage;
    if (period.context.entity.id !== commonEntityId) add(issues, "inconsistent", "periods[" + index + "].context.entity.id", "Comparative periods must belong to one legal entity.");
    if (period.context.ledgerBook.id !== commonBookId) add(issues, "inconsistent", "periods[" + index + "].context.ledgerBook.id", "Comparative periods must use the same ledger book.");
    if (period.context.accountingBasis.id !== commonBasisId) add(issues, "inconsistent", "periods[" + index + "].context.accountingBasis.id", "Comparative periods must use the same accounting basis.");
    if (period.context.ledgerBook.functionalCurrencyCode !== commonCurrency) add(issues, "inconsistent", "periods[" + index + "].context.ledgerBook.functionalCurrencyCode", "Comparative periods must use the same functional currency.");
    if (period.trialBalance.stage !== commonStage) add(issues, "inconsistent", "periods[" + index + "].trialBalance.stage", "Comparative periods must use the same Trial Balance stage.");
    return period;
  });

  if (mappingSet.bookId !== commonBookId) add(issues, "inconsistent", "mappingSet.bookId", "Statement mappings must belong to the comparative ledger book.");
  if (mappingSet.accountingBasisId !== commonBasisId) add(issues, "inconsistent", "mappingSet.accountingBasisId", "Statement mappings must belong to the comparative accounting basis.");
  if (issues.length > 0) throw new FinancialStatementValidationError(issues);

  const firstPeriod = periodInputs[0];
  if (firstPeriod === undefined) {
    throw new FinancialStatementValidationError([{ code: "required", path: "periods", message: "At least one period is required." }]);
  }
  const columns = periodInputs.map((period) => projectColumn(period, mappingSet, mappingLines));
  const result: FinancialStatementProjection = {
    mappingSetId: mappingSet.id,
    mappingSetVersion: mappingSet.version,
    entityId: firstPeriod.context.entity.id,
    bookId: mappingSet.bookId,
    accountingBasisId: mappingSet.accountingBasisId,
    currencyCode: firstPeriod.context.ledgerBook.functionalCurrencyCode,
    stage: firstPeriod.trialBalance.stage,
    columns: Object.freeze(columns),
  };
  return Object.freeze(result);
}

function validatePeriodInput(
  period: FinancialStatementPeriodInput,
  mappingSet: FinancialStatementMappingSet,
  lines: ReadonlyMap<string, FinancialStatementLineDefinition>,
  periodIndex: number,
  issues: AccountingValidationIssue[],
): void {
  const path = "periods[" + periodIndex + "]";
  const context = period.context;
  const trialBalance = period.trialBalance;
  if (!isNonEmptyString(period.label, 128)) add(issues, "required", path + ".label", "Comparative period label is required and bounded.");
  const frameworkSelection = (period as {
    readonly frameworkSelection?: FinancialStatementPeriodInput["frameworkSelection"];
  }).frameworkSelection;
  if (frameworkSelection === undefined) {
    add(issues, "required", path + ".frameworkSelection", "An explicit framework profile and accounting-basis selection is required for each reporting period.");
  } else {
    issues.push(...validateAccountingFrameworkSelection(frameworkSelection).map((issue) => ({
      ...issue,
      path: path + ".frameworkSelection." + issue.path,
    })));
    if (frameworkSelection.accountingBasis.id !== context.accountingBasis.id ||
        frameworkSelection.accountingBasis.version !== context.accountingBasis.version) {
      add(issues, "inconsistent", path + ".frameworkSelection.accountingBasis", "Framework selection must snapshot the exact accounting-basis identifier and version resolved in the period context.");
    }
    if (frameworkSelection.entityJurisdictionCode !== context.entity.jurisdictionCode) {
      add(issues, "inconsistent", path + ".frameworkSelection.entityJurisdictionCode", "Framework selection jurisdiction must match the legal entity context.");
    }
    if (frameworkSelection.reportingPeriodStartDate !== context.accountingPeriod.startDateInclusive ||
        frameworkSelection.reportingPeriodEndDateExclusive !== context.accountingPeriod.endDateExclusive) {
      add(issues, "inconsistent", path + ".frameworkSelection", "Framework selection dates must match the selected accounting period.");
    }
  }
  if (period.chart.bookId !== context.ledgerBook.id) add(issues, "inconsistent", path + ".chart.bookId", "Chart must belong to the selected ledger book.");
  if (trialBalance.bookId !== context.ledgerBook.id) add(issues, "inconsistent", path + ".trialBalance.bookId", "Trial Balance must belong to the selected ledger book.");
  if (trialBalance.accountingPeriodId !== context.accountingPeriod.id) add(issues, "inconsistent", path + ".trialBalance.accountingPeriodId", "Trial Balance must represent the selected accounting period.");
  if (trialBalance.periodStartDateInclusive !== context.accountingPeriod.startDateInclusive ||
      trialBalance.periodEndDateExclusive !== context.accountingPeriod.endDateExclusive) {
    add(issues, "inconsistent", path + ".trialBalance", "Trial Balance period boundaries must match the selected accounting context.");
  }
  if (trialBalance.asOfDate !== context.accountingDate) add(issues, "inconsistent", path + ".trialBalance.asOfDate", "Trial Balance as-of date must match the selected context accounting date.");
  if (trialBalance.currencyCode !== context.ledgerBook.functionalCurrencyCode) add(issues, "inconsistent", path + ".trialBalance.currencyCode", "Trial Balance currency must match the book functional currency.");
  if (!trialBalance.balanced) add(issues, "inconsistent", path + ".trialBalance.balanced", "Financial statements require a reconciled Trial Balance.");
  if (trialBalance.queryScope === undefined) {
    add(issues, "missing-reference", path + ".trialBalance.queryScope", "Trial Balance query-scope metadata is required for financial reporting.");
  } else {
    if (trialBalance.queryScope.accountFilterApplied) add(issues, "inconsistent", path + ".trialBalance.queryScope.accountFilterApplied", "Account-filtered Trial Balances cannot be used for full financial statements.");
    if (trialBalance.queryScope.dimensionFilterCount > 0) add(issues, "inconsistent", path + ".trialBalance.queryScope.dimensionFilterCount", "Dimension-filtered Trial Balances cannot be used for full financial statements.");
  }
  if (!isValidAccountingDate(period.chart.effectiveFrom) || period.chart.effectiveFrom > trialBalance.asOfDate ||
      (period.chart.effectiveToExclusive !== undefined && trialBalance.asOfDate >= period.chart.effectiveToExclusive)) {
    add(issues, "out-of-range", path + ".chart", "Selected chart version must be effective on the Trial Balance as-of date.");
  }

  issues.push(...validateChartOfAccountsDefinition(period.chart, context.ledgerBook).map((issue) => ({ ...issue, path: path + ".chart." + issue.path })));
  const accounts = new Map<string, AccountDefinition>(period.chart.accounts.map((account) => [account.id, account] as const));
  const mappings = mappingSet.accountMappings.filter((mapping) => mapping.chartOfAccountsId === period.chart.id);
  const exclusions = mappingSet.excludedAccounts.filter((exclusion) => exclusion.chartOfAccountsId === period.chart.id);
  const mappedAccountIds = new Set(mappings.map((mapping) => mapping.accountId));
  const excludedAccountIds = new Set(exclusions.map((exclusion) => exclusion.accountId));
  period.chart.accounts.forEach((account, accountIndex) => {
    if (account.postingBehavior !== "postable") return;
    if (!mappedAccountIds.has(account.id) && !excludedAccountIds.has(account.id)) {
      add(issues, "missing-reference", path + ".chart.accounts[" + accountIndex + "]", "Postable account " + account.code + " has no statement mapping or explicit exclusion for this chart version.");
    }
  });
  const hasOpeningCash = mappings.some((mapping) => lines.get(mapping.lineId)?.cashFlowRole === "opening-cash");
  const hasClosingCash = mappings.some((mapping) => lines.get(mapping.lineId)?.cashFlowRole === "closing-cash");
  if (!hasOpeningCash) add(issues, "missing-reference", path + ".mappingSet.accountMappings", "At least one opening-cash account mapping is required for the selected chart version.");
  if (!hasClosingCash) add(issues, "missing-reference", path + ".mappingSet.accountMappings", "At least one closing-cash account mapping is required for the selected chart version.");
  period.trialBalance.rows.forEach((row, rowIndex) => {
    const account = accounts.get(row.accountId);
    if (account === undefined || account.postingBehavior !== "postable") {
      add(issues, "missing-reference", path + ".trialBalance.rows[" + rowIndex + "].accountId", "Trial Balance row must resolve to a postable account in the selected chart.");
    }
  });
  mappings.forEach((mapping, mappingIndex) => {
    const account = accounts.get(mapping.accountId);
    if (account === undefined || account.postingBehavior !== "postable") {
      add(issues, "missing-reference", path + ".mappingSet.accountMappings[" + mappingIndex + "].accountId", "Statement account mapping must resolve to a postable account in the selected chart.");
    }
    if (!lines.has(mapping.lineId)) add(issues, "missing-reference", path + ".mappingSet.accountMappings[" + mappingIndex + "].lineId", "Mapped statement line is missing.");
  });
  exclusions.forEach((exclusion, exclusionIndex) => {
    if (!accounts.has(exclusion.accountId)) add(issues, "missing-reference", path + ".mappingSet.excludedAccounts[" + exclusionIndex + "].accountId", "Excluded account must exist in the selected chart.");
  });

  if (period.cashFlowMovements.length > FINANCIAL_REPORTING_LIMITS.maxCashFlowMovementsPerPeriod) {
    add(issues, "resource-limit", path + ".cashFlowMovements", "Period contains too many cash-flow movements.");
  }
  if (period.notes.length > FINANCIAL_REPORTING_LIMITS.maxNotesPerPeriod) add(issues, "resource-limit", path + ".notes", "Period contains too many note references.");
  if (period.policyReferences.length > FINANCIAL_REPORTING_LIMITS.maxPoliciesPerPeriod) add(issues, "resource-limit", path + ".policyReferences", "Period contains too many policy references.");

  const policyIds = new Set<string>();
  period.policyReferences.forEach((policy, policyIndex) => {
    issues.push(...validateAccountingPolicyReference(policy).map((issue) => ({ ...issue, path: path + ".policyReferences[" + policyIndex + "]." + issue.path })));
    if (policyIds.has(policy.id)) add(issues, "duplicate", path + ".policyReferences[" + policyIndex + "].id", "Policy reference IDs must be unique within the period.");
    policyIds.add(policy.id);
    if (policy.status !== "approved") add(issues, "inconsistent", path + ".policyReferences[" + policyIndex + "].status", "Only approved policy references may support financial statements.");
    if (policy.entityId !== context.entity.id || policy.bookId !== context.ledgerBook.id ||
        policy.accountingBasisId !== context.accountingBasis.id) {
      add(issues, "inconsistent", path + ".policyReferences[" + policyIndex + "]", "Policy scope must match the reporting entity, book, and basis.");
    }
    if (policy.effectiveFrom > trialBalance.asOfDate ||
        (policy.effectiveToExclusive !== undefined && trialBalance.asOfDate >= policy.effectiveToExclusive)) {
      add(issues, "out-of-range", path + ".policyReferences[" + policyIndex + "]", "Policy reference must be effective on the reporting as-of date.");
    }
  });

  const noteIds = new Set<string>();
  period.notes.forEach((note, noteIndex) => {
    const notePath = path + ".notes[" + noteIndex + "]";
    if (!isAccountingIdentifier(note.id)) add(issues, "invalid-format", notePath + ".id", "Note identifier is malformed.");
    if (noteIds.has(note.id)) add(issues, "duplicate", notePath + ".id", "Note identifiers must be unique.");
    noteIds.add(note.id);
    if (!isNonEmptyString(note.number, 32) || !isNonEmptyString(note.title, 256)) add(issues, "required", notePath, "Note number and title are required and bounded.");
    validateSource(note.source, notePath + ".source", issues);
    if (note.relatedLineIds.length > FINANCIAL_REPORTING_LIMITS.maxNoteLineReferences ||
        note.policyReferenceIds.length > FINANCIAL_REPORTING_LIMITS.maxNotePolicyReferences) {
      add(issues, "resource-limit", notePath, "Note line or policy reference count exceeds the configured limit.");
    }
    if (new Set(note.relatedLineIds).size !== note.relatedLineIds.length ||
        new Set(note.policyReferenceIds).size !== note.policyReferenceIds.length) {
      add(issues, "duplicate", notePath, "Note line and policy references must be unique.");
    }
    note.relatedLineIds.forEach((id, index) => {
      if (!lines.has(id)) add(issues, "missing-reference", notePath + ".relatedLineIds[" + index + "]", "Note references an unknown statement line.");
    });
    note.policyReferenceIds.forEach((id, index) => {
      if (!policyIds.has(id)) add(issues, "missing-reference", notePath + ".policyReferenceIds[" + index + "]", "Note references a policy not supplied for this period.");
    });
  });

  const movementIds = new Set<string>();
  period.cashFlowMovements.forEach((movement, movementIndex) => {
    const movementPath = path + ".cashFlowMovements[" + movementIndex + "]";
    if (!isAccountingIdentifier(movement.id)) add(issues, "invalid-format", movementPath + ".id", "Cash-flow movement ID is malformed.");
    if (movementIds.has(movement.id)) add(issues, "duplicate", movementPath + ".id", "Cash-flow movement IDs must be unique.");
    movementIds.add(movement.id);
    const line = lines.get(movement.lineId);
    const isActivityLine = line?.statementType === "cash-flow-statement" &&
      (line.cashFlowRole === "operating" || line.cashFlowRole === "investing" || line.cashFlowRole === "financing");
    if (!isActivityLine) {
      add(issues, "inconsistent", movementPath + ".lineId", "Cash-flow movement must target an operating, investing, or financing line.");
    }
    if (!(movement.amount instanceof MajikMoney) || movement.amount.toMinorBigInt() <= 0n ||
        movement.amount.currency.code !== context.ledgerBook.functionalCurrencyCode) {
      add(issues, "invalid-value", movementPath + ".amount", "Cash-flow movement must be a positive MajikMoney amount in the book functional currency.");
    }
    if (movement.direction !== "inflow" && movement.direction !== "outflow") add(issues, "unsupported-value", movementPath + ".direction", "Cash-flow direction must be inflow or outflow.");
    validateSource(movement.source, movementPath + ".source", issues);
  });
}

function validateSource(source: AccountingSourceReference, path: string, issues: AccountingValidationIssue[]): void {
  if (!isNonEmptyString(source.system, 128) || !isNonEmptyString(source.type, 128) || !isNonEmptyString(source.identifier, 256)) {
    add(issues, "required", path, "Source reference requires bounded system, type, and identifier fields.");
  }
  if (source.version !== undefined && !isNonEmptyString(source.version, 128)) {
    add(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded.");
  }
}

function projectColumn(
  period: FinancialStatementPeriodInput,
  mappingSet: FinancialStatementMappingSet,
  lineById: ReadonlyMap<string, FinancialStatementLineDefinition>,
): FinancialStatementProjectionColumn {
  const currencyCode = period.context.ledgerBook.functionalCurrencyCode;
  const rowsByAccount = new Map<string, TrialBalanceRowAccumulator>();
  period.trialBalance.rows.forEach((row) => {
    const accumulator = rowsByAccount.get(row.accountId) ?? {
      openingDebit: 0n,
      openingCredit: 0n,
      periodDebit: 0n,
      periodCredit: 0n,
      endingDebit: 0n,
      endingCredit: 0n,
    };
    accumulator.openingDebit += row.openingDebitBalance.toMinorBigInt();
    accumulator.openingCredit += row.openingCreditBalance.toMinorBigInt();
    accumulator.periodDebit += row.periodDebitMovements.toMinorBigInt();
    accumulator.periodCredit += row.periodCreditMovements.toMinorBigInt();
    accumulator.endingDebit += row.debitBalance.toMinorBigInt();
    accumulator.endingCredit += row.creditBalance.toMinorBigInt();
    rowsByAccount.set(row.accountId, accumulator);
  });

  const lineAmounts = new Map<string, bigint>();
  const lineSources = new Map<string, FinancialStatementAccountSource[]>();
  const movementsByLine = new Map<string, { amount: bigint; sources: AccountingSourceReference[] }>();
  const accountMappings = mappingSet.accountMappings.filter((mapping) => mapping.chartOfAccountsId === period.chart.id);
  for (const mapping of accountMappings) {
    const row = rowsByAccount.get(mapping.accountId);
    const signed = row === undefined ? 0n : balanceForBasis(row, mapping.amountBasis);
    const presented = mapping.positiveSide === "debit" ? signed : -signed;
    lineAmounts.set(mapping.lineId, (lineAmounts.get(mapping.lineId) ?? 0n) + presented);
    const sources = lineSources.get(mapping.lineId) ?? [];
    sources.push({
      chartOfAccountsId: mapping.chartOfAccountsId,
      accountId: mapping.accountId,
      amountBasis: mapping.amountBasis,
      positiveSide: mapping.positiveSide,
    });
    lineSources.set(mapping.lineId, sources);
  }
  for (const movement of period.cashFlowMovements) {
    const amount = movement.amount.toMinorBigInt() * (movement.direction === "inflow" ? 1n : -1n);
    const accumulator = movementsByLine.get(movement.lineId) ?? { amount: 0n, sources: [] };
    accumulator.amount += amount;
    accumulator.sources.push(movement.source);
    movementsByLine.set(movement.lineId, accumulator);
  }
  for (const [lineId, movement] of movementsByLine) {
    lineAmounts.set(lineId, (lineAmounts.get(lineId) ?? 0n) + movement.amount);
  }

  const childLines = new Map<string, FinancialStatementLineDefinition[]>();
  mappingSet.lines.forEach((line) => {
    if (line.parentLineId === undefined) return;
    const set = childLines.get(line.parentLineId) ?? [];
    set.push(line);
    childLines.set(line.parentLineId, set);
  });
  for (const values of childLines.values()) values.sort(compareLine);

  const aggregationCache = new Map<string, bigint>();
  const aggregateLine = (line: FinancialStatementLineDefinition): bigint => {
    const cached = aggregationCache.get(line.id);
    if (cached !== undefined) return cached;
    if (line.kind === "detail") {
      const direct = lineAmounts.get(line.id) ?? 0n;
      aggregationCache.set(line.id, direct);
      return direct;
    }
    const total = (childLines.get(line.id) ?? []).reduce((sum, child) => sum + aggregateLine(child), 0n);
    aggregationCache.set(line.id, total);
    return total;
  };

  const statements: FinancialStatementProjectionStatement[] = STATEMENT_ORDER.map((statementType) => {
    const statementLines = mappingSet.lines.filter((line) => line.statementType === statementType).sort(compareLine);
    const values: FinancialStatementLineValue[] = statementLines.map((line) => {
      const magnitude = line.kind === "heading" ? undefined : aggregateLine(line);
      const movementSources = movementsByLine.get(line.id)?.sources ?? [];
      const accountSources = lineSources.get(line.id) ?? [];
      return Object.freeze({
        id: line.id,
        code: line.code,
        label: line.label,
        kind: line.kind,
        ...(magnitude === undefined ? {} : { amount: financialAmount(magnitude, currencyCode) }),
        sourceAccounts: Object.freeze(accountSources.map((source) => Object.freeze({ ...source }))),
        sourceReferences: Object.freeze(movementSources.map((source) => Object.freeze({ ...source }))),
      });
    });
    const valueById = new Map(values.map((value) => [value.id, value] as const));
    const reconciliations: FinancialStatementReconciliation[] = [];
    for (const rule of mappingSet.reconciliationRules.filter((candidate) => candidate.statementType === statementType)) {
      const left = sumLineValues(rule.leftLineIds, valueById);
      const right = sumLineValues(rule.rightLineIds, valueById);
      reconciliations.push(Object.freeze({
        rule: rule.id,
        leftSignedMinorUnits: left.toString(),
        rightSignedMinorUnits: right.toString(),
        reconciled: left === right,
      }));
    }
    if (statementType === "cash-flow-statement") {
      const opening = sumLinesByCashRole(statementLines, "opening-cash", aggregateLine);
      const activity = (["operating", "investing", "financing"] as const)
        .reduce((sum, role) => sum + sumLinesByCashRole(statementLines, role, aggregateLine), 0n);
      const closing = sumLinesByCashRole(statementLines, "closing-cash", aggregateLine);
      const expectedClosing = opening + activity;
      reconciliations.push(Object.freeze({
        rule: "cash-flow",
        leftSignedMinorUnits: expectedClosing.toString(),
        rightSignedMinorUnits: closing.toString(),
        reconciled: expectedClosing === closing,
      }));
    }
    return Object.freeze({
      statementType,
      lines: Object.freeze(values),
      reconciliations: Object.freeze(reconciliations),
    });
  });

  const source: FinancialStatementTrialBalanceSource = Object.freeze({
    entityId: period.context.entity.id,
    bookId: period.trialBalance.bookId,
    accountingBasisId: period.context.accountingBasis.id,
    accountingPeriodId: period.trialBalance.accountingPeriodId,
    periodStartDateInclusive: period.trialBalance.periodStartDateInclusive,
    periodEndDateExclusive: period.trialBalance.periodEndDateExclusive,
    asOfDate: period.trialBalance.asOfDate,
    stage: period.trialBalance.stage,
    chartOfAccountsId: period.chart.id,
    currencyCode: period.trialBalance.currencyCode,
    includedPostingCount: period.trialBalance.includedPostingCount,
  });
  const notes = period.notes.map((note) => freezeNote(note));
  const policies = period.policyReferences.map((policy) => cloneAndFreeze(policy));
  return Object.freeze({
    label: period.label,
    trialBalanceSource: source,
    frameworkSelection: cloneAndFreeze(period.frameworkSelection),
    statements: Object.freeze(statements),
    notes: Object.freeze(notes),
    excludedAccounts: Object.freeze(mappingSet.excludedAccounts
      .filter((exclusion) => exclusion.chartOfAccountsId === period.chart.id)
      .map((exclusion) => Object.freeze({ ...exclusion }))),
    policyReferences: Object.freeze(policies),
  });
}

interface TrialBalanceRowAccumulator {
  openingDebit: bigint;
  openingCredit: bigint;
  periodDebit: bigint;
  periodCredit: bigint;
  endingDebit: bigint;
  endingCredit: bigint;
}

function balanceForBasis(row: TrialBalanceRowAccumulator, basis: FinancialStatementAmountBasis): bigint {
  switch (basis) {
    case "opening-balance":
      return row.openingDebit - row.openingCredit;
    case "period-movement":
      return row.periodDebit - row.periodCredit;
    case "ending-balance":
      return row.endingDebit - row.endingCredit;
  }
}

function financialAmount(minorUnits: bigint, currencyCode: FinancialStatementAmount["currencyCode"]): FinancialStatementAmount {
  const sign = minorUnits > 0n ? "positive" : minorUnits < 0n ? "negative" : "zero";
  const magnitude = minorUnits < 0n ? -minorUnits : minorUnits;
  return Object.freeze({
    currencyCode,
    magnitude: MajikMoney.fromMinor(magnitude.toString(), currencyCode),
    sign,
    signedMinorUnits: minorUnits.toString(),
  });
}

function sumLineValues(
  ids: readonly string[],
  values: ReadonlyMap<string, FinancialStatementLineValue>,
): bigint {
  return ids.reduce((sum, id) => {
    const amount = values.get(id)?.amount;
    return sum + (amount === undefined ? 0n : BigInt(amount.signedMinorUnits));
  }, 0n);
}

function sumLinesByCashRole(
  lines: readonly FinancialStatementLineDefinition[],
  role: NonNullable<FinancialStatementLineDefinition["cashFlowRole"]>,
  aggregateLine: (line: FinancialStatementLineDefinition) => bigint,
): bigint {
  return lines.filter((line) => line.cashFlowRole === role).reduce((sum, line) => sum + aggregateLine(line), 0n);
}

function compareLine(left: FinancialStatementLineDefinition, right: FinancialStatementLineDefinition): number {
  return left.displayOrder - right.displayOrder || left.id.localeCompare(right.id);
}

function freezeNote(note: FinancialStatementNote): FinancialStatementNote {
  return Object.freeze({
    ...note,
    source: Object.freeze({ ...note.source }),
    relatedLineIds: Object.freeze([...note.relatedLineIds]),
    policyReferenceIds: Object.freeze([...note.policyReferenceIds]),
  });
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

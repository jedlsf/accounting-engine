import { MajikMoney } from "@thezelijah/majik-money";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
  isValidAccountingInstant,
  validateAuditMetadata,
} from "../common/validation.js";
import type {
  AccountingActorReference,
  AccountingSourceReference,
} from "../common/audit.js";
import type { AccountingValidationIssue } from "../common/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type {
  FinancialStatementLineValue,
  FinancialStatementNote,
  FinancialStatementProjection,
  FinancialStatementProjectionColumn,
  FinancialStatementProjectionStatement,
} from "../financial-reporting/types.js";
import type {
  DisclosureAssemblyInput,
  DisclosureMeasurement,
  DisclosureSection,
} from "./types.js";
import { NOTES_AND_DISCLOSURES_LIMITS } from "./types.js";

const ACTOR_KINDS = ["user", "system", "service", "integration"] as const;
const SECTION_KINDS = [
  "calculated-schedule",
  "externally-supplied",
  "professional-judgment",
  "unsupported",
] as const;

/** Validates report linkage, note coverage, evidence, values, review metadata and resource bounds. */
export function validateDisclosureAssemblyInput(
  input: DisclosureAssemblyInput,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === undefined || input === null || typeof input !== "object") {
    add(issues, "required", "input", "Disclosure assembly input must be an object.");
    return Object.freeze(issues);
  }
  if (!isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Disclosure-assembly identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Assembly version must be a positive safe integer.");

  if (
    !isRecord(input.audit) ||
    !isRecord(input.audit.createdBy) ||
    !isRecord(input.audit.source)
  ) {
    add(issues, "required", "audit", "Assembly creation provenance, actor and source must be objects.");
  } else {
    issues.push(...validateAuditMetadata(input.audit));
  }

  const projection: FinancialStatementProjection = input.projection;
  if (projection === undefined || projection === null || typeof projection !== "object") {
    add(issues, "required", "projection", "A complete Financial Reporting projection is required.");
    return Object.freeze(issues);
  }
  if (!isAccountingIdentifier(projection.mappingSetId)) add(issues, "invalid-format", "projection.mappingSetId", "Financial statement mapping-set identifier is malformed.");
  if (!isPositiveSafeInteger(projection.mappingSetVersion)) add(issues, "out-of-range", "projection.mappingSetVersion", "Mapping-set version must be a positive safe integer.");
  if (!isAccountingIdentifier(projection.entityId)) add(issues, "invalid-format", "projection.entityId", "Projection entity identifier is malformed.");
  if (!isAccountingIdentifier(projection.bookId)) add(issues, "invalid-format", "projection.bookId", "Projection book identifier is malformed.");
  if (!isAccountingIdentifier(projection.accountingBasisId)) add(issues, "invalid-format", "projection.accountingBasisId", "Projection accounting-basis identifier is malformed.");
  if (!isNonEmptyString(projection.currencyCode, 8)) add(issues, "required", "projection.currencyCode", "Projection functional currency is required.");
  if (!Array.isArray(projection.columns) || projection.columns.length === 0) {
    add(issues, "required", "projection.columns", "Projection must contain at least one comparative column.");
    return Object.freeze(issues);
  }
  if (projection.columns.length > NOTES_AND_DISCLOSURES_LIMITS.maxProjectionColumns) {
    add(issues, "resource-limit", "projection.columns", "Projection contains more comparative columns than the supported maximum.");
  }
  if (!Number.isSafeInteger(input.columnIndex) || input.columnIndex < 0 || input.columnIndex >= projection.columns.length) {
    add(issues, "out-of-range", "columnIndex", "Selected column index must identify an existing projection column.");
    return Object.freeze(issues);
  }
  const column: FinancialStatementProjectionColumn | undefined = projection.columns[input.columnIndex];
  if (column === undefined || column === null || typeof column !== "object") {
    add(issues, "required", "projection.columns[" + input.columnIndex + "]", "Selected projection column must be an object.");
    return Object.freeze(issues);
  }
  if (!isNonEmptyString(column.label, NOTES_AND_DISCLOSURES_LIMITS.maxTitleLength)) {
    add(issues, "required", "column.label", "Report column label is required and bounded.");
  }

  const source = column.trialBalanceSource;
  if (source === undefined || source === null) {
    add(issues, "required", "column.trialBalanceSource", "Trial Balance source metadata is required.");
    return Object.freeze(issues);
  }
  for (const [field, value] of [
    ["entityId", source.entityId],
    ["bookId", source.bookId],
    ["accountingBasisId", source.accountingBasisId],
    ["accountingPeriodId", source.accountingPeriodId],
    ["chartOfAccountsId", source.chartOfAccountsId],
  ] as const) {
    if (!isAccountingIdentifier(value)) add(issues, "invalid-format", "column.trialBalanceSource." + field, "Report source identifier is malformed.");
  }

  if (projection.entityId !== source.entityId) add(issues, "inconsistent", "projection.entityId", "Projection entity must match the selected column Trial Balance source.");
  if (projection.bookId !== source.bookId) add(issues, "inconsistent", "projection.bookId", "Projection book must match the selected column Trial Balance source.");
  if (projection.accountingBasisId !== source.accountingBasisId) add(issues, "inconsistent", "projection.accountingBasisId", "Projection accounting basis must match the selected column Trial Balance source.");
  if (projection.currencyCode !== source.currencyCode) add(issues, "inconsistent", "projection.currencyCode", "Projection functional currency must match the selected column Trial Balance source.");
  if (projection.stage !== source.stage) add(issues, "inconsistent", "projection.stage", "Projection Trial Balance stage must match the selected column Trial Balance source.");
  if (!isValidAccountingDate(source.periodStartDateInclusive)) add(issues, "invalid-format", "column.trialBalanceSource.periodStartDateInclusive", "Period start must be a valid accounting date.");
  if (!isValidAccountingDate(source.periodEndDateExclusive)) add(issues, "invalid-format", "column.trialBalanceSource.periodEndDateExclusive", "Exclusive period end must be a valid accounting date.");
  if (!isValidAccountingDate(source.asOfDate)) add(issues, "invalid-format", "column.trialBalanceSource.asOfDate", "Report as-of date must be a valid accounting date.");
  if (!isNonEmptyString(source.currencyCode, 8)) add(issues, "required", "column.trialBalanceSource.currencyCode", "Functional currency code is required.");
  if (!Number.isSafeInteger(source.includedPostingCount) || source.includedPostingCount < 0) {
    add(issues, "out-of-range", "column.trialBalanceSource.includedPostingCount", "Included posting count must be a non-negative safe integer.");
  }
  if (source.periodStartDateInclusive >= source.periodEndDateExclusive) {
    add(issues, "inconsistent", "column.trialBalanceSource", "Report period must have an inclusive start before its exclusive end.");
  }
  if (source.asOfDate < source.periodStartDateInclusive || source.asOfDate >= source.periodEndDateExclusive) {
    add(issues, "inconsistent", "column.trialBalanceSource.asOfDate", "Report as-of date must fall within the selected accounting period.");
  }

  validateFrameworkSelection(
    column.frameworkSelection,
    source.accountingBasisId,
    source.periodStartDateInclusive,
    source.periodEndDateExclusive,
    issues,
  );
  if (!Array.isArray(column.statements)) {
    add(issues, "required", "column.statements", "Generated statement snapshots are required.");
    return Object.freeze(issues);
  }

  const statementLineIds = new Set<string>();
  let statementLineCount = 0;
  column.statements.forEach((statement: FinancialStatementProjectionStatement, statementIndex: number) => {
    if (statement === undefined || statement === null || typeof statement !== "object") {
      add(issues, "required", "column.statements[" + statementIndex + "]", "Statement projection must be an object.");
      return;
    }
    if (!Array.isArray(statement.lines)) {
      add(issues, "required", "column.statements[" + statementIndex + "].lines", "Statement lines must be an array.");
      return;
    }
    const remainingStatementLines = Math.max(0, NOTES_AND_DISCLOSURES_LIMITS.maxStatementLines - statementLineCount);
    if (statement.lines.length > remainingStatementLines) {
      add(issues, "resource-limit", "column.statements[" + statementIndex + "].lines", "Selected column contains more statement lines than the supported maximum.");
    }
    const linesToValidate = statement.lines.slice(0, remainingStatementLines);
    statementLineCount += linesToValidate.length;
    linesToValidate.forEach((line: FinancialStatementLineValue, lineIndex: number) => {
      const path = "column.statements[" + statementIndex + "].lines[" + lineIndex + "]";
      if (line === undefined || line === null || typeof line !== "object") {
        add(issues, "required", path, "Statement line must be an object.");
        return;
      }
      if (!isAccountingIdentifier(line.id)) add(issues, "invalid-format", path + ".id", "Statement line identifier is malformed.");
      if (statementLineIds.has(line.id)) add(issues, "duplicate", path + ".id", "Statement line identifiers must be unique across the selected column.");
      statementLineIds.add(line.id);
      if (!isNonEmptyString(line.code, NOTES_AND_DISCLOSURES_LIMITS.maxCodeLength)) add(issues, "required", path + ".code", "Statement line code is required and bounded.");
      if (!isNonEmptyString(line.label, NOTES_AND_DISCLOSURES_LIMITS.maxTitleLength)) add(issues, "required", path + ".label", "Statement line label is required and bounded.");
    });
  });

  const policyIds = new Set<string>();
  if (!Array.isArray(column.policyReferences)) {
    add(issues, "required", "column.policyReferences", "Policy-reference snapshots must be an array.");
  } else {
    if (column.policyReferences.length > NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferences) {
      add(issues, "resource-limit", "column.policyReferences", "Selected column contains more policy snapshots than the supported maximum.");
    }
    column.policyReferences.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferences).forEach((policy: AccountingPolicyReference, index: number) => {
      if (policy === undefined || policy === null || typeof policy !== "object") {
        add(issues, "required", "column.policyReferences[" + index + "]", "Policy reference must be an object.");
        return;
      }
      if (!isAccountingIdentifier(policy.id)) add(issues, "invalid-format", "column.policyReferences[" + index + "].id", "Policy-reference identifier is malformed.");
      if (policyIds.has(policy.id)) add(issues, "duplicate", "column.policyReferences[" + index + "].id", "Policy-reference identifiers must be unique in the report column.");
      policyIds.add(policy.id);
    });
  }

  const noteMetadataById = new Map<string, (typeof column.notes)[number]>();
  if (!Array.isArray(column.notes)) {
    add(issues, "required", "column.notes", "Financial Reporting note metadata must be an array.");
  } else {
    if (column.notes.length > NOTES_AND_DISCLOSURES_LIMITS.maxNotes) {
      add(issues, "resource-limit", "column.notes", "Report column contains too many note metadata records.");
    }
    column.notes.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxNotes).forEach((note: FinancialStatementNote, index: number) => {
      const path = "column.notes[" + index + "]";
      if (note === undefined || note === null || typeof note !== "object") {
        add(issues, "required", path, "Financial Reporting note metadata must be an object.");
        return;
      }
      if (!isAccountingIdentifier(note.id)) add(issues, "invalid-format", path + ".id", "Financial statement note identifier is malformed.");
      if (noteMetadataById.has(note.id)) add(issues, "duplicate", path + ".id", "Financial statement note identifiers must be unique.");
      noteMetadataById.set(note.id, note);
      if (!isNonEmptyString(note.number, 32) || !isNonEmptyString(note.title, NOTES_AND_DISCLOSURES_LIMITS.maxTitleLength)) {
        add(issues, "required", path, "Note number and title are required and bounded.");
      }
      validateSourceReference(note.source, path + ".source", issues);
      validateKnownReferences(note.relatedLineIds, statementLineIds, path + ".relatedLineIds", NOTES_AND_DISCLOSURES_LIMITS.maxLineReferencesPerSection, issues);
      validateKnownReferences(note.policyReferenceIds, policyIds, path + ".policyReferenceIds", NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferencesPerSection, issues);
    });
  }

  if (!Array.isArray(input.notes)) {
    add(issues, "required", "notes", "Disclosure note inputs must be an array.");
    return Object.freeze(issues);
  }
  if (input.notes.length > NOTES_AND_DISCLOSURES_LIMITS.maxNotes) {
    add(issues, "resource-limit", "notes", "Assembly contains too many note inputs.");
  }
  const suppliedNoteIds = new Set<string>();
  const sectionIds = new Set<string>();
  const measurementIds = new Set<string>();
  let sectionCount = 0;
  let measurementCount = 0;

  input.notes.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxNotes).forEach((noteInput, noteIndex) => {
    const notePath = "notes[" + noteIndex + "]";
    if (noteInput === undefined || noteInput === null || typeof noteInput !== "object") {
      add(issues, "required", notePath, "Disclosure note input must be an object.");
      return;
    }
    if (!isAccountingIdentifier(noteInput.noteId)) add(issues, "invalid-format", notePath + ".noteId", "Financial statement note identifier is malformed.");
    if (suppliedNoteIds.has(noteInput.noteId)) add(issues, "duplicate", notePath + ".noteId", "Each note metadata record may be assembled only once.");
    suppliedNoteIds.add(noteInput.noteId);
    if (!noteMetadataById.has(noteInput.noteId)) {
      add(issues, "missing-reference", notePath + ".noteId", "Note input does not match a note in the selected report column.");
    }
    if (!Array.isArray(noteInput.sections) || noteInput.sections.length === 0) {
      add(issues, "required", notePath + ".sections", "Every included note must contain at least one disclosure section.");
      return;
    }
    const remainingSections = Math.max(0, NOTES_AND_DISCLOSURES_LIMITS.maxSections - sectionCount);
    if (noteInput.sections.length > remainingSections) {
      add(issues, "resource-limit", notePath + ".sections", "Assembly contains too many disclosure sections.");
    }
    const sectionsToValidate = noteInput.sections.slice(0, remainingSections);
    sectionCount += sectionsToValidate.length;
    sectionsToValidate.forEach((section: DisclosureSection, sectionIndex: number) => {
      const sectionPath = notePath + ".sections[" + sectionIndex + "]";
      if (section === undefined || section === null || typeof section !== "object") {
        add(issues, "required", sectionPath, "Disclosure section must be an object.");
        return;
      }
      const noteMetadata = noteMetadataById.get(noteInput.noteId);
      measurementCount += validateSection(
        section,
        sectionPath,
        statementLineIds,
        new Set((noteMetadata?.relatedLineIds ?? []).slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxLineReferencesPerSection)),
        policyIds,
        new Set((noteMetadata?.policyReferenceIds ?? []).slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferencesPerSection)),
        sectionIds,
        measurementIds,
        source.currencyCode,
        Math.max(0, NOTES_AND_DISCLOSURES_LIMITS.maxMeasurements - measurementCount),
        issues,
      );
    });
  });

  for (const noteId of noteMetadataById.keys()) {
    if (!suppliedNoteIds.has(noteId)) {
      add(issues, "missing-reference", "notes", "Every note metadata record in the selected report column must appear exactly once in the assembly.");
    }
  }
  if (sectionCount > NOTES_AND_DISCLOSURES_LIMITS.maxSections) {
    add(issues, "resource-limit", "notes", "Assembly contains too many disclosure sections.");
  }
  if (measurementCount > NOTES_AND_DISCLOSURES_LIMITS.maxMeasurements) {
    add(issues, "resource-limit", "notes", "Assembly contains too many calculated measurements.");
  }

  return Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
}

function validateFrameworkSelection(
  selection: DisclosureAssemblyInput["projection"]["columns"][number]["frameworkSelection"],
  sourceBasisId: string,
  sourcePeriodStart: string,
  sourcePeriodEnd: string,
  issues: AccountingValidationIssue[],
): void {
  if (selection === undefined || selection === null) {
    add(issues, "required", "column.frameworkSelection", "An exact framework and accounting-basis selection snapshot is required.");
    return;
  }
  if (selection.profile === undefined || selection.profile === null) {
    add(issues, "required", "column.frameworkSelection.profile", "Framework profile snapshot is required.");
    return;
  }
  if (selection.accountingBasis === undefined || selection.accountingBasis === null) {
    add(issues, "required", "column.frameworkSelection.accountingBasis", "Accounting-basis snapshot is required.");
    return;
  }
  if (!isAccountingIdentifier(selection.profile.id)) add(issues, "invalid-format", "column.frameworkSelection.profile.id", "Framework profile identifier is malformed.");
  if (!isPositiveSafeInteger(selection.profile.version)) add(issues, "out-of-range", "column.frameworkSelection.profile.version", "Framework profile version must be positive.");
  if (!isAccountingIdentifier(selection.accountingBasis.id)) add(issues, "invalid-format", "column.frameworkSelection.accountingBasis.id", "Accounting-basis identifier is malformed.");
  if (!isPositiveSafeInteger(selection.accountingBasis.version)) add(issues, "out-of-range", "column.frameworkSelection.accountingBasis.version", "Accounting-basis version must be positive.");
  if (!isNonEmptyString(selection.entityJurisdictionCode, 32)) add(issues, "required", "column.frameworkSelection.entityJurisdictionCode", "Framework selection jurisdiction is required.");
  if (!isValidAccountingDate(selection.reportingPeriodStartDate)) add(issues, "invalid-format", "column.frameworkSelection.reportingPeriodStartDate", "Framework selection period start is invalid.");
  if (!isValidAccountingDate(selection.reportingPeriodEndDateExclusive)) add(issues, "invalid-format", "column.frameworkSelection.reportingPeriodEndDateExclusive", "Framework selection exclusive period end is invalid.");
  if (selection.accountingBasis.id !== sourceBasisId) {
    add(issues, "inconsistent", "column.frameworkSelection.accountingBasis.id", "Framework selection accounting basis must match the Trial Balance source.");
  }
  if (selection.reportingPeriodStartDate !== sourcePeriodStart) {
    add(issues, "inconsistent", "column.frameworkSelection.reportingPeriodStartDate", "Framework selection start date must match the Trial Balance source period.");
  }
  if (selection.reportingPeriodEndDateExclusive !== sourcePeriodEnd) {
    add(issues, "inconsistent", "column.frameworkSelection.reportingPeriodEndDateExclusive", "Framework selection end date must match the Trial Balance source period.");
  }
}

function validateSection(
  section: DisclosureSection,
  path: string,
  lineIds: ReadonlySet<string>,
  noteLineIds: ReadonlySet<string>,
  policyIds: ReadonlySet<string>,
  notePolicyIds: ReadonlySet<string>,
  sectionIds: Set<string>,
  measurementIds: Set<string>,
  currencyCode: string,
  remainingMeasurements: number,
  issues: AccountingValidationIssue[],
): number {
  let validatedMeasurements = 0;
  if (!isAccountingIdentifier(section.id)) add(issues, "invalid-format", path + ".id", "Disclosure section identifier is malformed.");
  if (sectionIds.has(section.id)) add(issues, "duplicate", path + ".id", "Disclosure section identifiers must be unique across the assembly.");
  sectionIds.add(section.id);
  if (!isNonEmptyString(section.code, NOTES_AND_DISCLOSURES_LIMITS.maxCodeLength)) add(issues, "required", path + ".code", "Disclosure section code is required and bounded.");
  if (!isNonEmptyString(section.title, NOTES_AND_DISCLOSURES_LIMITS.maxTitleLength)) add(issues, "required", path + ".title", "Disclosure section title is required and bounded.");
  validateKnownReferences(section.relatedLineIds, lineIds, path + ".relatedLineIds", NOTES_AND_DISCLOSURES_LIMITS.maxLineReferencesPerSection, issues);
  validateKnownReferences(section.policyReferenceIds, policyIds, path + ".policyReferenceIds", NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferencesPerSection, issues);
  if (Array.isArray(section.relatedLineIds)) {
    for (const lineId of section.relatedLineIds.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxLineReferencesPerSection)) {
      if (!noteLineIds.has(lineId)) add(issues, "inconsistent", path + ".relatedLineIds", "Section line references must remain within the parent note's declared line scope.");
    }
  }
  if (Array.isArray(section.policyReferenceIds)) {
    for (const policyId of section.policyReferenceIds.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxPolicyReferencesPerSection)) {
      if (!notePolicyIds.has(policyId)) add(issues, "inconsistent", path + ".policyReferenceIds", "Section policy references must remain within the parent note's declared policy scope.");
    }
  }

  if (!(SECTION_KINDS as readonly string[]).includes(section.kind)) {
    add(issues, "unsupported-value", path + ".kind", "Disclosure section kind is unsupported.");
    return validatedMeasurements;
  }
  switch (section.kind) {
    case "calculated-schedule":
      if (section.calculationMethod === undefined || section.calculationMethod === null || typeof section.calculationMethod !== "object") {
        add(issues, "required", path + ".calculationMethod", "Calculation method metadata must be an object.");
        return validatedMeasurements;
      }
      if (!isNonEmptyString(section.calculationMethod.code, NOTES_AND_DISCLOSURES_LIMITS.maxCodeLength)) add(issues, "required", path + ".calculationMethod.code", "Calculation method code is required and bounded.");
      if (!isNonEmptyString(section.calculationMethod.version, NOTES_AND_DISCLOSURES_LIMITS.maxCodeLength)) add(issues, "required", path + ".calculationMethod.version", "Calculation method version is required and bounded.");
      if (!Array.isArray(section.measurements) || section.measurements.length === 0) {
        add(issues, "required", path + ".measurements", "A calculated schedule must contain at least one measurement.");
        return validatedMeasurements;
      }
      if (section.measurements.length > remainingMeasurements) {
        add(issues, "resource-limit", path + ".measurements", "Assembly contains too many calculated measurements.");
      }
      const measurementsToValidate = section.measurements.slice(0, remainingMeasurements);
      measurementsToValidate.forEach((measurement, index) => {
        if (measurement === undefined || measurement === null || typeof measurement !== "object") {
          add(issues, "required", path + ".measurements[" + index + "]", "Disclosure measurement must be an object.");
          return;
        }
        validateMeasurement(measurement, path + ".measurements[" + index + "]", measurementIds, currencyCode, issues);
      });
      validatedMeasurements = measurementsToValidate.length;
      break;
    case "externally-supplied":
      if (!isNonEmptyString(section.content, NOTES_AND_DISCLOSURES_LIMITS.maxTextLength)) add(issues, "required", path + ".content", "External disclosure content is required and bounded.");
      validateSourceReference(section.source, path + ".source", issues);
      break;
    case "professional-judgment":
      if (!isNonEmptyString(section.narrative, NOTES_AND_DISCLOSURES_LIMITS.maxTextLength)) add(issues, "required", path + ".narrative", "Professional-judgment narrative is required and bounded.");
      validateActor(section.preparedBy, path + ".preparedBy", issues);
      if (!isValidAccountingInstant(section.preparedAt)) add(issues, "invalid-format", path + ".preparedAt", "Preparation timestamp must be a valid RFC 3339 instant.");
      validateSourceReferences(section.evidenceReferences, path + ".evidenceReferences", true, issues);
      if (section.review !== undefined) {
        if (section.review === null || typeof section.review !== "object") {
          add(issues, "invalid-value", path + ".review", "Review metadata must be an object when supplied.");
        } else {
          validateActor(section.review.reviewedBy, path + ".review.reviewedBy", issues);
          if (!isValidAccountingInstant(section.review.reviewedAt)) add(issues, "invalid-format", path + ".review.reviewedAt", "Review timestamp must be a valid RFC 3339 instant.");
          if (
            isValidAccountingInstant(section.preparedAt) &&
            isValidAccountingInstant(section.review.reviewedAt) &&
            section.review.reviewedAt < section.preparedAt
          ) {
            add(issues, "inconsistent", path + ".review.reviewedAt", "Review timestamp cannot precede the preparation timestamp.");
          }
        }
      }
      break;
    case "unsupported":
      if (typeof section.required !== "boolean") add(issues, "invalid-value", path + ".required", "Unsupported-section required flag must be boolean.");
      if (!isNonEmptyString(section.reason, NOTES_AND_DISCLOSURES_LIMITS.maxTextLength)) add(issues, "required", path + ".reason", "Unsupported-section reason is required and bounded.");
      break;
  }
  return validatedMeasurements;
}

function validateMeasurement(
  measurement: DisclosureMeasurement,
  path: string,
  measurementIds: Set<string>,
  currencyCode: string,
  issues: AccountingValidationIssue[],
): void {
  if (!isAccountingIdentifier(measurement.id)) add(issues, "invalid-format", path + ".id", "Disclosure measurement identifier is malformed.");
  if (measurementIds.has(measurement.id)) add(issues, "duplicate", path + ".id", "Measurement identifiers must be unique across the assembly.");
  measurementIds.add(measurement.id);
  if (!isNonEmptyString(measurement.label, NOTES_AND_DISCLOSURES_LIMITS.maxTitleLength)) add(issues, "required", path + ".label", "Measurement label is required and bounded.");
  validateSourceReferences(measurement.sourceReferences, path + ".sourceReferences", true, issues);
  const value = measurement.value;
  if (value === undefined || value === null || typeof value !== "object") {
    add(issues, "required", path + ".value", "Measurement value must be a typed object.");
    return;
  }
  switch (value.kind) {
    case "money":
      if (!(value.magnitude instanceof MajikMoney)) {
        add(issues, "invalid-value", path + ".value.magnitude", "Money measurements must use MajikMoney.");
        return;
      }
      try {
        const minor = value.magnitude.toMinorBigInt();
        if (minor < 0n) add(issues, "invalid-value", path + ".value.magnitude", "Money magnitude must be non-negative because sign is represented separately.");
        if (value.sign === "zero" && minor !== 0n) add(issues, "inconsistent", path + ".value.sign", "Zero sign requires a zero magnitude.");
        if ((value.sign === "positive" || value.sign === "negative") && minor === 0n) add(issues, "inconsistent", path + ".value.sign", "Positive and negative signs require a non-zero magnitude.");
        if (!["positive", "negative", "zero"].includes(value.sign)) add(issues, "unsupported-value", path + ".value.sign", "Money sign is unsupported.");
        if (value.magnitude.currency.code !== currencyCode) {
          add(issues, "inconsistent", path + ".value.currency", "Money measurement currency must match the report column functional currency.");
        }
      } catch {
        add(issues, "invalid-value", path + ".value.magnitude", "Money measurement could not be read using the MajikMoney API.");
      }
      break;
    case "quantity":
      if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value.value)) add(issues, "invalid-format", path + ".value.value", "Quantity must be a canonical base-10 decimal string.");
      if (!isNonEmptyString(value.unit, NOTES_AND_DISCLOSURES_LIMITS.maxUnitLength)) add(issues, "required", path + ".value.unit", "Quantity unit is required and bounded.");
      break;
    case "text":
      if (!isNonEmptyString(value.value, NOTES_AND_DISCLOSURES_LIMITS.maxTextLength)) add(issues, "required", path + ".value.value", "Text measurement is required and bounded.");
      break;
    case "date":
      if (!isValidAccountingDate(value.value)) add(issues, "invalid-format", path + ".value.value", "Date measurement must be a valid accounting date.");
      break;
    case "boolean":
      if (typeof value.value !== "boolean") add(issues, "invalid-value", path + ".value.value", "Boolean measurement must be true or false.");
      break;
    default:
      add(issues, "unsupported-value", path + ".value", "Disclosure measurement value kind is unsupported.");
  }
}

function validateKnownReferences(
  references: readonly string[],
  allowed: ReadonlySet<string>,
  path: string,
  maximum: number,
  issues: AccountingValidationIssue[],
): void {
  if (!Array.isArray(references)) {
    add(issues, "required", path, "Reference list must be an array.");
    return;
  }
  if (references.length > maximum) add(issues, "resource-limit", path, "Reference list exceeds the configured maximum.");
  const seen = new Set<string>();
  references.slice(0, maximum).forEach((reference, index) => {
    if (!isAccountingIdentifier(reference)) add(issues, "invalid-format", path + "[" + index + "]", "Reference identifier is malformed.");
    if (seen.has(reference)) add(issues, "duplicate", path + "[" + index + "]", "Reference identifiers must be unique.");
    seen.add(reference);
    if (!allowed.has(reference)) add(issues, "missing-reference", path + "[" + index + "]", "Reference does not exist in the selected report column.");
  });
}

function validateSourceReferences(
  references: readonly AccountingSourceReference[],
  path: string,
  required: boolean,
  issues: AccountingValidationIssue[],
): void {
  if (!Array.isArray(references)) {
    add(issues, "required", path, "Source references must be an array.");
    return;
  }
  if (required && references.length === 0) add(issues, "required", path, "At least one source reference is required.");
  if (references.length > NOTES_AND_DISCLOSURES_LIMITS.maxSourceReferencesPerRecord) {
    add(issues, "resource-limit", path, "Too many source references were supplied.");
  }
  references.slice(0, NOTES_AND_DISCLOSURES_LIMITS.maxSourceReferencesPerRecord).forEach((reference, index) => validateSourceReference(reference, path + "[" + index + "]", issues));
}

function validateSourceReference(
  source: AccountingSourceReference,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (source === undefined || source === null) {
    add(issues, "required", path, "Source reference is required.");
    return;
  }
  if (!isNonEmptyString(source.system, 128)) add(issues, "required", path + ".system", "Source system is required and bounded.");
  if (!isNonEmptyString(source.type, 128)) add(issues, "required", path + ".type", "Source type is required and bounded.");
  if (!isNonEmptyString(source.identifier, 256)) add(issues, "required", path + ".identifier", "Source identifier is required and bounded.");
  if (source.version !== undefined && !isNonEmptyString(source.version, 128)) add(issues, "invalid-value", path + ".version", "Source version must be non-empty and bounded.");
}

function validateActor(
  actor: AccountingActorReference,
  path: string,
  issues: AccountingValidationIssue[],
): void {
  if (actor === undefined || actor === null) {
    add(issues, "required", path, "Actor reference is required.");
    return;
  }
  if (!isNonEmptyString(actor.id, 128)) add(issues, "required", path + ".id", "Actor identifier is required and bounded.");
  if (!(ACTOR_KINDS as readonly string[]).includes(actor.kind)) add(issues, "unsupported-value", path + ".kind", "Actor kind is unsupported.");
  if (actor.displayName !== undefined && !isNonEmptyString(actor.displayName, 256)) {
    add(issues, "invalid-value", path + ".displayName", "Actor display name must be non-empty and bounded.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push({ code, path, message });
}

import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import type { DisclosureAssembly, DisclosureAssemblyInput, DisclosureAssemblySummary, DisclosureMeasurement, DisclosureMeasurementValue, DisclosureNote, DisclosureSection } from "./types.js";
import { DisclosureValidationError } from "./errors.js";
import { validateDisclosureAssemblyInput } from "./validation.js";

/**
 * Creates a detached, immutable Notes and Disclosures assembly snapshot.
 *
 * The factory preserves only caller-supplied sections and their report/evidence
 * links. It does not determine framework requirements, calculate schedules or
 * certify disclosure completeness.
 *
 * @param input Complete Financial Reporting projection, selected comparative column, note sections and assembly provenance.
 * @returns Immutable assembly snapshot with a derived workflow state.
 * @throws DisclosureValidationError When the input violates the assembly contract.
 */
export function createDisclosureAssembly(input: DisclosureAssemblyInput): DisclosureAssembly {
  const issues = validateDisclosureAssemblyInput(input);
  if (issues.length > 0) throw new DisclosureValidationError(issues);
  const column = input.projection.columns[input.columnIndex];
  if (column === undefined) {
    throw new DisclosureValidationError([{
      code: "out-of-range",
      path: "columnIndex",
      message: "Selected projection column does not exist.",
    }]);
  }

  const sectionsByNote = new Map(input.notes.map((note) => [note.noteId, note.sections] as const));
  const notes: DisclosureNote[] = column.notes.map((metadata) => {
    const sections = sectionsByNote.get(metadata.id) ?? [];
    return Object.freeze({
      metadata: cloneAndFreeze(metadata),
      sections: Object.freeze(sections.map(cloneDisclosureSection)),
    });
  });
  const immutableNotes = Object.freeze(notes);
  const summary = summarize(immutableNotes);
  const status = summary.requiredUnsupportedCount > 0
    ? "incomplete"
    : summary.pendingReviewCount > 0
      ? "requires-review"
      : "assembled";

  const report = Object.freeze({
    mappingSetId: input.projection.mappingSetId,
    mappingSetVersion: input.projection.mappingSetVersion,
    selectedColumnIndex: input.columnIndex,
    columnLabel: column.label,
    trialBalanceSource: cloneAndFreeze(column.trialBalanceSource),
    frameworkSelection: cloneAndFreeze(column.frameworkSelection),
    statementLines: Object.freeze(column.statements.flatMap((statement) =>
      statement.lines.map((line) => Object.freeze({
        id: line.id,
        statementType: statement.statementType,
        code: line.code,
        label: line.label,
      })),
    )),
    policyReferences: cloneAndFreeze(column.policyReferences),
  });

  return Object.freeze({
    id: input.id,
    version: input.version,
    status,
    coverageAssessment: "not-assessed",
    report,
    notes: immutableNotes,
    summary,
    audit: cloneAndFreeze(input.audit),
  });
}

function summarize(notes: readonly DisclosureNote[]): DisclosureAssemblySummary {
  const sections = notes.flatMap((note) => note.sections);
  const calculatedScheduleCount = sections.filter((section) => section.kind === "calculated-schedule").length;
  const externallySuppliedCount = sections.filter((section) => section.kind === "externally-supplied").length;
  const judgments = sections.filter((section) => section.kind === "professional-judgment");
  const unsupported = sections.filter((section) => section.kind === "unsupported");
  return Object.freeze({
    sectionCount: sections.length,
    calculatedScheduleCount,
    externallySuppliedCount,
    professionalJudgmentCount: judgments.length,
    unsupportedCount: unsupported.length,
    pendingReviewCount: judgments.filter((section) => section.kind === "professional-judgment" && section.review === undefined).length,
    requiredUnsupportedCount: unsupported.filter((section) => section.kind === "unsupported" && section.required).length,
  });
}

function cloneDisclosureSection(section: DisclosureSection): DisclosureSection {
  const common = {
    id: section.id,
    code: section.code,
    title: section.title,
    relatedLineIds: Object.freeze([...section.relatedLineIds]),
    policyReferenceIds: Object.freeze([...section.policyReferenceIds]),
  };
  switch (section.kind) {
    case "calculated-schedule":
      return Object.freeze({
        ...common,
        kind: section.kind,
        calculationMethod: cloneAndFreeze(section.calculationMethod),
        measurements: Object.freeze(section.measurements.map(cloneMeasurement)),
      });
    case "externally-supplied":
      return Object.freeze({
        ...common,
        kind: section.kind,
        content: section.content,
        source: cloneAndFreeze(section.source),
      });
    case "professional-judgment":
      return Object.freeze({
        ...common,
        kind: section.kind,
        narrative: section.narrative,
        preparedBy: cloneAndFreeze(section.preparedBy),
        preparedAt: section.preparedAt,
        evidenceReferences: cloneAndFreeze(section.evidenceReferences),
        ...(section.review === undefined ? {} : { review: cloneAndFreeze(section.review) }),
      });
    case "unsupported":
      return Object.freeze({
        ...common,
        kind: section.kind,
        required: section.required,
        reason: section.reason,
      });
  }
}

function cloneMeasurement(measurement: DisclosureMeasurement): DisclosureMeasurement {
  return Object.freeze({
    id: measurement.id,
    label: measurement.label,
    value: cloneMeasurementValue(measurement.value),
    sourceReferences: cloneAndFreeze(measurement.sourceReferences),
  });
}

function cloneMeasurementValue(value: DisclosureMeasurementValue): DisclosureMeasurementValue {
  if (value.kind === "money") {
    const magnitude = MajikMoney.fromMinor(
      value.magnitude.toMinorString(),
      value.magnitude.currency.code,
    );
    Object.freeze(magnitude);
    return Object.freeze({ kind: "money", magnitude, sign: value.sign });
  }
  return cloneAndFreeze(value);
}

import { cloneAndFreeze } from "../common/immutable.js";
import type { FinancialStatementProjection, FinancialStatementType } from "../financial-reporting/types.js";
import type { ReportDocument } from "./types.js";
import { ReportDocumentValidationError } from "./errors.js";
import { validateReportDocument } from "./validation.js";

/** Creates a detached immutable portable report document. */
export function createReportDocument(input: ReportDocument): ReportDocument {
  const result = validateReportDocument(input);
  if (!result.valid) throw new ReportDocumentValidationError(result.issues);
  return cloneAndFreeze(input);
}

/** Converts one exact comparative Financial Reporting column into a renderer-neutral table. */
export function financialStatementProjectionToReportDocument(input: {
  readonly projection: FinancialStatementProjection;
  readonly columnIndex: number;
  readonly title?: string;
}): ReportDocument {
  const column = input.projection.columns[input.columnIndex];
  if (column === undefined) {
    throw new RangeError("Financial statement report column index does not exist.");
  }
  const rows: (string | null)[][] = [];
  for (const statement of column.statements) {
    for (const line of statement.lines) {
      rows.push([
        statementLabel(statement.statementType),
        line.code,
        line.label,
        line.amount?.signedMinorUnits ?? null,
        line.amount?.currencyCode ?? input.projection.currencyCode,
      ]);
    }
  }
  return createReportDocument({
    title: input.title ?? "Financial Statements — " + column.label,
    subtitle: "As of " + column.trialBalanceSource.asOfDate,
    columns: [
      { key: "statement", label: "Statement" },
      { key: "lineCode", label: "Line code" },
      { key: "description", label: "Description" },
      { key: "signedMinorUnits", label: "Signed amount (minor units)" },
      { key: "currency", label: "Currency" },
    ],
    rows,
    footer: "Mapping set " + input.projection.mappingSetId + " v" +
      input.projection.mappingSetVersion + "; Trial Balance postings " +
      column.trialBalanceSource.includedPostingCount + ".",
  });
}

function statementLabel(type: FinancialStatementType): string {
  switch (type) {
    case "statement-of-financial-position": return "Statement of Financial Position";
    case "income-statement": return "Income Statement";
    case "cash-flow-statement": return "Cash Flow Statement";
    case "statement-of-changes-in-equity": return "Statement of Changes in Equity";
  }
}

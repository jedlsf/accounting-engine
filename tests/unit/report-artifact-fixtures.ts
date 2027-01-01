import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import type { ReportArtifactInput } from "../../src/core/domains/report-artifacts/types.js";

export function reportArtifactInput(version = 1): ReportArtifactInput {
  const source = {
    system: "accounting-engine",
    type: "reconciliation-run",
    identifier: "reconciliation:2026",
    version: "1",
  };
  return {
    id: createAccountingIdentifier("report-artifact", "report-artifact:2026"),
    version,
    kind: "reconciliation-run",
    format: "pdf",
    scope: {
      entityId: createAccountingIdentifier("entity", "entity:sample"),
      bookId: createAccountingIdentifier("book", "book:sample"),
      accountingBasisId: createAccountingIdentifier("basis", "basis:sample"),
      accountingPeriodId: createAccountingIdentifier("period", "period:2026"),
      periodStartDateInclusive: parseAccountingDate("2026-01-01"),
      periodEndDateExclusive: parseAccountingDate("2027-01-01"),
      asOfDate: parseAccountingDate("2026-12-31"),
    },
    sourceSnapshots: [{
      kind: "reconciliation-run",
      id: "reconciliation:2026",
      version: 1,
      fingerprint: "reconciliation-source-fingerprint",
      source,
    }],
    renderer: { name: "report-renderer", version: "2.1.0" },
    content: {
      mediaType: "application/pdf",
      byteLength: 1024,
      sha256: "a".repeat(64),
    },
    storageReference: {
      system: "object-storage",
      type: "immutable-report",
      identifier: "reports/2026/reconciliation.pdf",
      version: "object-version-1",
    },
    generatedBy: { id: "report-service", kind: "service" },
    generatedAt: parseAccountingInstant("2026-12-31T13:00:00+08:00"),
    audit: {
      createdAt: parseAccountingInstant("2026-12-31T13:00:00+08:00"),
      createdBy: { id: "report-service", kind: "service" },
      source: {
        system: "accounting-engine",
        type: "report-generation",
        identifier: "request:2026-reconciliation",
      },
    },
  };
}

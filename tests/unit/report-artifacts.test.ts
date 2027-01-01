import { describe, expect, it } from "vitest";
import { createReportArtifact, ReportArtifactValidationError } from "../../src/core/domains/report-artifacts/index.js";
import type { ReportArtifactInput } from "../../src/core/domains/report-artifacts/types.js";
import { reportArtifactInput } from "./report-artifact-fixtures.js";

describe("Report artifact manifests", () => {
  it("records an exact source version, renderer, digest, size, and external storage reference", () => {
    const input = reportArtifactInput();
    const artifact = createReportArtifact(input);

    expect(artifact.sourceSnapshots[0]?.version).toBe(1);
    expect(artifact.renderer.version).toBe("2.1.0");
    expect(artifact.content.sha256).toBe("a".repeat(64));
    expect(artifact.storageReference.identifier).toBe("reports/2026/reconciliation.pdf");
    expect(Object.isFrozen(artifact)).toBe(true);
    expect(Object.isFrozen(artifact.sourceSnapshots)).toBe(true);
  });

  it("rejects malformed content hashes and missing exact source versions", () => {
    const input = reportArtifactInput();
    const invalid = {
      ...input,
      content: { ...input.content, sha256: "not-a-digest" },
      sourceSnapshots: [{
        ...input.sourceSnapshots[0]!,
        source: { system: "object-storage", type: "reconciliation", identifier: "source" },
      }],
    };
    expect(() => createReportArtifact(invalid)).toThrow(ReportArtifactValidationError);
  });

  it("returns validation errors for malformed nested metadata rather than throwing", () => {
    const invalid = {
      ...reportArtifactInput(),
      scope: null,
      renderer: null,
      content: null,
      storageReference: null,
      audit: null,
      sourceSnapshots: [null],
    } as unknown as ReportArtifactInput;
    expect(() => createReportArtifact(invalid)).toThrow(ReportArtifactValidationError);
  });

  it("rejects artifacts whose as-of date is outside their reporting period", () => {
    const input = reportArtifactInput();
    const invalid = {
      ...input,
      scope: { ...input.scope, asOfDate: input.scope.periodEndDateExclusive },
    };
    expect(() => createReportArtifact(invalid)).toThrow(ReportArtifactValidationError);
  });
});

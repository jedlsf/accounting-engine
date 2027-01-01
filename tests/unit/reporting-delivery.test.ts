import { describe, expect, it } from "vitest";
import {
  createCsvReportRenderer,
  createPdfReportRenderer,
  createXlsxReportRenderer,
  createReportDocument,
  renderReportDocument,
  sha256Bytes,
  verifyReportArtifactBytes,
  renderAndStoreReportArtifact,
} from "../../src/core/domains/reporting-adapters/index.js";
import type {
  ReportArtifactDeliveryManifestInput,
  ReportArtifactStorageProvider,
} from "../../src/core/domains/reporting-adapters/index.js";
import type { AccountingSourceReference } from "../../src/core/common/audit.js";
import { reportArtifactInput } from "./report-artifact-fixtures.js";

const accessPolicyReference: AccountingSourceReference = {
  system: "test-policy",
  type: "access-policy",
  identifier: "report-read-write",
  version: "1",
};
const retentionPolicyReference: AccountingSourceReference = {
  system: "test-policy",
  type: "retention-policy",
  identifier: "seven-year",
  version: "1",
};

function storageProvider(options: { readonly tamperReadback?: boolean } = {}): ReportArtifactStorageProvider {
  const objects = new Map<string, Uint8Array>();
  const provider: ReportArtifactStorageProvider = {
    descriptor: Object.freeze({
      id: "test-report-storage",
      provider: "test-memory",
      version: "1.0.0",
      namespace: "wave-m-test",
    }),
    capabilities: Object.freeze({
      durable: true,
      immutableVersioning: true,
      accessControl: true,
      retentionPolicies: true,
      readback: true,
    }),
    async authorize(request) {
      return { allowed: request.actor.id === "reporter" };
    },
    async store(request) {
      if (request.actor.id !== "reporter") throw new Error("Write denied.");
      const identifier = request.artifactId + ":" + request.version;
      if (objects.has(identifier)) throw new Error("Object version already exists.");
      objects.set(identifier, new Uint8Array(request.bytes));
      return {
        storageReference: {
          system: "test-report-storage",
          type: "report-object",
          identifier,
          version: "object-version-1",
        },
        retention: {
          status: "registered" as const,
          policyReference: request.retentionPolicyReference,
          registrationReference: {
            system: "test-report-storage",
            type: "retention-registration",
            identifier: identifier + ":retention",
            version: "registration-1",
          },
        },
      };
    },
    async retrieve(request) {
      if (request.actor.id !== "reporter") throw new Error("Read denied.");
      const bytes = objects.get(request.storageReference.identifier);
      if (bytes === undefined) throw new Error("Object not found.");
      const result = new Uint8Array(bytes);
      if (options.tamperReadback && result.length > 0) result[0] = result[0]! ^ 0x01;
      return result;
    },
  };
  return Object.freeze(provider);
}

function manifestInput(): ReportArtifactDeliveryManifestInput {
  const input = reportArtifactInput();
  return {
    id: input.id,
    version: input.version,
    kind: input.kind,
    scope: input.scope,
    sourceSnapshots: input.sourceSnapshots,
    generatedBy: input.generatedBy,
    generatedAt: input.generatedAt,
    audit: input.audit,
  };
}

describe("Wave M report rendering and artifact delivery", () => {
  const document = createReportDocument({
    title: "Annual Reconciliation",
    subtitle: "FY2026",
    columns: [
      { key: "account", label: "Account" },
      { key: "amount", label: "Amount (minor units)" },
    ],
    rows: [
      ["Cash", "125000"],
      ["Formula sample", "=SUM(1,2)"],
      ["Minus formula sample", "-1+2"],
      ["Quoted sample", 'A "quoted" value'],
    ],
    footer: "Source snapshot: reconciliation:2026 v1",
  });

  it("renders CSV with quoting and spreadsheet formula neutralization", async () => {
    const bytes = await renderReportDocument(document, createCsvReportRenderer());
    const csv = new TextDecoder().decode(bytes);
    expect(csv).toContain("Account,Amount (minor units)");
    expect(csv).toContain("'=SUM(1,2)");
    expect(csv).toContain("'-1+2");
    expect(csv).toContain('"A ""quoted"" value"');
    expect(bytes.byteLength).toBeGreaterThan(0);
  });

  it("renders PDF and XLSX byte outputs", async () => {
    const pdf = await renderReportDocument(document, createPdfReportRenderer());
    const xlsx = await renderReportDocument(document, createXlsxReportRenderer());
    expect(new TextDecoder().decode(pdf).startsWith("%PDF-1.4")).toBe(true);
    expect(new TextDecoder().decode(pdf)).toContain("Annual Reconciliation");
    expect(Array.from(xlsx.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it("hashes actual bytes and detects a changed byte or length", async () => {
    const input = new TextEncoder().encode("abc");
    expect(await sha256Bytes(input)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const artifact = {
      content: {
        mediaType: "text/plain",
        byteLength: input.byteLength,
        sha256: await sha256Bytes(input),
      },
    };
    expect((await verifyReportArtifactBytes(artifact, input)).valid).toBe(true);
    expect((await verifyReportArtifactBytes(artifact, new TextEncoder().encode("abd"))).valid).toBe(false);
  });

  it("creates a manifest only after provider readback matches the rendered bytes", async () => {
    const result = await renderAndStoreReportArtifact({
      document,
      renderer: createCsvReportRenderer(),
      artifact: manifestInput(),
      actor: { id: "reporter", kind: "service" },
      accessPolicyReference,
      retentionPolicyReference,
      storage: storageProvider(),
    });
    expect(result.integrity.valid).toBe(true);
    expect(result.artifact.content.sha256).toBe(result.integrity.actualSha256);
    expect(result.artifact.content.byteLength).toBe(result.integrity.actualByteLength);
    expect(result.storageReceipt.retention.policyReference).toEqual(retentionPolicyReference);
    expect(result.access.writeDecision.allowed).toBe(true);
    expect(result.access.readDecision.allowed).toBe(true);
  });

  it("does not return a verified manifest when stored bytes are changed", async () => {
    await expect(renderAndStoreReportArtifact({
      document,
      renderer: createCsvReportRenderer(),
      artifact: manifestInput(),
      actor: { id: "reporter", kind: "service" },
      accessPolicyReference,
      retentionPolicyReference,
      storage: storageProvider({ tamperReadback: true }),
    })).rejects.toMatchObject({
      code: "integrity-check-failed",
    });
  });

  it("fails closed when the actor lacks storage access", async () => {
    await expect(renderAndStoreReportArtifact({
      document,
      renderer: createCsvReportRenderer(),
      artifact: manifestInput(),
      actor: { id: "blocked", kind: "service" },
      accessPolicyReference,
      retentionPolicyReference,
      storage: storageProvider(),
    })).rejects.toMatchObject({ code: "write-denied" });
  });
});

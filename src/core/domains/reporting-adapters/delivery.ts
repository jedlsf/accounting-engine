import { createReportArtifact } from "../report-artifacts/factory.js";
import type { ReportArtifact, ReportArtifactInput } from "../report-artifacts/types.js";
import type { AccountingActorReference, AccountingSourceReference } from "../common/audit.js";
import type {
  ReportArtifactStorageProvider,
  ReportArtifactStoreReceipt,
  ReportArtifactAccessDecision,
  ReportRenderer,
  ReportDocument,
} from "./types.js";
import { renderReportDocument } from "./renderers.js";
import { sha256Bytes, verifyReportArtifactBytes } from "./integrity.js";

/** Delivery-stage failure category. */
export type ReportArtifactDeliveryFailureCode =
  | "write-denied"
  | "read-denied"
  | "retention-not-registered"
  | "integrity-check-failed"
  | "invalid-provider-receipt"
  | "provider-capability-missing";

/** Error raised when an artifact cannot be securely stored and verified. */
export class ReportArtifactDeliveryError extends Error {
  public constructor(
    message: string,
    public readonly code: ReportArtifactDeliveryFailureCode,
    public readonly verification?: Awaited<ReturnType<typeof verifyReportArtifactBytes>>,
  ) {
    super(message);
    this.name = "ReportArtifactDeliveryError";
  }
}

/** Required manifest fields supplied by the caller before rendering and storage. */
export type ReportArtifactDeliveryManifestInput = Omit<
  ReportArtifactInput,
  "format" | "renderer" | "content" | "storageReference"
>;

/** Full render, authorization, retention registration and readback verification input. */
export interface ReportArtifactDeliveryInput {
  readonly document: ReportDocument;
  readonly renderer: ReportRenderer;
  readonly artifact: ReportArtifactDeliveryManifestInput;
  readonly actor: AccountingActorReference;
  readonly accessPolicyReference: AccountingSourceReference;
  readonly retentionPolicyReference: AccountingSourceReference;
  readonly storage: ReportArtifactStorageProvider;
}

/** Verified immutable manifest and evidence returned after the exact stored bytes are checked. */
export interface ReportArtifactDeliveryResult {
  readonly artifact: ReportArtifact;
  readonly integrity: Awaited<ReturnType<typeof verifyReportArtifactBytes>>;
  readonly storageReceipt: ReportArtifactStoreReceipt;
  readonly access: {
    readonly policyReference: AccountingSourceReference;
    readonly writeDecision: ReportArtifactAccessDecision;
    readonly readDecision: ReportArtifactAccessDecision;
  };
}

/**
 * Renders, authorizes, stores and reads back an artifact before creating its manifest.
 * The storage provider owns physical bytes, tenant boundaries, encryption, and policy enforcement.
 * The caller persists the returned manifest through its selected reporting repository.
 */
export async function renderAndStoreReportArtifact(
  input: ReportArtifactDeliveryInput,
): Promise<ReportArtifactDeliveryResult> {
  const capabilities = input.storage.capabilities;
  if (!capabilities.durable || !capabilities.immutableVersioning ||
      !capabilities.accessControl || !capabilities.retentionPolicies || !capabilities.readback) {
    throw new ReportArtifactDeliveryError(
      "The storage provider must declare durable storage, immutable versioning, access control, retention and readback capabilities.",
      "provider-capability-missing",
    );
  }
  const bytes = await renderReportDocument(input.document, input.renderer);
  const content = Object.freeze({
    mediaType: input.renderer.mediaType,
    byteLength: bytes.byteLength,
    sha256: await sha256Bytes(bytes),
  });
  const accessScope = {
    action: "write" as const,
    actor: input.actor,
    scope: input.artifact.scope,
    artifact: { id: input.artifact.id, version: input.artifact.version },
    accessPolicyReference: input.accessPolicyReference,
  };
  const writeDecision = await input.storage.authorize(accessScope);
  if (!writeDecision.allowed) {
    throw new ReportArtifactDeliveryError(
      "The storage provider denied report artifact write access.",
      "write-denied",
    );
  }
  const receipt = await input.storage.store({
    artifactId: input.artifact.id,
    version: input.artifact.version,
    format: input.renderer.format,
    content,
    bytes: new Uint8Array(bytes),
    actor: input.actor,
    scope: input.artifact.scope,
    accessPolicyReference: input.accessPolicyReference,
    retentionPolicyReference: input.retentionPolicyReference,
  });
  validateStoreReceipt(receipt, input.retentionPolicyReference);

  const readDecision = await input.storage.authorize({
    ...accessScope,
    action: "read",
  });
  if (!readDecision.allowed) {
    throw new ReportArtifactDeliveryError(
      "The storage provider denied readback access; no verified artifact manifest was created.",
      "read-denied",
    );
  }
  const storedBytes = await input.storage.retrieve({
    storageReference: receipt.storageReference,
    actor: input.actor,
    scope: input.artifact.scope,
    accessPolicyReference: input.accessPolicyReference,
  });
  const storageReference = receipt.storageReference;
  const artifact = createReportArtifact({
    ...input.artifact,
    format: input.renderer.format,
    renderer: { name: input.renderer.name, version: input.renderer.version },
    content,
    storageReference,
  });
  const integrity = await verifyReportArtifactBytes(artifact, storedBytes);
  if (!integrity.valid) {
    throw new ReportArtifactDeliveryError(
      "Stored report bytes failed SHA-256 or byte-length readback verification.",
      "integrity-check-failed",
      integrity,
    );
  }
  return Object.freeze({
    artifact,
    integrity,
    storageReceipt: receipt,
    access: Object.freeze({
      policyReference: input.accessPolicyReference,
      writeDecision: Object.freeze({ ...writeDecision }),
      readDecision: Object.freeze({ ...readDecision }),
    }),
  });
}

function validateStoreReceipt(
  receipt: ReportArtifactStoreReceipt,
  expectedRetentionPolicy: AccountingSourceReference,
): void {
  if (receipt === null || typeof receipt !== "object" ||
      !isValidSourceReference(receipt.storageReference) ||
      !isValidSourceReference(receipt.retention?.registrationReference)) {
    throw new ReportArtifactDeliveryError(
      "Storage provider did not return a valid immutable object reference or retention registration reference.",
      "invalid-provider-receipt",
    );
  }
  if (receipt.retention.status !== "registered" ||
      !sameSourceReference(receipt.retention.policyReference, expectedRetentionPolicy)) {
    throw new ReportArtifactDeliveryError(
      "Storage provider did not register the requested retention policy.",
      "retention-not-registered",
    );
  }
}

function isValidSourceReference(value: unknown): value is AccountingSourceReference {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.system === "string" && record.system.length > 0 &&
    typeof record.type === "string" && record.type.length > 0 &&
    typeof record.identifier === "string" && record.identifier.length > 0 &&
    typeof record.version === "string" && record.version.length > 0;
}

function sameSourceReference(
  left: AccountingSourceReference,
  right: AccountingSourceReference,
): boolean {
  return left.system === right.system && left.type === right.type &&
    left.identifier === right.identifier && left.version === right.version;
}

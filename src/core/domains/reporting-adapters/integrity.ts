import type { ReportArtifact } from "../report-artifacts/types.js";

/** Reproducible SHA-256 digest of the supplied output bytes using Web Crypto. */
export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  if (!(bytes instanceof Uint8Array)) throw new TypeError("SHA-256 input must be Uint8Array bytes.");
  const webCrypto = globalThis.crypto;
  if (webCrypto?.subtle === undefined) {
    throw new Error("Web Crypto SubtleCrypto is required to calculate SHA-256 report integrity.");
  }
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const digest = await webCrypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

/** Result of verifying the actual bytes against a persisted artifact manifest. */
export interface ReportArtifactIntegrityVerification {
  readonly valid: boolean;
  readonly expectedByteLength: number;
  readonly actualByteLength: number;
  readonly expectedSha256: string;
  readonly actualSha256: string;
}

/**
 * Computes integrity from the received bytes; it does not trust the manifest's
 * claimed digest or a provider's integrity metadata.
 */
export async function verifyReportArtifactBytes(
  artifact: Pick<ReportArtifact, "content">,
  bytes: Uint8Array,
): Promise<ReportArtifactIntegrityVerification> {
  const actualSha256 = await sha256Bytes(bytes);
  return Object.freeze({
    valid: bytes.byteLength === artifact.content.byteLength &&
      actualSha256 === artifact.content.sha256,
    expectedByteLength: artifact.content.byteLength,
    actualByteLength: bytes.byteLength,
    expectedSha256: artifact.content.sha256,
    actualSha256,
  });
}

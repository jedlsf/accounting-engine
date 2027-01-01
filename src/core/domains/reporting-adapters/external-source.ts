import type {
  CapturedExternalReconciliationSource,
  ExternalAccountingSourceAdapter,
  ExternalAccountingSourceQuery,
} from "./types.js";
import { validateExternalAccountingSourceCapture } from "./validation.js";
import { ExternalSourceAdapterValidationError } from "./errors.js";

/**
 * Captures one exact external source revision and preserves its lineage for
 * createReconciliationRun. The adapter owns extraction/authentication; this
 * function validates the returned normalized data and never assumes completeness.
 */
export async function captureExternalReconciliationSource(
  adapter: ExternalAccountingSourceAdapter,
  query: ExternalAccountingSourceQuery,
): Promise<CapturedExternalReconciliationSource> {
  const capture = await adapter.capture(query);
  const issues = validateExternalAccountingSourceCapture(adapter.descriptor, query, capture);
  if (issues.length > 0) throw new ExternalSourceAdapterValidationError(issues);
  const sourceSnapshot = Object.freeze({
    id: adapter.descriptor.id + ":" + capture.sourceRevision,
    domain: "external-subledger" as const,
    adapter: Object.freeze({
      id: adapter.descriptor.id,
      version: adapter.descriptor.adapterVersion,
    }),
    source: Object.freeze({
      system: adapter.descriptor.sourceSystem,
      type: "external-accounting-snapshot",
      identifier: capture.sourceReference.identifier,
      version: capture.sourceRevision,
    }),
    sourceRevision: capture.sourceRevision,
    sourceFingerprint: capture.sourceFingerprint,
    capturedAt: capture.capturedAt,
    complete: capture.complete,
  });
  return Object.freeze({
    sourceSnapshot,
    sourceItems: Object.freeze(capture.items.map((item) => Object.freeze({
      ...item,
      source: Object.freeze({ ...item.source }),
    }))),
    lineage: Object.freeze({
      sourceDomain: "external-subledger" as const,
      adapterId: adapter.descriptor.id,
      adapterVersion: adapter.descriptor.adapterVersion,
      sourceSystem: adapter.descriptor.sourceSystem,
      sourceRevision: capture.sourceRevision,
      sourceFingerprint: capture.sourceFingerprint,
      capturedAt: capture.capturedAt,
      complete: capture.complete,
    }),
  });
}

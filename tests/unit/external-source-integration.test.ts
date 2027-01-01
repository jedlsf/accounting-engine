import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { parseAccountingInstant } from "../../src/core/common/audit.js";
import {
  captureExternalReconciliationSource,
  ExternalSourceAdapterValidationError,
} from "../../src/core/domains/reporting-adapters/index.js";
import type {
  ExternalAccountingSourceAdapter,
  ExternalAccountingSourceQuery,
} from "../../src/core/domains/reporting-adapters/index.js";

const query: ExternalAccountingSourceQuery = {
  entityId: createAccountingIdentifier("entity", "entity:external"),
  bookId: createAccountingIdentifier("book", "book:external"),
  accountingBasisId: createAccountingIdentifier("basis", "basis:external"),
  accountingPeriodId: createAccountingIdentifier("period", "period:2026"),
  periodStartDateInclusive: parseAccountingDate("2026-01-01"),
  periodEndDateExclusive: parseAccountingDate("2027-01-01"),
  asOfDate: parseAccountingDate("2026-12-31"),
  currencyCode: "PHP",
};

function adapter(options: { readonly complete?: boolean; readonly mismatchedSystem?: boolean } = {}): ExternalAccountingSourceAdapter {
  const system = options.mismatchedSystem ? "unexpected-system" : "external-subledger";
  return Object.freeze({
    descriptor: Object.freeze({
      id: "payables-connector",
      sourceSystem: "external-subledger",
      adapterVersion: "2.0.0",
    }),
    async capture() {
      return {
        sourceRevision: "snapshot-42",
        sourceFingerprint: "source-fingerprint-42",
        capturedAt: parseAccountingInstant("2026-12-31T12:00:00+08:00"),
        complete: options.complete ?? true,
        sourceReference: {
          system: "external-subledger",
          type: "snapshot",
          identifier: "snapshot-42",
          version: "snapshot-42",
        },
        items: [{
          id: "source-item-1",
          accountId: createAccountingIdentifier("account", "account:payables"),
          accountingDate: parseAccountingDate("2026-12-31"),
          currencyCode: "PHP",
          signedMinorUnits: "-15250",
          source: {
            system,
            type: "payable-item",
            identifier: "invoice-1001",
            version: "invoice-version-3",
          },
          sourceFingerprint: "item-fingerprint-1",
          matchingReference: "invoice-1001",
        }],
      };
    },
  });
}

describe("Wave M external source adapters", () => {
  it("preserves exact source revision, capture time, completeness and item lineage", async () => {
    const result = await captureExternalReconciliationSource(adapter(), query);
    expect(result.sourceSnapshot.domain).toBe("external-subledger");
    expect(result.sourceSnapshot.sourceRevision).toBe("snapshot-42");
    expect(result.sourceSnapshot.sourceFingerprint).toBe("source-fingerprint-42");
    expect(result.sourceSnapshot.complete).toBe(true);
    expect(result.sourceSnapshot.source.version).toBe("snapshot-42");
    expect(result.sourceSnapshot.adapter).toEqual({ id: "payables-connector", version: "2.0.0" });
    expect(result.lineage.adapterId).toBe("payables-connector");
    expect(result.lineage.adapterVersion).toBe("2.0.0");
    expect(result.sourceSnapshot.adapter).toEqual({ id: "payables-connector", version: "2.0.0" });
    expect(result.sourceItems[0]?.source.version).toBe("invoice-version-3");
    expect(result.sourceItems[0]?.signedMinorUnits).toBe("-15250");
    expect(Object.isFrozen(result.sourceSnapshot)).toBe(true);
  });

  it("retains an explicitly incomplete source capture instead of upgrading it", async () => {
    const result = await captureExternalReconciliationSource(adapter({ complete: false }), query);
    expect(result.sourceSnapshot.complete).toBe(false);
  });

  it("rejects item lineage from a different source system", async () => {
    await expect(captureExternalReconciliationSource(
      adapter({ mismatchedSystem: true }),
      query,
    )).rejects.toBeInstanceOf(ExternalSourceAdapterValidationError);
  });
});

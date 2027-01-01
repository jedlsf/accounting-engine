import { describe, expect, it } from "vitest";
import {
  AccountingEngineClient,
  AccountingEngineServiceError,
  createAccountingIdentifier,
  parseAccountingDate,
  parseAccountingInstant,
} from "../../../src/index.js";
import type {
  AccountingActualsSnapshot,
  ReconciliationRunInput,
} from "../../../src/index.js";
import { phase3Fixture, phase3PostJournal } from "../phase3-fixtures.js";
import { reportArtifactInput } from "../report-artifact-fixtures.js";
import type { AuditEvidenceRegisterInput } from "../../../src/core/domains/audit-support/types.js";

const source = (identifier: string) => ({
  system: "accounting-engine-client-tests",
  type: "source-record",
  identifier,
  version: "1",
});

async function createVerifiedActuals(client: AccountingEngineClient): Promise<AccountingActualsSnapshot> {
  const { context, chart } = phase3Fixture();
  await phase3PostJournal(client.store, {
    id: "client-reporting-services",
    context,
    chart,
  });
  return client.actuals.read({
    context,
    chart,
    asOfDate: parseAccountingDate("2026-12-30"),
    stage: "unadjusted",
  });
}

function reconciliationInput(actuals: AccountingActualsSnapshot): ReconciliationRunInput {
  const sourceItems = actuals.postings.map((posting, index) => {
    const amount = posting.amount.toMinorBigInt();
    return {
      id: "external-item-" + (index + 1),
      accountId: posting.accountId,
      accountingDate: posting.accountingDate,
      currencyCode: posting.currencyCode,
      signedMinorUnits: (posting.side === "debit" ? amount : -amount).toString(),
      source: source("external-item-" + (index + 1)),
      sourceFingerprint: "external-fingerprint-" + (index + 1),
      matchingReference: "match:" + (index + 1),
    };
  });
  return {
    id: createAccountingIdentifier("reconciliation-run", "reconciliation:client-services"),
    version: 1,
    scope: {
      entityId: actuals.entityId,
      bookId: actuals.bookId,
      accountingBasisId: actuals.accountingBasisId,
      accountingPeriodId: actuals.accountingPeriodId,
      periodStartDateInclusive: actuals.periodStartDateInclusive,
      periodEndDateExclusive: actuals.periodEndDateExclusive,
      asOfDate: actuals.asOfDate,
      currencyCode: actuals.trialBalance.currencyCode,
    },
    mode: "period-movement",
    sourceSnapshot: {
      id: "external-source-snapshot",
      domain: "external-subledger",
      source: source("external-source-snapshot"),
      sourceRevision: "revision-1",
      sourceFingerprint: "snapshot-fingerprint",
      capturedAt: parseAccountingInstant("2026-12-30T15:00:00+08:00"),
      complete: true,
    },
    sourceItems,
    ledgerHistory: actuals,
    ledgerMatchingReferences: actuals.postings.map((posting, index) => ({
      journalId: posting.journalId,
      journalLineId: posting.journalLineId,
      matchingReference: "match:" + (index + 1),
    })),
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T15:01:00+08:00"),
      createdBy: { id: "reconciliation-service", kind: "service" },
      source: source("reconciliation-run"),
    },
  };
}

function auditRegisterInput(): AuditEvidenceRegisterInput {
  return {
    id: createAccountingIdentifier("audit-evidence-register", "audit-register:client"),
    version: 1,
    entityId: createAccountingIdentifier("entity", "entity:client-audit"),
    period: {
      startDateInclusive: parseAccountingDate("2026-01-01"),
      endDateExclusive: parseAccountingDate("2027-01-01"),
    },
    reportReference: source("audit-report"),
    requests: [],
    schedules: [],
    workingPapers: [],
    findings: [],
    proposedAdjustments: [],
    responses: [],
    opinionEvidence: [],
    audit: {
      createdAt: parseAccountingInstant("2026-12-30T15:00:00+08:00"),
      createdBy: { id: "audit-service", kind: "service" },
      source: source("audit-register"),
    },
  };
}

describe("AccountingEngineClient reporting and evidence services", () => {
  it("reads complete Accounting Actuals and creates the versioned consumer envelope", async () => {
    const client = await AccountingEngineClient.create();
    const actuals = await createVerifiedActuals(client);
    expect(actuals.complete).toBe(true);
    expect(actuals.reconciliationStatus).toBe("reconciled");

    const envelope = await client.actuals.exportConsumerEnvelope(actuals);
    expect(envelope.contractId).toBe("majikah.accounting-actuals");
    expect(envelope.contractVersion).toBe(1);
    expect(envelope.sourceHistory.complete).toBe(true);
    expect(envelope.trialBalance.balanced).toBe(true);
    await client.dispose();
  });

  it("persists reconciliation, audit, MIS and artifact snapshots using their domain factories", async () => {
    const client = await AccountingEngineClient.create();
    const actuals = await createVerifiedActuals(client);

    const reconciliation = await client.reconciliation.create(reconciliationInput(actuals));
    expect(reconciliation.status).toBe("reconciled");
    expect((await client.reconciliation.get(reconciliation.id, 1)).id).toBe(reconciliation.id);
    expect((await client.reconciliation.getLatest(reconciliation.id)).version).toBe(1);

    const audit = await client.audit.createRegister(auditRegisterInput());
    expect(audit.assuranceAssessment).toBe("not-assessed");
    expect((await client.audit.getLatestRegister(audit.id)).id).toBe(audit.id);

    const misReport = await client.mis.createReport({
      id: createAccountingIdentifier("mis-report", "mis-report:client"),
      version: 1,
      financialActuals: actuals,
      externalSeries: [],
      audit: {
        createdAt: parseAccountingInstant("2026-12-30T15:02:00+08:00"),
        createdBy: { id: "mis-service", kind: "service" },
        source: source("mis-report"),
      },
    });
    expect(misReport.summary.financialActualSnapshotCount).toBe(1);
    expect((await client.mis.getLatestReport(misReport.id)).id).toBe(misReport.id);

    const artifact = await client.artifacts.createManifest(reportArtifactInput());
    expect(artifact.content.sha256).toBe("a".repeat(64));
    expect((await client.artifacts.getLatestManifest(artifact.id)).version).toBe(1);

    await client.dispose();
  });

  it("persists exact jurisdiction registry snapshots and resolves exact versions", async () => {
    const client = await AccountingEngineClient.create();
    const jurisdictionId = createAccountingIdentifier("jurisdiction", "jurisdiction:client-global");
    const snapshotId = createAccountingIdentifier("jurisdiction-registry-snapshot", "jurisdiction-registry:client");
    const snapshot = await client.packs.createJurisdictionRegistry({
      id: snapshotId,
      version: 1,
      registry: {
        jurisdictions: [{
          id: jurisdictionId,
          code: "GLOBAL",
          name: "Global",
          kind: "global",
          version: 1,
          effectiveFrom: parseAccountingDate("2000-01-01"),
          authority: "Registry owner",
          sourceReferences: [source("global-jurisdiction")],
          sourceReviewedAt: parseAccountingDate("2026-01-01"),
        }],
        relationships: [],
      },
      audit: {
        createdAt: parseAccountingInstant("2026-12-30T15:00:00+08:00"),
        createdBy: { id: "packs-service", kind: "service" },
        source: source("jurisdiction-registry"),
      },
    });
    const path = await client.packs.resolveJurisdictionPath(snapshot, {
      jurisdictionId,
      version: 1,
      asOfDate: parseAccountingDate("2026-12-30"),
    });
    expect(path.map(item => item.code)).toEqual(["GLOBAL"]);
    expect((await client.packs.getJurisdictionRegistry(snapshot.id, snapshot.version)).id).toBe(snapshot.id);
    await expect(client.packs.getJurisdictionRegistry(snapshot.id, 2)).rejects.toBeInstanceOf(AccountingEngineServiceError);
    await client.dispose();
  });

  it("keeps unsupported retrievals explicit instead of silently returning a latest snapshot", async () => {
    const client = await AccountingEngineClient.create();
    const missingId = createAccountingIdentifier("disclosure-assembly", "disclosure:missing");
    await expect(client.disclosures.getLatestAssembly(missingId)).rejects.toMatchObject({
      code: "not-found",
    });
    await client.dispose();
  });
});

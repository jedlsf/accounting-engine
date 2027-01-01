import { createReportArtifact } from "../../domains/report-artifacts/factory.js";
import type { ReportArtifact, ReportArtifactInput } from "../../domains/report-artifacts/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/**
 * Immutable report artifact manifest facade. It does not render, store, upload,
 * or independently verify bytes; callers must only supply metadata after the
 * external renderer and storage provider have actually completed those steps.
 */
export class AccountingEngineArtifactsService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Validates and persists a manifest for an externally rendered and stored artifact. */
  public createManifest(input: ReportArtifactInput): Promise<ReportArtifact> {
    return runAccountingEngineOperation(this.context, "artifacts.createManifest", async () => {
      const artifact = createReportArtifact(input);
      return this.context.store.reporting.reportArtifacts.create(artifact);
    });
  }

  /** Reads one exact immutable artifact-manifest version. */
  public getManifest(id: ReportArtifact["id"], version: number): Promise<ReportArtifact> {
    return runAccountingEngineOperation(this.context, "artifacts.getManifest", async () => {
      const artifact = await this.context.store.reporting.reportArtifacts.get(id, version);
      if (artifact === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact report-artifact manifest version was not found.", id);
      }
      return artifact;
    });
  }

  /** Reads the latest stored artifact-manifest version for one identity. */
  public getLatestManifest(id: ReportArtifact["id"]): Promise<ReportArtifact> {
    return runAccountingEngineOperation(this.context, "artifacts.getLatestManifest", async () => {
      const artifact = await this.context.store.reporting.reportArtifacts.getLatest(id);
      if (artifact === undefined) {
        throw new AccountingEngineServiceError("not-found", "The report-artifact manifest was not found.", id);
      }
      return artifact;
    });
  }
}

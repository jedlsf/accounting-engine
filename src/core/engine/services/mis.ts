import { createMISReport } from "../../domains/mis-reporting/factory.js";
import type { MISReport, MISReportInput } from "../../domains/mis-reporting/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Management-information composition facade over actuals and caller-owned external data. */
export class AccountingEngineMISService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Composes verified financial actuals with explicitly sourced external series and persists the result. */
  public createReport(input: MISReportInput): Promise<MISReport> {
    return runAccountingEngineOperation(this.context, "mis.createReport", async () => {
      const report = createMISReport(input);
      return this.context.store.reporting.misReports.create(report);
    });
  }

  /** Reads one exact immutable MIS-report version. */
  public getReport(id: MISReport["id"], version: number): Promise<MISReport> {
    return runAccountingEngineOperation(this.context, "mis.getReport", async () => {
      const report = await this.context.store.reporting.misReports.get(id, version);
      if (report === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact MIS-report version was not found.", id);
      }
      return report;
    });
  }

  /** Reads the latest stored MIS-report version for one identity. */
  public getLatestReport(id: MISReport["id"]): Promise<MISReport> {
    return runAccountingEngineOperation(this.context, "mis.getLatestReport", async () => {
      const report = await this.context.store.reporting.misReports.getLatest(id);
      if (report === undefined) {
        throw new AccountingEngineServiceError("not-found", "The MIS report was not found.", id);
      }
      return report;
    });
  }
}

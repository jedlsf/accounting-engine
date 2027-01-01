import { createReconciliationRun } from "../../domains/reconciliation/factory.js";
import type { ReconciliationRun, ReconciliationRunInput } from "../../domains/reconciliation/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Immutable reconciliation workflow facade. It never posts adjustments or changes source records. */
export class AccountingEngineReconciliationService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Validates, composes and persists a reconciliation run with exact source and actuals lineage. */
  public create(input: ReconciliationRunInput): Promise<ReconciliationRun> {
    return runAccountingEngineOperation(this.context, "reconciliation.create", async () => {
      const run = createReconciliationRun(input);
      return this.context.store.reporting.reconciliationRuns.create(run);
    });
  }

  /** Reads one exact immutable reconciliation-run version. */
  public get(id: ReconciliationRun["id"], version: number): Promise<ReconciliationRun> {
    return runAccountingEngineOperation(this.context, "reconciliation.get", async () => {
      const run = await this.context.store.reporting.reconciliationRuns.get(id, version);
      if (run === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact reconciliation-run version was not found.", id);
      }
      return run;
    });
  }

  /** Reads the latest stored version for one reconciliation-run identity. */
  public getLatest(id: ReconciliationRun["id"]): Promise<ReconciliationRun> {
    return runAccountingEngineOperation(this.context, "reconciliation.getLatest", async () => {
      const run = await this.context.store.reporting.reconciliationRuns.getLatest(id);
      if (run === undefined) {
        throw new AccountingEngineServiceError("not-found", "The reconciliation run was not found.", id);
      }
      return run;
    });
  }
}

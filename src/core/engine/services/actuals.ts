import {
  createAccountingActualsConsumerEnvelope,
  readAccountingActuals,
} from "../../domains/accounting-actuals/index.js";
import type {
  AccountingActualsConsumerEnvelope,
} from "../../domains/accounting-actuals/consumer-export.js";
import type {
  AccountingActualsQuery,
  AccountingActualsSnapshot,
} from "../../domains/accounting-actuals/types.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Read-only service for complete, source-reconciled posted Accounting Actuals. */
export class AccountingEngineActualsService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Reads a complete, revision-pinned snapshot for an explicit entity/book/basis/period. */
  public read(query: AccountingActualsQuery): Promise<AccountingActualsSnapshot> {
    return runAccountingEngineOperation(this.context, "actuals.read", () =>
      readAccountingActuals(this.context.store, query));
  }

  /** Converts a complete actuals snapshot into the versioned JSON-safe consumer contract. */
  public exportConsumerEnvelope(snapshot: AccountingActualsSnapshot): Promise<AccountingActualsConsumerEnvelope> {
    return runAccountingEngineOperation(this.context, "actuals.exportConsumerEnvelope", async () =>
      createAccountingActualsConsumerEnvelope(snapshot));
  }
}

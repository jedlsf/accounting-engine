import {
  createFinancialStatementMappingSet,
  projectFinancialStatements,
} from "../../domains/financial-reporting/index.js";
import type {
  FinancialStatementMappingSet,
  FinancialStatementMappingSetInput,
  FinancialStatementProjection,
  FinancialStatementProjectionInput,
} from "../../domains/financial-reporting/types.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Reporting composition facade over the existing mapping and projection domain functions. */
export class AccountingEngineReportingService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized Accounting Engine client. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Validates and freezes one explicit chart/book/basis mapping-set version. */
  public createMappingSet(input: FinancialStatementMappingSetInput): Promise<FinancialStatementMappingSet> {
    return runAccountingEngineOperation(this.context, "reporting.createMappingSet", async () =>
      createFinancialStatementMappingSet(input));
  }

  /**
   * Projects comparative statements from complete caller-supplied Trial Balances.
   * Mapping, chart versions, cash-flow movements, framework selections and all
   * comparative scopes are validated by the existing domain function.
   */
  public projectStatements(input: FinancialStatementProjectionInput): Promise<FinancialStatementProjection> {
    return runAccountingEngineOperation(this.context, "reporting.projectStatements", async () =>
      projectFinancialStatements(input));
  }
}

import type { AccountingDate } from "../common/types.js";
import type { AccountDefinition, ChartOfAccountsDefinition, ChartOfAccountsId } from "./types.js";
import type { LedgerBookId } from "../accounting-foundations/types.js";

/**
 * Read-only port for account-chart resolution.
 *
 * The adapter owns persistence, authorization, uniqueness under concurrent writes,
 * and selection of one effective chart version when overlapping versions are disallowed.
 */
export interface ChartOfAccountsReader {
  /** Resolves a chart version by its immutable identifier. */
  findChartOfAccounts(id: ChartOfAccountsId): Promise<ChartOfAccountsDefinition | undefined>;
  /** Resolves the chart version effective for a book and accounting date. */
  findEffectiveChartOfAccounts(
    bookId: LedgerBookId,
    accountingDate: AccountingDate,
  ): Promise<ChartOfAccountsDefinition | undefined>;
  /** Resolves one account by its stable identifier. */
  findAccount(
    chartId: ChartOfAccountsId,
    accountId: AccountDefinition["id"],
  ): Promise<AccountDefinition | undefined>;
  /** Resolves one account code within a specific chart version. */
  findAccountByCode(
    chartId: ChartOfAccountsId,
    accountCode: string,
  ): Promise<AccountDefinition | undefined>;
}

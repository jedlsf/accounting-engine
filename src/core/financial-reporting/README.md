# Financial Reporting

> Status: Financial statement projection was merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7); per-period framework/basis selection was added in [PR #9](https://github.com/jedlsf/accounting-engine/pull/9). The public projection supports four mapped statement families. It does not establish framework compliance, statutory publication, independent audit assurance or filing.

## Ownership

Financial Reporting owns:
- chart-version-specific mapping of postable accounts to statement lines;
- statement of financial position, income statement, cash-flow statement, and statement of changes in equity projections;
- comparative period columns, account-level lineage, and Trial Balance source metadata;
- note/disclosure metadata and external source links only (not complete disclosure content generation);
- exact reconciliation results.

It consumes complete Trial Balance snapshots, resolved Accounting Context, an effective chart version, caller-supplied account mappings, explicit cash-flow movements, approved policy references, and an explicit Framework Support selection for each reporting period. Each comparative column retains the selected framework profile/version and Accounting Basis snapshot/version. It does not mutate journals, General Ledger, or Trial Balance history.

## Public API

Import from the package root or the financial-reporting subpath.

- FinancialStatementMappingSet, FinancialStatementMappingSetInput, and FinancialStatementMappingSetId
- FinancialStatementLineDefinition, FinancialStatementAccountMapping, and FinancialStatementAccountExclusion
- FinancialStatementReconciliationRule
- FinancialStatementCashFlowMovement and FinancialStatementNote
- FinancialStatementProjectionInput and FinancialStatementProjection
- AccountingFrameworkSelection, retained per comparative period
- FinancialStatementAmount, FinancialStatementLineValue, and FinancialStatementReconciliation
- createFinancialStatementMappingSet(input)
- validateFinancialStatementMappingSet(mappingSet)
- projectFinancialStatements(input)
- FINANCIAL_REPORTING_LIMITS

## Supported report deliverables

- **Trial Balance:** owned by the separate Trial Balance module and consumed here as a complete source snapshot.
- **Balance Sheet:** projected as the Statement of Financial Position using ending balances.
- **Cash Flow Statement:** projected from explicit source-classified movements; direct/indirect reconstruction is not generally inferred.
- **Profit and Loss:** projected as the Income Statement using period movements.
- **Statement of Changes in Equity:** projected from explicit opening, period-movement and ending mappings.
- **Audited Balance Sheet:** not certified by this module. Accounting data can support audit preparation; independent auditor opinion/sign-off is external evidence and future Audit Support owns its evidence workflow.
- **Notes to Accounts:** current `FinancialStatementNote` retains metadata, source, related lines and policy references; full framework-aware Notes and Disclosures generation is planned.
- **Budget Report:** owned by Budget Engine. Accounting Engine supplies committed actuals/accounting context only; Budget Engine depends on Accounting Engine.
- **MIS Report:** current management/cost/project actuals are inputs; complete MIS composition with external operational KPIs is planned.
- **Reconciliation Statement:** this module supports explicit statement equations and cash-flow reconciliation; broader reconciliation workflows live in existing subledger/bank primitives and a future unified Reconciliation Framework.

## Statement source rules

- **Trial Balance:** owned by the separate Trial Balance module and consumed here as a complete source snapshot.
- **Balance Sheet:** projected as the Statement of Financial Position using ending balances.
- **Cash Flow Statement:** projected from explicit source-classified movements; direct/indirect reconstruction is not generally inferred.
- **Profit and Loss:** projected as the Income Statement using period movements.
- **Statement of Changes in Equity:** projected from explicit opening, period-movement and ending mappings.
- **Audited Balance Sheet:** not certified by this module. Accounting data can support audit preparation; independent auditor opinion/sign-off is external evidence and future Audit Support owns its evidence workflow.
- **Notes to Accounts:** current `FinancialStatementNote` retains metadata, source, related lines and policy references; full framework-aware Notes and Disclosures generation is planned.
- **Budget Report:** owned by Budget Engine. Accounting Engine supplies committed actuals/accounting context only; Budget Engine depends on Accounting Engine.
- **MIS Report:** current management/cost/project actuals are inputs; complete MIS composition with external operational KPIs is planned.
- **Reconciliation Statement:** this module supports explicit statement equations and cash-flow reconciliation; broader reconciliation workflows live in existing subledger/bank primitives and a future unified Reconciliation Framework.


- Statement of financial position consumes ending Trial Balance balances.
- Income statement consumes current-period Trial Balance movements.
- Statement of changes in equity consumes explicit opening, period-movement, and ending account mappings. No profit transfer, reserve movement, owner contribution/distribution, or retained-earnings journal is synthesized.
- Cash-flow statement opening and closing cash values come from explicitly mapped cash accounts. Operating, investing, and financing movements must be supplied by the caller as positive MajikMoney magnitudes with direction and source references. Trial Balance totals alone do not contain sufficient cash-flow classification.

Each postable account in each chart version used by a report must have at least one explicit mapping or a reasoned exclusion. The same mapping set may contain definitions for multiple chart versions so historical comparative periods can use different charts.

## Scope, signs, and reconciliation

Trial Balance query-scope metadata allows the projection to reject account-filtered or dimension-filtered inputs. Dimension-grouped rows are permitted because the projection aggregates all rows for each account before mapping.

Every mapping supplies its positive side (debit or credit) and amount basis. Neither account type nor normal balance is used to infer presentation. Statement amounts use a non-negative MajikMoney magnitude, an explicit sign, and exact signed minor units accumulated with BigInt.

Caller-defined reconciliation equations are evaluated as supplied. Cash-flow opening cash plus net supplied movements is always compared with closing cash. Reconciliation failures are reported; values are never forced to balance.

## Notes and source lineage

Notes carry a stable number/title and an external source reference to their content, related statement-line IDs, and selected policy-reference IDs. Each comparative column retains its exact framework profile ID/version, accounting-basis ID/version, application mode, jurisdiction, reporting-period boundaries, book, as-of date, Trial Balance stage, chart version, currency, and posting count. Every detail line retains the account mappings that contributed to it; cash-flow lines retain movement source references.

The engine stores note metadata and lineage, not statutory disclosure prose or a journal-line audit export. A separate Notes and Disclosures capability is planned to assemble framework-selected structured schedules and externally sourced narratives without inventing missing disclosures.

## Limits and non-goals

The mapping set supports up to 500 statement lines, 10,000 account mappings, 2,000 account exclusions, and 50 reconciliation rules. One report supports 1–5 periods. Each period is bounded to 10,000 cash-flow movements, 200 note references, and 100 policy references. A note may reference up to 50 lines and 50 policies; statement hierarchies are limited to 32 levels.

No PFRS/IFRS/US GAAP/IPSAS interpretation, recognition or measurement calculation, transition adjustment calculation, automatic framework conversion, dual-book journal creation, general direct/indirect cash-flow reconstruction, financial statement publication/filing, automatic disclosure text, independent audit opinion, database persistence, regulatory-compliance claim, complete MIS, budget calculations, full consolidation, or tax computation is included.

## Related domains

- Trial Balance supplies complete opening/movement/ending account balances and query-scope provenance.
- Chart of Accounts supplies account identity and posting behavior.
- Financial Accounting supplies approved effective-dated policy references.
- Accounting Periods and Close supplies period-control context and close workflows.
- Framework Support owns immutable profile metadata and explicit period selection. Standards interpretation and framework-specific requirements remain outside this milestone.

## Agent routing

Use Financial Reporting when building account-to-statement mappings, financial statement projections, comparative columns, notes metadata, or reconciliation equations. Always require explicit mappings and source references. Use Financial Accounting for policy references. Never infer statement presentation from account names, account type, or normal balance.

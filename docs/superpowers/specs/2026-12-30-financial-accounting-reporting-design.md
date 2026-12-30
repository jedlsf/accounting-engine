# Phase 5 — Financial Accounting and Reporting Foundation

## Intent

Deliver the first financial-accounting policy-reference and financial-reporting projection capabilities on top of the merged Accounting Foundations, Chart of Accounts, Journal Accounting, General Ledger, Trial Balance, and Accounting Periods domains.

Phase 5 must let a consumer record which recognition/measurement policy reference applies, map explicit chart versions to statement lines, generate the statement of financial position, income statement, cash-flow statement, and statement of changes in equity, compare multiple periods, attach notes/disclosure metadata, and retain reproducible source lineage.

The engine remains an accounting domain SDK. It must not claim that a report or generic policy reference implements or complies with PFRS, IFRS, US GAAP, IPSAS, or a regulator's rules.

## Approaches considered

1. **Separate policy-reference and reporting domains (selected).** Financial Accounting owns effective-dated recognition/measurement policy references. Financial Reporting owns statement mapping, projections, comparatives, notes, and lineage. This matches the existing domain map and keeps standards-specific judgments outside the projection engine.
2. **One combined financial-accounting/reporting domain.** Fewer modules, but policy ownership and statement presentation become coupled. This contradicts the existing domain map and makes framework-specific extensions harder to isolate.
3. **Infer statement presentation from account type/name and ledger movements.** Rejected: asset/liability/equity/revenue/expense alone do not determine presentation, sign, cash-flow classification, or disclosure treatment. Cash flow cannot be reliably reconstructed from Trial Balance account totals.

The selected design uses explicit mapping and caller-supplied policy references. No accounting framework rules or measurement calculations are inferred.

## Goals

- Add immutable, effective-dated, versioned references for recognition and measurement policies, scoped to an entity, ledger book, and accounting basis.
- Add an unambiguous policy resolver that returns exactly one approved policy for a subject, kind, basis, and accounting date, rejecting missing or conflicting matches.
- Add versioned financial statement mapping sets scoped to a ledger book and accounting basis, with explicit reporting-framework metadata and chart-version-specific account mappings.
- Generate four statement projections:
  - statement of financial position from ending Trial Balance balances;
  - income statement from current-period Trial Balance movements;
  - statement of cash flows from explicit, source-referenced cash-flow movements plus opening/closing cash account balances from Trial Balance;
  - statement of changes in equity from explicit opening, movement, and ending account mappings.
- Support up to five comparative period columns, including different chart versions, while requiring the same book, basis, currency, and Trial Balance stage.
- Preserve line-level account lineage, Trial Balance source metadata, source references for cash flows, policy references, and notes/disclosure metadata.
- Keep all aggregation exact using BigInt minor units and MajikMoney magnitudes.
- Make report reconciliation explicit. Generic caller-defined reconciliation equations are evaluated exactly; cash-flow opening-to-closing cash reconciliation is always evaluated.
- Reject partial Trial Balance inputs that were filtered by account or dimension, rather than silently producing incomplete statements.
- Add curated public exports, API/package subpaths, tests, JSDoc, detailed READMEs, and roadmap/checklist updates.

## Domain ownership

### Financial Accounting

Owns caller-supplied policy references and their effective dates, basis/book/entity scope, approval metadata, authoritative source references, validation, and resolution.

It does not decide whether a policy is correct, interpret standards text, calculate recognition/measurement, create journals, or approve a policy on behalf of an identity provider.

### Financial Reporting

Owns statement line definitions, chart-version-to-statement mappings, exact deterministic statement projection, comparative column construction, reconciliation rules, disclosure metadata, and source lineage.

It consumes complete Trial Balance snapshots, explicit cash-flow movement inputs, approved policy references, and caller-supplied notes. It does not mutate the General Ledger or Trial Balance.

## Policy-reference contract

AccountingPolicyReference contains:
- stable ID, entity, ledger book, accounting basis, subject code, and policy kind (recognition or measurement);
- title/optional description;
- authoritative policy document/source reference and optional framework source references;
- inclusive effective-from and exclusive effective-to dates;
- positive version and draft/approved/superseded status;
- explicit approval actor/time when approved or superseded;
- creation audit metadata.

resolveAccountingPolicyReference matches exact entity/book/basis/subject/kind scope, approved status, and effective date. Zero or multiple matches are errors. No fallback policy is inferred.

## Financial statement mapping contract

A FinancialStatementMappingSet is an immutable, versioned, book/basis-scoped definition. It optionally identifies an explicit reporting framework code, edition, authority, and source references.

Each FinancialStatementLineDefinition names a statement type, stable code/label, display order, line kind (heading, detail, subtotal, or total), optional parent, and optional cash-flow role. Parent relationships are same-statement, acyclic, and deterministically ordered. Subtotals/totals aggregate their child line values; headings carry no amount.

Each FinancialStatementAccountMapping explicitly identifies a chart version, account, statement line, amount basis, and positive side:
- statement of financial position: ending-balance;
- income statement: period-movement;
- statement of changes in equity: opening-balance, period-movement, or ending-balance;
- cash-flow statement: only cash account opening-balance and ending-balance lines.

The engine does not infer the positive side from account type or normal balance. Contra-account presentation is explicit in the account mapping.

Every postable account in each chart used by the report must be mapped at least once or explicitly excluded with a reason. Account mappings for a chart version not supplied to the comparative report are permitted so one mapping set can cover historical chart versions.

## Statement projection contract

Each period input contains a resolved AccountingContext, the chart version, a complete Trial Balance, a display label, explicit cash-flow movements, notes, and the approved policy references that apply to that period.

The Trial Balance carries query-scope metadata. Financial statement projection rejects any Trial Balance with account or dimension filters applied; dimension grouping is permitted because rows can be summed back to account scope.

All comparative columns must share:
- the same ledger book, entity, accounting basis, functional currency, and Trial Balance stage;
- unique accounting period IDs and unique display labels;
- one explicit chart version per period, with all postable accounts covered by the mapping set or an explicit exclusion.

Comparative inputs may use different accounting periods and chart versions. The consumer chooses each Trial Balance's as-of date and stage.

### Signed amount representation

A financial statement amount exposes:
- a non-negative MajikMoney magnitude;
- sign (positive, negative, or zero);
- signedMinorUnits, the exact signed debit-positive integer string.

This avoids floating-point arithmetic and avoids assuming that negative MajikMoney instances are accepted by every downstream consumer. The sign convention used to calculate each account value is selected explicitly in the account mapping.

### Cash-flow statement

Trial Balance totals do not identify cash receipts/payments or reliably classify them as operating, investing, or financing. Therefore the caller supplies bounded cash-flow movements, each with a positive MajikMoney amount, inflow/outflow direction, a mapped activity line, and a source reference.

Opening and closing cash balances are taken from explicit cash-account mappings against the Trial Balance's opening and ending balances. The projection calculates and reports whether opening cash plus net supplied movements equals closing cash. It does not invent missing cash-flow categories or adjustments.

### Changes in equity

Opening, period-movement, and ending values are all mapped explicitly from equity accounts. The engine does not synthesize a profit transfer, other comprehensive income, owner distribution, reserve movement, or retained-earnings journal. Reconciliation equations can be supplied to verify the intended opening + movement = ending presentation.

## Notes and lineage

A FinancialStatementNote records stable ID/number/title, an external source reference to the note content, related statement-line IDs, and the policy-reference IDs supporting the note. The engine stores metadata and lineage, not authored statutory disclosure text.

Every output column identifies its Trial Balance source (book, basis, period, date, stage, chart, currency, included posting count). Each statement line lists the chart/account/amount-basis mappings that supplied its values. Cash-flow lines preserve each input movement's source reference. Notes and applied policy references remain attached to their reporting period.

This is account-level and caller-reference lineage; it is not a journal-line-level audit export or a replacement for General Ledger queries.

## Reconciliation

Mapping sets may define bounded equality rules between statement lines, such as total assets = total liabilities + total equity or opening equity + changes = closing equity. Each rule is evaluated using exact signed minor units and returns both sides and a boolean result. The engine reports an unreconciled result; it never forces or adjusts a line to make statements balance.

The cash-flow cash reconciliation is always included because the opening/closing cash accounts and supplied movement set are explicit.

## Limits

- Policy framework references: up to 50 per policy; subject/title/description lengths are bounded.
- Mapping set: at most 500 statement lines, 10,000 account mappings, 2,000 account exclusions, and 50 reconciliation rules.
- One report: 1–5 period columns.
- Per period: at most 10,000 cash-flow movements, 200 notes, and 100 policy references.
- Per note: at most 50 related line IDs and 50 policy-reference IDs.
- Statement hierarchies are bounded to 32 levels.
- Statement amounts use MajikMoney and BigInt only; no JavaScript number aggregation.

## Non-goals

- Implementing or interpreting PFRS, IFRS, US GAAP, IPSAS, tax, or regulator requirements.
- Accounting recognition/measurement calculations, accrual/deferral amount calculation, estimates, provisions, impairment, depreciation, lease measurement, FX remeasurement, or journal generation.
- Inferring statement presentation, sign, cash-flow classification, direct/indirect method, or policy applicability from account name/type.
- Automatically generating notes or statutory disclosure text.
- Full cash-flow reconstruction from ledger movements without explicit source classifications.
- Financial statement publication, filing, approval UI, identity management, database persistence, or regulatory-compliance claims.
- Management reporting, budgets, costing, subledgers, consolidation, or framework-pack implementation.

## Test strategy

Behavior-first Vitest coverage for policy scope/date matching, missing and conflicting policies, approval requirements, chart-version mapping and exclusion coverage, invalid/cyclic statement hierarchies, incompatible account/statement/measure combinations, filtered Trial Balance rejection, comparative book/basis/currency/stage conflicts, exact very-large signed amounts, deterministic subtotals, cash-flow source/currency/classification validation, cash-flow reconciliation, equity mapping/reconciliation, note/policy lineage, resource bounds, and immutable outputs.

Preserve every Phase 0–4 test. Package typecheck, full Vitest, build, and packed-consumer root/subpath import checks remain release gates.

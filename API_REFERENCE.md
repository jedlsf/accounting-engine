# API Reference

## Package identity and entrypoints

Package: `@thezelijah/accounting-engine`

The package root re-exports the curated API from `src/accounting-engine.ts`. The facade exposes implemented domain contracts from `src/core/index.ts`.

Supported subpaths:

| Import path | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated package API |
| `@thezelijah/accounting-engine/accounting-foundations` | Entity, accounting basis, fiscal calendar, period, dimensions, ledger book, and context |
| `@thezelijah/accounting-engine/chart-of-accounts` | Versioned account definitions, hierarchy, mapping, and validation |
| `@thezelijah/accounting-engine/journal-accounting` | Journal entries, balance validation, workflow, reversal, and posting-batch contracts |
| `@thezelijah/accounting-engine/general-ledger` | Journal-derived append-only postings, account balances, projection and rebuild contracts |
| `@thezelijah/accounting-engine/trial-balance` | Unadjusted, adjusted, and post-closing Trial Balance projections |
| `@thezelijah/accounting-engine/persistence` | Provider-neutral repositories, Accounting Store, and the in-memory default |
| `@thezelijah/accounting-engine/accounting-periods-and-close` | Period controls, cutoff policy, adjustment authorizations, close checklists, recurring occurrence generation, and reopen workflows |
| `@thezelijah/accounting-engine/financial-accounting` | Effective-dated recognition/measurement policy references and exact-scope resolution |
| `@thezelijah/accounting-engine/financial-reporting` | Explicit statement mappings, four-statement projections, comparatives, per-period framework/basis snapshots, notes metadata, and reconciliation |
| `@thezelijah/accounting-engine/framework-support` | Versioned Philippine and global framework profile metadata, explicit selection, effective-date posture, and source attestations |
| `@thezelijah/accounting-engine/subledger-accounting` | Source provenance, open-item primitives, journal links, and subledger-to-GL reconciliation |
| `@thezelijah/accounting-engine/accounts-receivable` | Receivable records, receipt allocations, aging, and control balances |
| `@thezelijah/accounting-engine/accounts-payable` | Payable records, payment allocations, aging, and control balances |
| `@thezelijah/accounting-engine/cash-and-bank-accounting` | Bank statement import and explicit GL matching |
| `@thezelijah/accounting-engine/fixed-asset-accounting` | Asset snapshots, caller-valued depreciation schedules, and journal-linked recognition |
| `@thezelijah/accounting-engine/inventory-accounting` | Inventory valuation snapshots and issue-to-COGS journal evidence |
| `@thezelijah/accounting-engine/revenue-recognition` | Contract-referenced schedules and posted recognition events |
| `@thezelijah/accounting-engine/expense-accounting` | Prepaid/accrual schedules and posted expense recognition |
| `@thezelijah/accounting-engine/management-accounting` | Ledger-derived responsibility-center views with source provenance |
| `@thezelijah/accounting-engine/cost-accounting` | Actual posted cost reporting and standard/actual variance |
| `@thezelijah/accounting-engine/project-accounting` | Project actuals, WIP, contribution, and source-line lineage |
| `@thezelijah/accounting-engine/specialized-accounting` | Versioned source-backed policies and exact effective-date selection |
| `@thezelijah/accounting-engine/foreign-currency-accounting` | Rational FX quotes, exact conversion and monetary remeasurement |
| `@thezelijah/accounting-engine/lease-accounting` | Caller-valued lease schedules and journal-linked recognition |
| `@thezelijah/accounting-engine/financial-instrument-accounting` | Explicit instrument classification and externally valued measurement/ECL |
| `@thezelijah/accounting-engine/tax-accounting` | External current/deferred tax assessment capture |
| `@thezelijah/accounting-engine/intercompany-accounting` | Reciprocal intercompany balances and exact matching |
| `@thezelijah/accounting-engine/consolidation-accounting` | Explicit group scope, component aggregation and journal-backed eliminations |
| `@thezelijah/accounting-engine/fund-accounting` | Fund restrictions, posted movements and exact balances |
| `@thezelijah/accounting-engine/nonprofit-accounting` | Donor/grant activity, restrictions and function summaries |
| `@thezelijah/accounting-engine/cooperative-accounting` | Member share-capital and patronage event records |
| `@thezelijah/accounting-engine/government-accounting` | Appropriation/allotment/obligation/disbursement control snapshots |
| `@thezelijah/accounting-engine/specialized-industry-accounting` | Caller-valued sector measurement records |
| `@thezelijah/accounting-engine/specialized-framework-support` | Metadata-only specialized framework source catalogue |
| `@thezelijah/accounting-engine/regulatory-overlays` | Metadata-only regulator, prudential and recordkeeping catalogue |
| `@thezelijah/accounting-engine/reporting-adapters` | Output artifact manifests with policy/overlay/source provenance |

The shared `common` kernel is re-exported through the root package only. Internal source files are not public import paths.

## Package facade

### ACCOUNTING_ENGINE_PACKAGE_NAME

A readonly string constant containing the stable npm package identity.

## Shared accounting kernel

The shared kernel exports:

- `AccountingDate` and `parseAccountingDate`, which delegate date-only validation to QuantiFi.
- `compareAccountingDates`, `isAccountingDateInRange`, and `isValidAccountingDateRange`; all date ranges use inclusive-start/exclusive-end semantics.
- `AccountingIdentifier`, `AccountingIdentifierKind`, `createAccountingIdentifier`, and `isAccountingIdentifier`.
- `AccountingInstant` and `parseAccountingInstant` for RFC 3339 timestamps that require an explicit timezone.
- `AccountingAuditMetadata`, `AccountingActorReference`, and `AccountingSourceReference`.
- `AccountingError`, `AccountingValidationError`, `AccountingInvariantError`, `AccountingConflictError`, and `AccountingNotFoundError`.
- `cloneAndFreeze`, which clones and recursively freezes plain JSON-like definitions.

Identifiers are caller-supplied stable references, not generated globally by the engine. They are trimmed, case-preserving strings using letters, digits, dot, underscore, colon, slash, or hyphen, with a maximum of 128 characters. Audit timestamps must include seconds and a UTC designator or explicit numeric offset.

## Accounting Foundations

Import from the package root or `@thezelijah/accounting-engine/accounting-foundations`.

### Public contracts

- `LegalEntityReference`
- `AccountingBasisDefinition` and `AccountingBasisFamily`
- `FiscalCalendarDefinition` and `FiscalPeriodization`
- `AccountingPeriodReference` and `AccountingPeriodKind`
- `AccountingDimensionDefinition`, `AccountingDimensionValue`, and `AccountingDimensionAssignment`
- `LedgerBookDefinition`
- `AccountingContext`
- `AccountingFoundationsReader`

The context requires an explicit legal entity, accounting basis, ledger book, fiscal calendar, accounting period, accounting date, dimension assignments, and audit metadata. Cross-references are validated: the book must belong to the entity, the basis and calendar must match the book, and the selected period must belong to that book and calendar.

The functional currency field uses the code type from MajikMoney's public `CurrencyDefinition`. Validation checks the value against MajikMoney's public `CURRENCIES` registry. No alternate money abstraction or currency conversion is defined.

### Validation and factories

- `validateLegalEntityReference`
- `validateAccountingBasisDefinition`
- `validateFiscalCalendarDefinition`
- `validateAccountingPeriodReference`
- `validateAccountingDimensionDefinition`
- `validateLedgerBookDefinition`
- `validateAccountingContext`
- `isSupportedAccountingCurrencyCode`
- `createLegalEntityReference`
- `createAccountingBasisDefinition`
- `createFiscalCalendarDefinition`
- `createAccountingPeriodReference`
- `createAccountingDimensionDefinition`
- `createLedgerBookDefinition`
- `createAccountingContext`

Validation functions return readonly, path-addressable issues. Factories throw `AccountingFoundationsValidationError` when issues exist and otherwise return a detached, recursively frozen copy.

### Date and period rules

- Dates are date-only ISO values in `YYYY-MM-DD` form. No timezone conversion is applied.
- Accounting periods use `startDateInclusive` and `endDateExclusive`.
- A transaction dated exactly at `endDateExclusive` is outside that period.
- Book, basis, and calendar effective dates are also inclusive-start/exclusive-end.
- Fiscal-calendar periodization describes the calendar rule. Period records remain explicit; no locale-based or implicit period generation occurs in this milestone.

Dimension definitions can declare controlled values and an `isRequired` flag. When definitions are supplied to `validateAccountingContext` or `createAccountingContext`, unknown dimension IDs, disallowed values, duplicate assignments, and missing required assignments are rejected. For journal-line dimensions, caller-supplied definitions marked `isRequired` must be assigned on every journal line.

## Chart of Accounts

Import from the package root or `@thezelijah/accounting-engine/chart-of-accounts`.

### Public contracts

- `ChartOfAccountsDefinition`
- `AccountDefinition`
- `AccountType` and `ACCOUNT_TYPES`
- `AccountNormalBalance`
- `AccountPostingBehavior`
- `AccountMappingReference`, `AccountMappingType`, and `AccountMappingUse`
- `ChartOfAccountsReader`
- `CHART_OF_ACCOUNTS_LIMITS`

Account types are asset, liability, equity, revenue, and expense. Normal balance is explicit as debit or credit; no default is inferred from account type. A header account organizes a hierarchy and cannot be a posting target. A postable account is the future journal-line target.

Mappings explicitly identify a source namespace, source code, internal account, mapping type, and target use. Posting mappings must target postable accounts; reporting mappings may target either account behavior. Framework/regulatory mapping references do not implement framework or regulator requirements.

### Validation and factory

- `validateAccountDefinition`
- `validateAccountMappingReference`
- `validateChartOfAccountsDefinition`
- `createChartOfAccountsDefinition`

The validator enforces unique account IDs, case-insensitive account codes, valid parent references, acyclic hierarchies, a maximum hierarchy depth of 32, account/mapping collection limits, valid mapping targets, and chart/book consistency when a ledger-book reference is supplied.

Resource limits are exported through `CHART_OF_ACCOUNTS_LIMITS`: 5,000 accounts, 10,000 mappings, 32 hierarchy levels, 64-character account codes, 256-character names, and 2,000-character descriptions.

Factories validate input, throw `ChartOfAccountsValidationError` when invalid, and return detached recursively frozen definitions.

## Journal Accounting

Import from the package root or `@thezelijah/accounting-engine/journal-accounting`.

### Public contracts

- `JournalEntry`, `JournalEntryInput`, `JournalEntryId`, and `JournalEntryType`
- `JournalLine`, `JournalLineId`, and `JournalLineSide`
- `JournalStatus`, `JournalLifecycleEvent`, `JournalLifecycleEventType`, and `JournalLifecycleCommand`
- `JournalPostingMetadata`
- `JournalValidationContext` and `JournalValidationOptions`
- `JournalBalanceSummary`
- `CreateReversalJournalInput`
- `JournalPostingItem`, `JournalPostingBatchInput`, `PreparedJournalPostingBatch`, and `JournalPostingCommitResult`
- `JournalPostingPort`

A journal references one entity, ledger book, accounting basis, accounting period, and chart version. Each line identifies one account, debit/credit side, positive MajikMoney amount, and optional dimensions. Account references must resolve to `postable` accounts in the selected chart. Header accounts are not valid posting targets.

### Draft creation and validation

- `createJournalEntry(input, validationContext)`
- `validateJournalEntry(journal, validationContext, options?)`
- `calculateJournalBalance(journal, functionalCurrencyCode)`
- `isJournalBalanced(journal, context)`
- `MAX_JOURNAL_LINES`, `MAX_JOURNAL_LINE_DIMENSIONS`, `MAX_JOURNAL_MEMO_LENGTH`, `MAX_JOURNAL_REFERENCE_LENGTH`, and `MAX_JOURNAL_LINE_DESCRIPTION_LENGTH`

A new entry starts as version-one `draft` with a creation event. Drafts may be incomplete or temporarily unbalanced. Submission, approval, and posting require at least two lines, positive non-zero amounts, valid account references, and exact equality between debit and credit totals.

All amount inputs must be `MajikMoney` instances. The amount is a positive magnitude in minor units; the line's side is represented separately as `debit` or `credit`. Currency must match the ledger book's functional currency and MajikMoney's registered minor-unit definition. Foreign-currency posting, automatic conversion, rate lookup, and cross-currency balancing are not supported in this phase.

`calculateJournalBalance` accumulates amounts with `MajikMoney.add` and compares exact `toMinorBigInt()` values. It never converts posted monetary amounts to JavaScript numbers or applies rounding.

### Lifecycle operations

- `submitJournalEntry(journal, command, context)`: draft → submitted; validates exact balance and references.
- `approveJournalEntry(journal, command, context)`: submitted → approved; revalidates the journal.
- `rejectJournalEntry(journal, command)`: submitted → rejected; requires a reason.
- `reopenRejectedJournal(journal, command)`: rejected → draft; requires a reason and preserves rejection history.
- `createReversalJournal(original, input, context)`: creates a new reversal draft with opposite sides, identical amounts, and original-line references.
- `markJournalReversed(original, reversal, command)`: marks the original as reversed only after the linked reversal is posted and all lines exactly counteract the original.

Every transition returns a detached, recursively frozen journal snapshot, increments its version, and appends one lifecycle event. The input snapshot remains unchanged. A posted journal's accounting content is not edited or deleted. Corrections use a separate reversal/adjustment journal.

### Posting batches and idempotency

- `prepareJournalPostingBatch(input)`
- `createJournalPostingRequestFingerprint(input)`
- `commitJournalPostingBatch(batch, port)`
- `JournalPostingPort`
- `MAX_JOURNALS_PER_POSTING_BATCH`, `MAX_LINES_PER_POSTING_BATCH`, and `MAX_POSTING_IDEMPOTENCY_KEY_LENGTH`

A batch contains 1–100 approved journals, at most 5,000 total lines, and must target one ledger book and one accounting period. Its idempotency key is 1–128 characters and is scoped to the ledger book. Preparation validates each journal again and creates immutable posted snapshots plus a canonical JSON request fingerprint.

The fingerprint is a stable request representation, not a cryptographic digest. An adapter may hash it for indexing, but must compare the full canonical payload or an equivalently collision-resistant representation.

A reversal posting item includes the original posted journal in `reversesJournal`. Batch preparation then carries the new posted reversal and the original's new `reversed` lifecycle snapshot in `reversedOriginals`. A production `JournalPostingPort` must enforce a unique `(ledgerBookId, idempotencyKey)` and persist the batch, every posted journal, and every original-journal reversal update in one transaction. It returns the original result as `replayed` for an identical request and throws `JournalIdempotencyConflictError` when a key is reused for a different request. A port must never expose a partially committed batch or persist a reversal without its original's corresponding reversed snapshot. The core defines and validates this contract; durable uniqueness, locking, transactionality, and storage are adapter responsibilities.

### Failure handling

- `JournalValidationError` includes stable validation findings with property paths.
- `JournalTransitionError` indicates an invalid lifecycle transition.
- `JournalIdempotencyConflictError` represents reuse of a ledger-book-scoped key with a different request.
- `JournalPostingPortContractError` indicates that an adapter response does not match the prepared batch.

Journal error codes include `JOURNAL_VALIDATION_FAILED`, `INVALID_JOURNAL_TRANSITION`, `POSTING_IDEMPOTENCY_CONFLICT`, and `POSTING_PORT_CONTRACT_VIOLATION`.

### Scope exclusions

Journal Accounting does not own operational period-control state or close workflows. Those are implemented by the separate Accounting Periods and Close domain. Foreign-currency posting, exchange-rate selection, financial statements, tax calculation, accounting framework interpretation, authentication services, and approval UI remain out of scope.

## Accounting Periods and Close

Import from the package root or `@thezelijah/accounting-engine/accounting-periods-and-close`.

### Public contracts

- `AccountingPeriodControl`, `AccountingPeriodStatus`, `AccountingPeriodCutoffPolicy`, and `AccountingPeriodLifecycleEvent`
- `PeriodAdjustmentAuthorization`, `PeriodAdjustmentKind`, and `PeriodAdjustmentAuthorizationStatus`
- `PeriodCloseChecklist`, `PeriodCloseChecklistItem`, `PeriodCloseApproval`, and `PeriodCloseChecklistStatus`
- `RecurringJournalSchedule`, `RecurringJournalFrequency`, `RecurrenceMonthEndPolicy`, and `RecurringJournalOccurrence`
- `AccountingPeriodRepository` (also exported by the persistence subpath)

### Period controls and lifecycle

- `createAccountingPeriodControl({ id, period, cutoffs?, audit })`
- `softCloseAccountingPeriod(control, command)`
- `closeAccountingPeriod(control, command)`
- `reopenAccountingPeriod(control, command)`
- `validateAccountingPeriodControl(control)`

The control is a separate operational snapshot keyed by the same book and period as an immutable `AccountingPeriodReference`. Its lifecycle is `open` → `soft-closed` → `closed`; reopening a soft-closed or closed period requires a reason and an `authorizationSource`. Every transition creates a new version and appends an actor/time event. Normal and adjustment cutoffs are explicit RFC 3339 instants with a timezone; the engine does not change period status automatically when a cutoff passes.

### Adjustment authorization

- `createPeriodAdjustmentAuthorization(input)`
- `approvePeriodAdjustmentAuthorization(authorization, input, adjustmentCutoffAt?)`
- `rejectPeriodAdjustmentAuthorization(authorization, input)`
- `assertJournalPostingAllowed(input)`
- `validateLateEntryDates(input)`

An authorization names a specific book, period, adjustment kind, reason, evidence, and exact journal IDs. Late-entry authorizations require a source accounting date and source period. The journal target accounting date remains governed by its own period context; the source date is retained as separate provenance. The engine does not calculate accrual/deferral amounts or infer recognition/measurement decisions.

Journal posting items may include `periodAdjustmentAuthorizationId` or `periodCloseChecklistId`. Those references participate in the prepared batch request fingerprint and are enforced by the persistence adapter during commit.

### Close checklist and approval

- `createPeriodCloseChecklist(input)`
- `completePeriodCloseChecklistItem(checklist, itemId, evidence, command)`
- `waivePeriodCloseChecklistItem(checklist, itemId, reason, command)`
- `submitPeriodCloseChecklist(checklist, command)`
- `approvePeriodCloseChecklist(checklist, reason, command)`
- `rejectPeriodCloseChecklist(checklist, reason, command)`

A checklist is scoped to one book/period. Completed tasks require evidence; waived tasks require a reason. Submission is rejected while required tasks are pending. Approval requires distinct actors and the configured `minimumApprovals` threshold. A hard close requires an approved checklist for the same book and period. A closing journal can be posted only in soft-close and with an approved matching checklist.

### Recurring journal schedules

- `createRecurringJournalSchedule(input)`
- `listRecurringJournalOccurrences(schedule, { fromDateInclusive, toDateExclusive, limit? })`
- `pauseRecurringJournalSchedule(schedule, command)`
- `resumeRecurringJournalSchedule(schedule, command)`
- `completeRecurringJournalSchedule(schedule, command)`
- `MAX_RECURRING_OCCURRENCES_PER_REQUEST`

Schedule generation supports daily, weekly, monthly, quarterly, and annual calendar frequencies with explicit interval, end date, and `clamp-to-last-day` or `skip` month-end behavior. Occurrences have deterministic schedule/date keys, are bounded to 500 per request, and do not create journal entries or post automatically.

### Posting-policy behavior

- A registered open period accepts normal journals until the configured normal posting cutoff.
- After normal cutoff, adjusting/reversal journals require an approved authorization naming that exact journal and period.
- A soft-closed period accepts only those authorized adjusting/reversal journals, or closing journals with a matching approved checklist.
- A hard-closed period rejects every new posting. Reopen requires a reason and an external authorization source.
- Periods without a registered control preserve legacy posting behavior and do not provide cutoff/close guarantees.
- Custom persistence providers must enforce the same rules inside their atomic posting transaction; a preflight check outside that transaction is insufficient.

### Limits and non-goals

Control/checklist/authorization/schedule records use versioned append-only snapshots. Checklist tasks are limited to 100, approvals to 10, authorization journal IDs to 100, adjustment evidence references to 20, and generated occurrences to 500 per request. Recurrence generates descriptors only. No automatic journal creation/posting, recognition/measurement engine, tax computation, FX remeasurement, database provider, authentication, RBAC, or approval UI is included.

## Financial Accounting

Import from the package root or the financial-accounting subpath.

### Public contracts

- AccountingPolicyReference, AccountingPolicyReferenceInput, AccountingPolicyReferenceId
- AccountingPolicyKind, AccountingPolicyStatus, AccountingPolicyApproval, AccountingPolicyLifecycleEvent
- AccountingPolicyResolutionQuery
- AccountingPolicyValidationError, AccountingPolicyTransitionError, AccountingPolicyResolutionError

### Policy-reference functions

- createAccountingPolicyReference(input)
- approveAccountingPolicyReference(reference, approval)
- supersedeAccountingPolicyReference(reference, approval)
- validateAccountingPolicyReference(reference)
- resolveAccountingPolicyReference(policies, query)

A policy reference contains exact entity/book/accounting-basis scope, a subject code, recognition or measurement kind, policy title, authoritative source reference, optional framework references, inclusive effective-from and exclusive effective-to dates, draft/approved/superseded status, version, audit, and immutable event history.

The resolver selects exactly one approved reference with matching entity, book, basis, subject, kind, and effective date. Missing and ambiguous matches throw AccountingPolicyResolutionError. No fallback is inferred. The package stores policy references only; it does not interpret standards, calculate accounting treatments, or generate journals.

## Financial Reporting

Import from the package root or the financial-reporting subpath.

### Public contracts

- FinancialStatementMappingSet, FinancialStatementMappingSetInput, FinancialStatementMappingSetId
- FinancialStatementType, FinancialStatementLineDefinition, FinancialStatementLineKind
- FinancialStatementAccountMapping, FinancialStatementAccountExclusion, FinancialStatementAmountBasis, FinancialStatementPositiveSide
- FinancialStatementReconciliationRule
- FinancialStatementCashFlowMovement, FinancialStatementNote
- FinancialStatementPeriodInput, FinancialStatementProjectionInput, FinancialStatementProjection
- FinancialStatementAmount, FinancialStatementLineValue, FinancialStatementReconciliation
- FINANCIAL_REPORTING_LIMITS and FinancialStatementValidationError

### Mapping and projection functions

- createFinancialStatementMappingSet(input)
- validateFinancialStatementMappingSet(mappingSet)
- projectFinancialStatements(input)

A mapping set is scoped to one ledger book and accounting basis. Statement lines are explicitly defined as heading, detail, subtotal, or total. Each postable account in every chart version used in a report must map to a detail line or be explicitly excluded with a reason. The account mapping defines both amount basis (opening balance, period movement, or ending balance) and the side presented as positive (debit or credit). The engine does not infer presentation from the account's type or normal balance.

The projection creates statement of financial position, income statement, cash-flow statement, and statement of changes in equity columns. It accepts one to five periods. The overall output retains the mapping-set ID/version, entity, book, functional currency, and Trial Balance stage. Each column retains the exact framework profile metadata/version, accounting-basis identity/version, jurisdiction, period boundaries, application mode, attestations, entity/book/period/as-of/chart/currency/stage/posting-count provenance, and any explicitly excluded chart accounts with their reasons. Every period must use the same entity, ledger book, accounting basis, functional currency, and Trial Balance stage; different chart versions require their own explicit chart mappings. A filtered Trial Balance is rejected. Dimension-grouped rows are aggregated back to account scope.

### Cash-flow inputs

Cash-flow movements must be supplied explicitly. Each movement contains a positive MajikMoney magnitude, inflow/outflow direction, an operating/investing/financing line, and a source reference. Opening and closing cash amounts come from explicit Trial Balance mappings. The engine checks opening cash plus net supplied movements against closing cash. It does not infer cash-flow categories from Trial Balance totals.

### Signed amounts, notes, and reconciliation

Statement amounts contain a non-negative MajikMoney magnitude, explicit positive/negative/zero sign, and exact signed minor-unit string. All aggregation uses BigInt minor units.

Notes contain an external source reference to disclosure content, related statement line IDs, and policy reference IDs. Projection columns retain Trial Balance provenance, selected policies, and notes. Statement detail lines retain their contributing chart/account mappings; cash-flow detail lines retain movement sources.

Caller-defined reconciliation equations compare exact sums of specified lines. The automatic cash-flow equation is also included. A failed reconciliation is returned as a failed outcome; the engine never changes or forces a statement amount to balance.

Framework profiles are required per reporting period and are resolved through Framework Support. The initial catalogue is metadata-only: it does not implement PFRS, IFRS, US GAAP, IPSAS, or regulator-specific accounting rules. Financial statement publication, statutory disclosure text, filing outputs, recognition/measurement calculations, and cash-flow reconstruction without explicit movement sources remain outside this phase.

## Framework Support

Import from the package root or the framework-support subpath.

### Public contracts

- AccountingFrameworkProfile, AccountingFrameworkProfileInput, AccountingFrameworkProfileId, and AccountingFrameworkFamily
- AccountingFrameworkResolutionQuery, AccountingFrameworkSelection, and AccountingFrameworkBasisSnapshot
- ACCOUNTING_FRAMEWORK_PROFILE_CATALOG, ACCOUNTING_FRAMEWORK_PROFILE_CATALOG_REVIEWED_AT, and ACCOUNTING_FRAMEWORK_LIMITS
- AccountingFrameworkValidationError and AccountingFrameworkResolutionError

### Catalogue and selection functions

- createAccountingFrameworkProfile(input)
- resolveAccountingFrameworkProfile(profiles, query)
- validateAccountingFrameworkProfile(profile)
- validateAccountingFrameworkSelection(selection)

The initial catalogue separates Philippine Full PFRS Accounting Standards, PFRS for SMEs Third Edition, PFRS for SEs, and the global IFRS Accounting Standards reference. A caller must select the exact profile ID and version, supply the matching accounting-basis definition and entity jurisdiction, and specify the reporting-period boundaries. The resolver never chooses a default or silently falls forward to a newer profile.

PFRS for SMEs and PFRS for SEs require a source-backed eligibility attestation. PFRS for SMEs Third Edition requires an explicit early-application election for a reporting period beginning before 2027-01-01. Full PFRS and global IFRS use standard-specific effective-date review evidence rather than pretending all standards share one effective date.

Every Financial Reporting period input includes the resulting immutable selection. Each comparative output column retains the selected profile and accounting-basis ID/version, period dates, jurisdiction, application mode, and supplied attestations. The snapshot is not re-resolved against a mutable catalogue when an old report is read.

All initial catalogue entries are metadata-only. They do not establish entity eligibility, interpret standards, calculate accounting treatment or transition adjustments, create dual-book journals, prepare complete statutory disclosures, or prove regulatory compliance.

## Adapter contracts

`AccountingFoundationsReader` and `ChartOfAccountsReader` are read-only ports. They do not prescribe storage technology. Implementations remain responsible for persistence, authorization, transactionality, concurrent uniqueness, idempotent writes, overlapping effective-version selection, and access control.

## Failure handling

Validation issues expose a stable code, property path, and safe message. Common error codes include `INVALID_ARGUMENT`, `INVALID_IDENTIFIER`, `VALIDATION_FAILED`, `FOUNDATIONS_VALIDATION_FAILED`, `CHART_OF_ACCOUNTS_VALIDATION_FAILED`, `JOURNAL_VALIDATION_FAILED`, `INVALID_JOURNAL_TRANSITION`, `POSTING_IDEMPOTENCY_CONFLICT`, `POSTING_PORT_CONTRACT_VIOLATION`, `INVARIANT_VIOLATION`, `CONFLICT`, `NOT_FOUND`, and `RESOURCE_LIMIT_EXCEEDED`.

## Scope exclusions

Phases 1–3 supply accounting context, chart definitions, double-entry journals, the General Ledger projection, Trial Balance calculations, and provider-neutral persistence. Phase 4 adds period lifecycle/cutoff controls, authorized adjustments, close workflows, and recurring occurrence generation. Financial statements, accounting-standard interpretation, foreign-currency accounting, tax calculations, and regulatory filing remain later milestones.


## General Ledger

Import from the package root or `@thezelijah/accounting-engine/general-ledger`.

### Public contracts

- `LedgerPostingId` and `GeneralLedgerPosting`
- `PreparedGeneralLedgerProjectionBatch`, `GeneralLedgerProjectionCommitResult`, and `GeneralLedgerProjectionPort`
- `PreparedGeneralLedgerRebuild` and `GeneralLedgerRebuildResult`
- `LedgerAccountBalance`
- `MAX_GENERAL_LEDGER_PROJECTION_POSTINGS`, `MAX_GENERAL_LEDGER_REBUILD_POSTINGS`, and `MAX_REVERSAL_CHAIN_DEPTH`

Each committed journal line produces exactly one General Ledger posting with a composite source identity (`journalId` + `journalLineId`). The record preserves its entity, book, accounting basis, period, chart version, account, side, MajikMoney amount, dimensions, accounting date, source journal batch, posting fingerprint, timestamp, and actor.

Reversal postings preserve both their own `journalType` (`reversal`) and an `effectiveJournalType` resolved from the original journal's reversal chain. This allows trial-balance stages to include a reversal in the same stage as the entry it counteracts. Missing or cyclic lineage is rejected.

### Projection and balance operations

- `prepareGeneralLedgerProjectionBatch(result, journalHistory?)`
- `createGeneralLedgerProjectionFingerprint(input)`
- `commitGeneralLedgerProjectionBatch(batch, port)`
- `prepareGeneralLedgerRebuild(journalHistory, bookId, sourceHistoryRevision)`
- `calculateAccountBalance(postings, functionalCurrencyCode)`

Projection creation is pure and deterministic. A projection batch contains one posting per line in the committed journal batch and has a canonical fingerprint. The adapter must atomically append it, replay identical source-batch requests, and reject reuse of the same source batch with different content.

A full-book rebuild uses the latest journal snapshot for each journal ID from complete posted history. It replaces only the derived General Ledger read model; it never changes journal history. The persistence adapter must verify the source journal revision and current General Ledger revision before atomically replacing a projection.

`calculateAccountBalance` accepts postings for one account and one ledger book, validates their functional currency, and returns exact debit/credit totals, ending balances, signed minor-unit balance, and balance side. Amount aggregation uses BigInt minor units; money values are returned as MajikMoney.

## Trial Balance

Import from the package root or `@thezelijah/accounting-engine/trial-balance`.

### Public contracts

- `TrialBalanceStage`: `unadjusted`, `adjusted`, or `post-closing`
- `TrialBalanceQuery` and `TrialBalanceCalculationInput`
- `TrialBalanceDimensionValue`, `TrialBalanceRow`, and `TrialBalance`
- `TrialBalanceValidationError`
- `MAX_TRIAL_BALANCE_POSTINGS`
- `calculateTrialBalance(input)`

The query requires a resolved `AccountingContext`, matching `ChartOfAccountsDefinition`, an explicit `asOfDate` inside the selected period, and complete General Ledger history for the book. The pure calculation API accepts the same query plus `postings`; `AccountingStore.queryTrialBalance` reads the history through its configured persistence adapter.

The provider-backed store query reads both current journal snapshots and General Ledger postings, checks source and projection revisions, and verifies one-to-one journal-line projection completeness before calculating the Trial Balance. A stale or incomplete read model fails with a persistence conflict instead of returning a silently partial Trial Balance.

Opening balances aggregate all posted activity strictly before the selected period start. Current-period activity begins at `startDateInclusive` and includes the selected `asOfDate`; `endDateExclusive` is never included. Stage rules:

- **Unadjusted:** excludes adjusting and closing journals.
- **Adjusted:** includes adjusting journals but excludes closing journals.
- **Post-closing:** includes closing journals that were actually posted; no closing journal is synthesized.

Reversal entries inherit the stage classification of their original journal, including reversal chains. Incomplete or cyclic reversal history is an error. Dimension filters use AND semantics; grouping creates separate account/dimension rows and represents unassigned values explicitly. Zero-balance account rows are opt-in.

Each row exposes opening debit/credit balances, current-period debit/credit movements, ending debit/credit balances, and signed exact minor-unit position. The result reports ending debit and credit totals and whether they reconcile. A non-balanced result is returned as a visible `balanced: false`; it is never silently corrected.

## Provider-neutral persistence

Import from the package root or `@thezelijah/accounting-engine/persistence`.

### Store factory

- `createAccountingStore(options?)`
- `createInMemoryAccountingPersistenceAdapter()`
- `AccountingStore` and `AccountingStoreOptions`
- `AccountingPersistenceAdapter`
- `JournalRepository` and `GeneralLedgerRepository`
- `GeneralLedgerAccountBalanceQuery`
- `AccountingPageRequest`, `AccountingPage<T>`, `JournalQueryFilter`, and `GeneralLedgerQueryFilter`
- `AccountingPersistenceValidationError`, `AccountingPersistenceConflictError`, and `AccountingPersistenceCursorError`

The store exposes `journals` and `generalLedger` repositories, plus `getAccountBalance`, `projectJournalBatch`, `rebuildGeneralLedger`, and `queryTrialBalance` orchestration methods.

The default creates a new in-memory adapter for every store instance:

```ts
const store = createAccountingStore();
```

Inject any provider that implements the public persistence contract:

```ts
const store = createAccountingStore({ adapter: myAccountingPersistenceAdapter });
```

Use the provider-backed account balance convenience when you need a complete exact balance rather than a single page of activity:

```ts
const balance = await store.getAccountBalance({
  context,
  accountId: cashAccountId,
  accountingPeriodId: context.accountingPeriod.id,
});
```

This reads every matching posting page and returns MajikMoney debit/credit totals, ending balance, and signed minor-unit position. The context supplies the ledger book and functional currency.

The core does not bundle IndexedDB, SQLite, Supabase, PostgreSQL, or other provider dependencies. A provider package implements the same interfaces and can be swapped without changing accounting-domain code.

### Repository semantics

Journal repository operations:

- `createDraft(journal)`: persist a version-one draft with its creation event.
- `appendSnapshot(journal, expectedVersion)`: append one valid pre-posting workflow snapshot using optimistic version protection. Accounting content must remain unchanged.
- `getJournal(bookId, journalId)` and `queryJournals(filter)`: read the latest immutable journal snapshot.
- `commitBatch(batch)`: atomic posting/reversal commit inherited from `JournalPostingPort`.
- `getRevision(bookId)`: source-history revision for projection rebuild consistency.

General Ledger repository operations:

- `appendBatch(batch)`: idempotently append an entire derived projection.
- `getPosting(bookId, id)` and `queryPostings(filter)`: read immutable postings.
- `getProjectionRevision(bookId)`: derived projection revision.
- `replaceProjection(input)`: atomically replace a book's rebuildable derived projection after checking source and projection revisions.

The public persistence API intentionally does not expose a generic `put`, `update`, or `delete` for posted journals or ledger postings. Corrections use new journals and reversals. Only the derived General Ledger projection can be replaced through the explicit full-book rebuild contract.

All query pages default to 100 records and accept a maximum of 500. Cursors are opaque and scoped to their query filter and collection generation; stale cursors are rejected to prevent missing or duplicated records. The default in-memory adapter is isolated per `createAccountingStore()` call and loses data when its instance/process is discarded. It is intended for tests, prototypes, and ephemeral workflows, not durable production storage.


## Wave C — subledgers and management accounting

Wave C adds bounded accounting-side contracts for the following workflows. The domain READMEs under `src/core` document the full field-level contracts and limitations.

- `createSubledgerProvenance`, `createSubledgerControlBalance`, and `reconcileSubledgerControlAccounts` create traceable source snapshots and compare debit-positive/credit-negative subledger balances with General Ledger control-account history using exact minor units. Results include variance and journal-line/batch provenance.
- `createReceivable`, `allocateReceipt`, `calculateReceivableAging`, and `calculateReceivableControlBalances` cover customer open items. The payable equivalents are `createPayable`, `allocatePayment`, `calculatePayableAging`, and `calculatePayableControlBalances`.
- `prepareBankStatementImport` validates immutable statement imports. `matchBankStatementLine` validates a caller-selected candidate against accounting context, control account, currency, exact amount, and bank direction; it does not guess matches.
- `createFixedAsset`, `createDepreciationSchedule`, and `recordDepreciation` accept explicit asset inputs, selected policy versions, caller-calculated schedule amounts, and posted journal evidence.
- `createInventoryValuationSnapshot` and `createInventoryIssue` capture source valuation data and require explicit inventory-credit / COGS-debit links. The engine does not select FIFO or weighted-average valuation.
- `createRevenueRecognitionSchedule` / `recordRevenueRecognition` and `createExpenseSchedule` / `recordExpenseRecognition` require caller-selected policy references, explicit period amounts, and posted journal links.
- `calculateManagementAccountingView`, `calculateCostAccountingReport`, `calculateCostVariance`, and `calculateProjectAccountingView` project actual ledger facts using explicit dimension/account classifications and retain journal-line source fingerprints.

All monetary values use MajikMoney. Monetary aggregation and variances use BigInt minor units. Subledger inputs preserve source system, source record/version, event, fingerprint, capture timestamp, and actor. Management and project outputs preserve original posted journal and line identities. The engine does not own upstream customer, supplier, bank, asset, inventory, contract, project-management, procurement, budget, or forecast records.

### Reconciliation convention

Control balances use signed minor units: debit balances are positive and credit balances are negative. The reconciliation variance is General Ledger balance minus the subledger balance. A result is reconciled only when the variance is exactly zero. Callers must supply complete relevant ledger history, including opening postings, and a matching book, entity, basis, control account, currency, and as-of date.

### Scope limitations

These APIs provide accounting records, exact calculations, and provenance contracts; they are not a full ERP implementation. Cash connectivity/payment execution, invoice and procurement lifecycles, physical asset/inventory management, valuation and recognition judgments, enterprise cost models, allocations, budgets, forecasts, and statutory framework interpretation remain external or separately reviewed responsibilities. A scheduled/recognized amount must not be described as compliant with a reporting framework solely because it passes validation.

## Wave D — specialized accounting and group reporting

Wave D adds bounded policy, accounting-fact and reporting-evidence contracts. Each domain README describes its field-level APIs and limitations.

- **Policy foundation:** `createEffectiveDatedAccountingPolicy`, `resolveAccountingPolicySelection`, and `isAccountingPolicyEffectiveOn` enforce exact version, authority/source, jurisdiction, scope and inclusive-start/exclusive-end dates.
- **Foreign currency:** `createExchangeRateQuote`, `convertForeignCurrencyAmount`, and `calculateForeignCurrencyRemeasurement` use explicit rational minor-unit rates, BigInt, caller-selected rounding and explicit P&L/OCI classification.
- **Lease / financial instruments:** `createLeaseAccountingRecord` and `recordLeasePeriodRecognition`, plus `createFinancialInstrumentRecord` and `createFinancialInstrumentMeasurement`, capture caller-valued schedules/measurements and posted journal evidence.
- **Tax:** `createTaxAccountingAssessment` captures external Tax Engine results and source/rule-set version. Tax calculation remains external.
- **Group:** `createIntercompanyBalanceSnapshot` / `matchIntercompanyBalances` and `createConsolidationScope` / `projectConsolidatedBalances` preserve reciprocal balances, explicit scope, upstream method/ownership application and posted eliminations.
- **Specialist accounting:** fund, nonprofit, cooperative, government and specialized-industry functions capture source-backed records and exact minor-unit summaries.
- **Metadata catalogues:** `SPECIALIZED_FRAMEWORK_CATALOG` and `REGULATORY_OVERLAY_CATALOG` are separate metadata-only registers. Publication/issue/effective/source-as-of/deadline dates are not interchangeable.
- **Reporting evidence:** `createReportingArtifactManifest` binds output fingerprints to reporting period, profile/overlay IDs, policy references and source provenance.

All monetary amounts use MajikMoney and BigInt minor units. These APIs do not interpret standards, calculate tax/ECL/actuarial values, choose rates, infer entity eligibility/group control, submit regulator returns, register systems or imply compliance. Catalogue entries are metadata-only; a valid manifest is not a regulator approval.

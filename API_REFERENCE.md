# API Reference

## Package identity and entrypoints

Package: `@thezelijah/accounting-engine`

The package root re-exports the curated API from `src/accounting-engine.ts`. The facade exposes implemented domain contracts from `src/core/index.ts`.

**Current entrypoints:** Domain contracts are consolidated under `/domains`; developer utilities are under `/utils`; application orchestration is under `/client`. Individual domain package subpaths are no longer exported. Root named exports and all persistence/provider subpaths remain available.

Supported subpaths:

| Import path | Purpose |
|---|---|
| `@thezelijah/accounting-engine` | Curated package API |
| `@thezelijah/accounting-engine/domains` | Implemented domain APIs and shared domain primitives |
| `@thezelijah/accounting-engine/utils` | Supported developer utilities, including exact-minor-unit MajikMoney serialization |
| `@thezelijah/accounting-engine/client` | Framework-neutral client lifecycle and typed integration contracts |
| `@thezelijah/accounting-engine/persistence` | Provider-neutral journal, ledger, period, reporting, and jurisdiction/pack evidence repositories |
| `@thezelijah/accounting-engine/persistence/indexeddb` | Opt-in browser/worker IndexedDB adapter, transactional repositories, and namespace backup/restore |
| `@thezelijah/accounting-engine/persistence/sqlite` | Opt-in Node SQLite adapter, transactional repositories, and namespace backup/restore |
| `@thezelijah/accounting-engine/persistence/postgresql` | Opt-in pool-injected PostgreSQL adapter, serializable repositories, advisory-locked migrations, and namespace backup/restore |

The shared `common` kernel is re-exported through the root package only. Internal source files are not public import paths.

## Accounting Engine Client

Import from the package root or `@thezelijah/accounting-engine/client`. The client is the application composition layer over the existing domains and `AccountingStore`.

### Lifecycle and runtime workspace

- `AccountingEngineClient.create(options?)` is the preferred asynchronous factory.
- `AccountingEngineClient.init(options?)` remains a compatibility alias and uses the same subclass-safe factory.
- `client.store` remains available as a low-level provider-neutral escape hatch after initialization.
- `client.workspace.get()`, `set(workspace)`, `clear()`, and `require()` manage a detached immutable `JournalValidationContext` selection.
- `client.state`, `getSnapshot()`, and `subscribe(listener)` expose immutable lifecycle snapshots.
- `on(event, listener)`, `off(event, listener)`, and `offAll()` expose typed in-process events.

Subclasses should acquire asynchronous resources in protected `onInitialize(context)` and release them in `onDispose(context)`. The factory initializes client-owned persistence and registered extensions before the subclass hook. Failure triggers reverse-order cleanup. Client disposal waits for in-flight first-party service operations before closing client-owned persistence. Caller-owned adapters are neither initialized nor closed by the client.

The workspace snapshot exposes only entity, book, basis, and period identity. Workspace selection is not authentication, authorization, persistence, or a security boundary; operations can still accept explicit context for multi-book use.

### First-party service namespaces

- `client.journals`: `createDraft`, `get`, `query`, `submit`, `approve`, `reject`, `reopenRejected`, `createReversal`, and `postBatch`.
- `client.ledger`: `getPosting`, `queryPostings`, `getAccountBalance`, `queryTrialBalance`, `rebuild`, and `projectCommittedBatch`.
- `client.periods`: period control creation/lookup, soft close, hard close, reopen, evidence-based close checklists and approvals, adjustment authorization, and recurring schedule lifecycle/occurrence listing.

These facades delegate to existing domain functions and repositories. State transitions append with expected-version checks. Recurring occurrence generation returns candidate dates only; it does not create or post journals.

A journal commit remains authoritative if the subsequent General Ledger projection fails. `AccountingEnginePostingProjectionError` retains the successful `journalCommit` and reports `journalCommitted: true`. Recover by calling `client.ledger.projectCommittedBatch(error.journalCommit)`; do not issue a second journal commit.

### Endpoint-specific remote APIs

- `AccountingApiClient` is constructed with one absolute endpoint and an injected `AccountingApiTransport`.
- `AccountingApiRequestAuthorizer` can supply fresh authorization headers per request.
- `request(options)` accepts relative endpoint paths, explicit method, query values, optional body, and AbortSignal.
- `initialize()` and `dispose()` manage the endpoint-client lifecycle.

HTTPS is required unless plain HTTP is explicitly enabled for a loopback development host. Route validation prevents origin changes and base-path traversal. The package does not provide Fetch/Axios, credentials, an authentication vendor, service-specific DTOs, caching, retries, or a remote persistence adapter. The transport implementation must prevent authorization headers from being forwarded across cross-origin redirects. Response data remains untrusted and must be validated by the specialized API client.

For the full lifecycle, extension and service boundaries, see the [Accounting Engine Client Guide](src/core/engine/README.md).

## Jurisdiction and Accounting Packs

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `JurisdictionDefinition`, `JurisdictionRelationship`, and `JurisdictionRegistry`
- `AccountingPackManifest`, `AccountingPackKind`, and `AccountingPackSelection`
- `createJurisdictionRegistry`, `createJurisdictionRegistrySnapshot`, `validateJurisdictionRegistrySnapshotInput`, `resolveJurisdictionPath`, and `resolveJurisdictionRelationships`
- `createAccountingPackManifest` and `selectAccountingPack`
- `JURISDICTION_AND_PACK_LIMITS` and `JurisdictionPackValidationError`
- `AuthoritySourceRecord`, `AuthoritySourceRegistry`, `AuthoritySourceVersionReference`, `createAuthoritySourceRegistry`, `findAuthoritySource`, and `validateAuthoritySourceRecord`
- `PackApplicabilityRuleSet`, `createPackApplicabilityRuleSet`, `validatePackApplicabilityRuleSet`, `assessPackApplicability`, and `validatePackApplicabilityAssessmentInput`
- `PackConformanceSuite`, `createPackConformanceSuite`, `assessPackConformance`, and `validatePackConformanceAssessmentInput`
- `PHILIPPINES_AUTHORITY_SOURCE_REGISTRY`, `PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS`, `PHILIPPINES_ACCOUNTING_PACK_CATALOGUE`, and `getPhilippineAuthoritySourceReference`

Jurisdiction paths and relationships use exact definition versions and explicit effective dates. Pack selection requires an exact pack ID/version, caller-resolved jurisdiction versions, entity class, period, and Accounting Engine API contract version. Manifests separate framework adoption, regulatory/prudential, recordkeeping, industry, and export concerns. They remain metadata only. The Wave F evaluator requires exact source/version records, reviewed rule-set evidence, verified effective-dated facts, matching rules, and a separate approved case review before it returns a definitive result. It does not infer eligibility, authenticate legal sources, interpret standards or certify compliance. The bundled Philippine catalogue is discovery metadata only; source records remain revalidation-required and are not selectable executable packs.

## Accounting Actuals

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `AccountingActualsQuery` and `AccountingActualsSnapshot`
- `readAccountingActuals(store, query)`
- `ACCOUNTING_ACTUALS_LIMITS` and `AccountingActualsValidationError`

The reader requires an explicit context, chart, as-of date, and Trial Balance stage. It pages complete journal and General Ledger histories under stable revisions, rebuilds and compares the expected projection against persisted postings, then returns an unfiltered Trial Balance and lineage-preserving postings through the selected date. Incomplete or mismatched history is rejected. This is a downstream read contract only; no Budget Engine dependency, callback, or budget data is introduced.

## Audit Support

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `AuditEvidenceRegisterInput` and `AuditEvidenceRegister`
- `AuditRequest`, `AuditScheduleReference`, `AuditWorkingPaperReference`, and `AuditFinding`
- `ProposedAuditAdjustment`, `AuditManagementResponse`, and `AuditorOpinionEvidence`
- `createAuditEvidenceRegister(input)` and `validateAuditEvidenceRegisterInput(input)`
- `AUDIT_SUPPORT_LIMITS` and `AuditSupportValidationError`

The register validates entity/period scope, source references, record bounds, workflow values, and local cross-references, then returns a detached immutable snapshot. Proposed adjustments refer to external records and do not create journals. Auditor identity and opinion details are externally attributed input, not authenticated or verified by the package. Every register reports `assuranceAssessment: "not-assessed"`; an evidence reference does not certify independence, report authenticity, audit scope, or audited financial statements. Persistence and access authorization remain consumer/provider responsibilities.

## MIS Reporting

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `MISReportInput`, `MISReport`, `MISExternalSeries`, and `MISMetric`
- `createMISReport(input)` and `validateMISReportInput(input)`
- `MIS_REPORTING_LIMITS` and `MISReportingValidationError`

MIS Reporting composes one complete, reconciled, unfiltered Accounting Actuals snapshot with caller-supplied external series. Each series and metric retains ownership, source revision, source references, and classification. Money values use MajikMoney in the actuals functional currency; quantity values use bounded decimal strings and explicit units. Dates must fall within the actuals period. Snapshot metadata and Trial Balance consistency are validated, but source authenticity is not authenticated. The module does not calculate financial actuals, operational metrics, budgets, commitments, forecasts, or scenarios, and it does not convert currency or make assurance claims.

## Reconciliation

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `ReconciliationScope`, `ReconciliationSourceSnapshot`, `ReconciliationSourceItem`, and `ReconciliationRunInput`
- `ReconciliationRun`, `ReconciliationAccountResult`, `ReconciliationMatch`, and `ReconciliationException`
- `createReconciliationRun(input)` and `validateReconciliationRunInput(input)`
- `toReconciliationItemsFromBankStatementImport`
- `toReconciliationItemsFromOpenItems`
- `toReconciliationItemsFromSubledgerControlBalance`
- `toReconciliationItemsFromInventorySnapshots`
- `toReconciliationItemsFromFixedAsset`
- `toReconciliationItemsFromTrialBalance`
- `createLedgerMatchingReference` and `reconcileFinancialStatementColumn`
- `RECONCILIATION_LIMITS` and `ReconciliationValidationError`

A reconciliation run requires an `AccountingActualsSnapshot` produced by `readAccountingActuals`. The actuals snapshot must be complete and reconciled, and its entity, book, accounting basis, period, as-of date, and functional currency must exactly match the run scope. This preserves both the journal-history and General Ledger projection revisions/fingerprint.

Source normalizers preserve explicit source snapshots and source fingerprints. Signed minor units are debit-positive and credit-negative. Bank inflows are positive and outflows negative; callers select transaction date or value date. AR/AP open items, subledger control balances, inventory values, fixed assets, and Trial Balance rows are converted to their associated control accounts. The financial-statement column comparer recomputes lines with explicit account mappings from the exact Trial Balance and mapping-set version; externally supplied lines remain unassessed.

Line-level matching is attempted only when the caller supplies an identical matching reference on both sides. A match also requires exact account, currency, signed amount, and accounting date equality. Duplicate, missing, ambiguous, and value-mismatch references remain exceptions. No fuzzy matching, automatic tolerance, conversion, forced balancing, source mutation, or journal posting is performed. Account/currency totals remain visible even when item matching was not requested.

The run is a deterministic comparison snapshot, not evidence that external source records are authentic or complete. Source completeness and fingerprints are caller-supplied declarations.

## Disclosure coverage assessment

The Notes and Disclosures module exposes `DisclosureRequirementSet`, `DisclosureRequirement`, `DisclosureCoverageAssessmentInput`, and `DisclosureCoverageAssessment`, plus `validateDisclosureCoverageAssessmentInput(input)` and `assessDisclosureCoverage(input)`.

A requirement set records an exact framework profile version, accounting-basis version, jurisdiction, entity class, effective dates, authority/source record version, source-catalogue revision, reviewer, and explicit note/section requirements. The assessment rejects mismatched report/profile/basis/jurisdiction/entity-class/date scope and reports missing notes, missing section kinds, unsupported items, and pending professional-judgment review.

This assesses only a caller-maintained requirement set. The SDK does not fetch/authenticate authority, research or select applicable standards, decide that a requirement set is legally exhaustive, interpret PFRS/IFRS, or certify compliance. The existing Note Assembly `coverageAssessment` remains `not-assessed`; an explicit assessment is a separate immutable record.

## Report Artifacts

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `ReportArtifactInput`, `ReportArtifact`, `ReportArtifactSourceSnapshot`, and `ReportArtifactContent`
- `createReportArtifact(input)` and `validateReportArtifactInput(input)`
- `ReportArtifactValidationError`

A manifest binds an external artifact to its accounting period/scope, exact source snapshot identifiers/versions/fingerprints, renderer/version, file format, MIME type, byte length, SHA-256 digest, external storage reference, generator and audit metadata. The caller must render and store the bytes; the caller-supplied digest is shape-validated, not computed or verified by the SDK. No file renderer, upload, credentials, network access, retention scheduler, or regulator filing is included.

## Wave E reporting persistence

Every `AccountingStore` exposes `store.reporting` with versioned repositories for reconciliation runs, disclosure assemblies, disclosure coverage assessments, audit evidence registers, MIS reports, and report-artifact manifests, plus `store.jurisdictionPacks` for jurisdiction registry snapshots, pack manifests, authority-source registries, applicability rules/assessments, and conformance suites/assessments. Both default implementations are process-local and isolated per store. Identical replay at the same ID/version returns the stored snapshot; conflicting content is rejected; new versions append sequentially.

A custom `AccountingPersistenceAdapter` may implement optional `reporting` and `jurisdictionPacks` properties to persist Wave E/Wave F snapshots in its own provider. When omitted, `createAccountingStore` supplies separate in-memory fallbacks; these records do not become durable merely because the journal, ledger, or period repositories use a custom provider. Durable transaction, concurrency, access-control, migration, backup and recovery behavior must be tested against the actual provider.

## IndexedDB persistence provider

Import `IndexedDBAdapter` and `openIndexedDBDatabase` from the opt-in `@thezelijah/accounting-engine/persistence/indexeddb` subpath. The adapter uses native IndexedDB object-store transactions for Journal, General Ledger, Accounting Period, and the shared Wave E/F snapshot repositories. It preserves MajikMoney minor units and supports bounded revision-bound queries, idempotent posting/projection commits, checksummed namespace backup, and atomic namespace restore.

The package root and generic `/persistence` entrypoint do not import IndexedDB-specific modules. Call `openIndexedDBDatabase(name)` to open/upgrade the current schema before constructing the adapter. Browser storage may be cleared or evicted; `durable` defaults to false and setting it true is an application/operator attestation, not a guarantee. `crossProcessConcurrency` remains false until supported-browser multi-tab conformance is demonstrated. Backup checksums detect payload changes but do not authenticate the backup source; encryption and remote retention remain application responsibilities. See the [IndexedDB provider guide](src/core/persistence/providers/indexeddb/README.md).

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

Import from the package root or `@thezelijah/accounting-engine/domains`.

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

Import from the package root or `@thezelijah/accounting-engine/domains`.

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

Import from the package root or `@thezelijah/accounting-engine/domains`.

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

Import from the package root or `@thezelijah/accounting-engine/domains`.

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

FinancialStatementNote remains the metadata record for an external note source, related statement-line IDs and policy-reference IDs. The separate Notes and Disclosures module assembles explicit calculated-schedule, externally-supplied, professional-judgment and unsupported sections against one selected projection column; it preserves the report framework/basis snapshot, statement-line and policy references, and evidence sources. A separate coverage assessor compares an assembly with a caller-maintained, exact-version, effective-dated DisclosureRequirementSet and reports missing/unsupported sections and review gaps. It assesses only that supplied set; it does not authenticate authority or certify that the catalogue is legally exhaustive.

Caller-defined reconciliation equations compare exact sums of specified lines. The automatic cash-flow equation is also included. A failed reconciliation is returned as a failed outcome; the engine never changes or forces a statement amount to balance.

Framework profiles are required per reporting period and are resolved through Framework Support. The initial catalogue is metadata-only: it does not implement PFRS, IFRS, US GAAP, IPSAS, or regulator-specific accounting rules. Financial statement publication, statutory disclosure text, filing outputs, recognition/measurement calculations, and cash-flow reconstruction without explicit movement sources remain outside this phase.

### Report coverage and assurance boundaries

The current public reporting APIs expose the following scope:

| Deliverable | Current API support | Boundary |
|---|---|---|
| Trial Balance | Implemented | Unadjusted, adjusted and post-closing projections; source completeness checks apply. |
| Balance Sheet | Implemented as Statement of Financial Position | Explicit chart-version mappings and ending Trial Balance balances are required. |
| Cash Flow Statement | Implemented with explicit inputs | Caller supplies classified, source-referenced cash movements; automatic direct/indirect reconstruction is not provided. |
| Profit and Loss | Implemented as Income Statement | Explicit mappings and current-period movements are required. |
| Audited Balance Sheet | Not an audit opinion | Accounting reports/evidence can support external audit preparation; independent auditor sign-off remains external. |
| Statement of Changes in Equity | Implemented as mapped projection | Explicit opening, movement and ending mappings; no equity journal generation is inferred. |
| Notes to Accounts | Structured assembly and caller-set coverage assessment | The Notes and Disclosures module assembles four explicit source-linked section kinds and can assess coverage against a caller-maintained exact-version requirement set. The SDK does not curate or certify the completeness of that set. |
| Budget Report | Externally owned | Budget Engine owns budget records and calculations; Accounting Engine supplies posted actuals and accounting context only. |
| MIS Report | Bounded composition implemented | Complete revision-pinned actuals are composed with explicitly sourced operational and planning series; external ingestion and calculations remain downstream. |
| Reconciliation Statement | Unified source-versioned workflow implemented | Reconciles normalized source snapshots against complete Accounting Actuals, preserving exact variances, revisions, and unmatched/ambiguous/mismatched exceptions. External source integrations remain separate; line matching uses explicit caller references, not fuzzy matching. |

The Notes and Disclosures, Audit Support, MIS Reporting, unified Reconciliation, and report-artifact manifest APIs are published. Authoritative framework/industry disclosure catalogues and professional applicability review remain open; the coverage assessor evaluates only the caller-maintained requirement set. External bank/payroll/tax/regulator integrations and report rendering/storage remain separate work. See [Notes and Disclosures](src/core/notes-and-disclosures/README.md), [MIS Reporting](src/core/mis-reporting/README.md), [Reconciliation](src/core/reconciliation/README.md), and [Reporting and Assurance](docs/architecture/REPORTING_AND_ASSURANCE.md).

### Downstream Budget Engine integration

The dependency direction is `Budget Engine -> Accounting Engine`. Budget Engine may consume Accounting Engine's public posted-actual and accounting-context APIs. Accounting Engine does not depend on, import, invoke, accept a callback from, or host a Budget Engine class/function. Any bridge belongs in Budget Engine or application composition. Budget definitions, approvals, commitments, forecasts and budget-versus-actual calculations remain outside this SDK. See [Accounting-to-Budget Engine Boundary](docs/architecture/ACCOUNTING_TO_BUDGET_ENGINE.md).

## Notes and Disclosures

Import from the package root or the notes-and-disclosures subpath.

### Public contracts

- DisclosureAssemblyInput, DisclosureAssembly, DisclosureAssemblyId, DisclosureAssemblyStatus
- DisclosureNoteInput, DisclosureNote, DisclosureSection and its four discriminated variants
- DisclosureMeasurement, DisclosureMeasurementValue, DisclosureReportSnapshot and DisclosureAssemblySummary
- DisclosureValidationError and NOTES_AND_DISCLOSURES_LIMITS

### Assembly functions

- createDisclosureAssembly(input)
- validateDisclosureAssemblyInput(input)

Provide one complete FinancialStatementProjection and a zero-based selected-column index. The assembly derives mapping-set ID/version and common entity/book/basis/currency/stage from the projection. Every note metadata record in that selected column must be represented exactly once with at least one section. Sections preserve exact references to statement lines and policy snapshots.

The four section kinds are:
- Calculated schedule: caller-prepared measurements, method/version metadata and per-measurement source references; no schedule calculation is performed here.
- Externally supplied: caller-provided text and its source record/version.
- Professional judgment: preparer narrative, actor/time and evidence references, with reviewer actor/time supplied together or omitted together.
- Unsupported: reason and caller-declared required/optional state; required unsupported sections make the assembly incomplete.

Money measurements use MajikMoney, a separate explicit sign and the selected report column functional currency. The factory returns a detached immutable snapshot and retains Trial Balance source, framework/basis selection, note metadata, statement-line identities, policy references and audit provenance.

Assembly status is assembled, requires-review or incomplete according to pending judgment reviews and required unsupported sections. The status is not a framework completeness assessment; every output sets coverageAssessment to not-assessed. Framework/industry applicability, mandatory-note catalogues, complete statutory prose, filing, audit opinion and persistence remain outside this module.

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

`AccountingFoundationsReader` and `ChartOfAccountsReader` are read-only ports. Persistence and source adapters use documented accounting-owned contracts; they do not prescribe one storage technology or external system. First-party adapters are delivered in this repository/package through opt-in subpaths, not separate official adapter packages by default. Optional provider/source SDKs must not be loaded by the root facade. Implementations remain responsible for persistence, authorization, transactionality, concurrent uniqueness, idempotent writes, overlapping effective-version selection, source-version checks, and access control.

## Failure handling

Validation issues expose a stable code, property path, and safe message. Common error codes include `INVALID_ARGUMENT`, `INVALID_IDENTIFIER`, `VALIDATION_FAILED`, `FOUNDATIONS_VALIDATION_FAILED`, `CHART_OF_ACCOUNTS_VALIDATION_FAILED`, `JOURNAL_VALIDATION_FAILED`, `INVALID_JOURNAL_TRANSITION`, `POSTING_IDEMPOTENCY_CONFLICT`, `POSTING_PORT_CONTRACT_VIOLATION`, `INVARIANT_VIOLATION`, `CONFLICT`, `NOT_FOUND`, `RESOURCE_LIMIT_EXCEEDED`, `FOREIGN_CURRENCY_VALIDATION_FAILED`, `LEASE_ACCOUNTING_VALIDATION_FAILED`, `INTERCOMPANY_ACCOUNTING_VALIDATION_FAILED`, `CONSOLIDATION_ACCOUNTING_VALIDATION_FAILED`, `FUND_ACCOUNTING_VALIDATION_FAILED`, and `GOVERNMENT_ACCOUNTING_VALIDATION_FAILED`.

## Scope exclusions

Phases 1–4 supply accounting context, chart definitions, double-entry journals, General Ledger, Trial Balance, provider-neutral persistence, period lifecycle/cutoff controls, authorized adjustments, close workflows, and recurring occurrence generation. Wave B adds financial statement projections and metadata-only framework selection; Wave C adds accounting subledgers and management/project actuals. Wave D has merged bounded public domains for Foreign Currency, Lease, Intercompany, Consolidation, Fund and Government Accounting (PRs #31–#36), plus Tax Accounting evidence recording and caller-valued Specialized Industry measurements (PR #37). PR #38 merged caller-evidenced fund restriction releases, paired transfers and normalized fund-to-GL reconciliation. None of these bounded domains implies complete standards coverage. Framework interpretation, tax computation, full group consolidation, authoritative budget integrations, COA/PAG treatments, regulator filing and unreviewed sector treatment remain outside the verified API.


## General Ledger

Import from the package root or `@thezelijah/accounting-engine/domains`.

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

Import from the package root or `@thezelijah/accounting-engine/domains`.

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
- `AbstractAccountingPersistenceAdapter` for provider-specific classes that implement the repository ports
- `AccountingStore` and `AccountingStoreOptions`
- `AccountingPersistenceAdapter`
- `ReportingPersistenceAdapter`, `JurisdictionPackPersistenceAdapter`, and `ReportingSnapshotRepository<T>`
- `createInMemoryReportingPersistenceAdapter()` and `createInMemoryJurisdictionPackPersistenceAdapter()`
- `JournalRepository`, `GeneralLedgerRepository`, and `AccountingPeriodRepository`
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

For class-based providers, extend `AbstractAccountingPersistenceAdapter` and supply its `journals`, `generalLedger`, and `periods` repositories. The base class is an extension point only; it does not provide database transactions, durability, tenant isolation, or recovery behavior.

Use the provider-backed account balance convenience when you need a complete exact balance rather than a single page of activity:

```ts
const balance = await store.getAccountBalance({
  context,
  accountId: cashAccountId,
  accountingPeriodId: context.accountingPeriod.id,
});
```

This reads every matching posting page and returns MajikMoney debit/credit totals, ending balance, and signed minor-unit position. The context supplies the ledger book and functional currency.

The provider-neutral framework layer does not eagerly load database runtimes. First-party SQLite, IndexedDB, and PostgreSQL implementations ship behind opt-in package subpaths in this same repository/package. Hosted-provider adapters remain consumer-owned unless separately implemented and conformance-tested. Consumer-owned custom providers remain supported. Interface compatibility alone does not prove durability or transaction guarantees; one store uses one composite adapter.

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

These APIs provide accounting records, exact calculations, and provenance contracts; they are not a full ERP implementation. Cash connectivity/payment execution, invoice and procurement lifecycles, physical asset/inventory management, valuation and recognition judgments, enterprise cost models, allocations, budgets, forecasts, and statutory framework interpretation remain external or separately reviewed responsibilities. Budget Engine is a downstream consumer of Accounting Engine actuals; no Budget Engine integration callback or dependency is hosted by this package. A scheduled/recognized amount must not be described as compliant with a reporting framework solely because it passes validation.


## Wave F applicability and conformance

The `jurisdiction-and-packs` entrypoint also exposes the source-backed Wave F contracts:

- `createAuthoritySourceRegistry(input)` validates exact source IDs/versions, authority host/HTTPS URL constraints, source-date posture, amendments/supersession, review level and limitations. `findAuthoritySource(registry, { id, version })` retrieves one exact version and never chooses a latest record.
- `createPackApplicabilityRuleSet(input)` validates a declarative rule set bound to one pack/version, jurisdiction/version, entity class, effective window and exact authority sources. `validatePackApplicabilityRuleSet(input)` returns validation findings without creating an output.
- `assessPackApplicability(input)` evaluates exact caller-supplied facts and source versions. A definitive `applicable` or `not-applicable` result requires a professionally-reviewed rule-set status, sources marked reviewed-current, verified required facts, no contradictory matches, and an approved case-specific decision review. Missing/unverified/stale inputs fail closed.
- `createPackConformanceSuite(input)` validates an exact pack/version fixture suite. `assessPackConformance(input)` compares observations from an external test runner; the SDK does not execute the fixture code. A `passed` status covers only that declared fixture set, not full standards coverage or regulator accreditation.
- Philippine discovery data is exported as `PHILIPPINES_AUTHORITY_SOURCE_REGISTRY` and `PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS`. The bundled sources are revalidation-required, the blueprints are metadata-only, and no Philippine legal rule set is claimed to be professionally approved.

The downstream consumer contract is documented in [Accounting Actuals Consumer Contract](docs/integrations/ACCOUNTING_ACTUALS_CONSUMER_CONTRACT.md). No Budget Engine adapter or dependency is added to this package.


### Wave F provenance rules

- A source marked `reviewed-current` must include `reviewLevel: "professional-review-recorded"` and a source reference for the professional review evidence. Applicability assessments retain the exact authority registry ID/version/review date and exact authority-source IDs/versions.
- Every applicability outcome is bound to the selected pack manifest's declared jurisdiction and entity class, the corresponding rule-set scope, and the full reporting-period effective window. The engine does not infer missing entity facts.
- Conformance suites pin an exact authority registry ID/version and pack ID/version. Assessments compare exact observed fingerprints and preserve execution timestamps; they do not execute fixtures.


## Wave G — persistence adapter extension API

The `persistence` entrypoint exposes the reusable provider extension framework:

- `BaseAdapter<TConfiguration>` is the primary abstract base for a provider adapter. A subclass supplies `journals`, `generalLedger`, and `periods`, and passes descriptor, configuration, capability declarations, lifecycle hooks, and optionally a snapshot storage driver to `super(...)`.
- `PersistenceAdapterDescriptor` provides a safe adapter ID, provider name, adapter version, and namespace. It must not contain credentials or connection strings.
- `PersistenceAdapterCapabilities` records provider-declared durability, atomic transaction, cross-process concurrency, migration, and backup/restore capabilities. These declarations are not verification results.
- `PersistenceAdapterLifecycle` optionally supplies initialize, close, health check, migration, backup, and restore callbacks. Provider implementations own their actual locking, migration checksums, transactional backup, checksum verification and recovery behavior.
- `PersistenceSnapshotStorageDriver` supplies atomic transactional `read`, `readLatest`, and `insert` operations. `BaseSnapshotRepository<T>` uses it to implement sequential immutable versions, exact replay and conflict semantics for reporting and jurisdiction/pack snapshots.
- `InMemoryPersistenceSnapshotStorageDriver` and `InMemoryAdapter` are isolated in-process reference implementations. `createAccountingStore()` now uses `InMemoryAdapter` by default.
- `AbstractAccountingPersistenceAdapter` remains available for existing custom adapters but is deprecated for new implementations.

The Wave G framework entrypoint does not load any concrete provider implementation. The package currently ships first-party SQLite, IndexedDB, and PostgreSQL adapters through separate opt-in subpaths; their provider-specific guides document implemented behavior and remaining conformance gaps. Hosted-provider implementations remain consumer-owned unless separately implemented and verified. No provider should be described as production-ready until its actual integration and conformance tests pass.


## Wave H — first-party persistence providers

SQLite, IndexedDB, and PostgreSQL are available through separate opt-in subpaths: `/persistence/sqlite` for Node deployments, `/persistence/indexeddb` for browser/worker deployments, and `/persistence/postgresql` for server and managed relational deployments. All three implementations are isolated from the package root and generic `/persistence` entrypoint. Each has provider-specific migration, transaction, repository, and namespace backup/restore behavior documented below and in its provider guide. Full provider conformance and deployment-specific recovery evidence remain outstanding; none is certified production-ready.

### SQLite AccountingPersistenceAdapter

Import the SQLite provider explicitly from `@thezelijah/accounting-engine/persistence/sqlite`. The package root and generic `/persistence` entrypoint do not eagerly import Node's built-in SQLite module.

- `SQLiteAdapter extends BaseAdapter` composes the required Journal, General Ledger, and Period repositories with the shared Wave E/F snapshot repositories.
- `SQLiteJournalRepository` implements immutable journal snapshots, optimistic workflow appends, bounded revision-bound queries, book-scoped idempotency, atomic posting/reversal commits, and period-policy checks inside the posting transaction.
- `SQLiteGeneralLedgerRepository` implements idempotent projection batches, indexed account/period/date/dimension queries, revision-bound cursors, and whole-book replacement guarded by journal-history and projection revisions.
- `SQLiteAccountingPeriodRepository` implements versioned period controls, close checklists, adjustment authorizations, and recurring journal schedules.
- `SQLiteDatabase`, `SQLiteTransaction`, and `SQLiteTransactionMode` define the async database/transaction boundary for custom drivers.
- `NodeSQLiteDatabase` and `openNodeSQLiteDatabase` provide an optional wrapper over Node's built-in `node:sqlite` API without adding a native npm dependency.
- `applySQLiteMigrations`, `SQLiteMigration`, and `calculateSQLiteMigrationChecksum` expose ordered checksummed migrations: v1 creates Wave E/F snapshots and v2 creates accounting repository tables.
- `encodeSQLiteSnapshot` and `decodeSQLiteSnapshot` preserve MajikMoney currency codes and exact minor-unit strings.
- `createSQLiteNamespaceBackup` and `restoreSQLiteNamespaceBackup` provide namespace-scoped logical export and atomic restore. `SQLiteAdapter.createBackup()` and `restoreBackup()` expose them through the standard adapter lifecycle.

Example:

~~~ts
import { createAccountingStore } from "@thezelijah/accounting-engine";
import {
  SQLiteAdapter,
  openNodeSQLiteDatabase,
} from "@thezelijah/accounting-engine/persistence/sqlite";

const database = await openNodeSQLiteDatabase("./accounting.sqlite");
const adapter = new SQLiteAdapter(database, {
  namespace: "tenant-a",
  durable: true,
  crossProcessConcurrency: true,
  closeDatabaseOnClose: true,
});
const store = createAccountingStore({ adapter });
await adapter.initialize();

// The adapter's logical backup includes only this namespace.
const backup = await adapter.createBackup();
// Store the backup securely outside the database before relying on it for recovery.
~~~

Declare `durable` and `crossProcessConcurrency` only when they accurately describe the configured database and transaction implementation. The first-party Node wrapper uses native SQLite transaction locks; its default journal mode is WAL. In Node 22.5–22.12, the runtime requires `--experimental-sqlite`; Node 22.13 and later supported releases do not require that flag.

Journal history and its General Ledger projection intentionally commit separately; the projection is retryable and rebuildable from committed journal history. Backup/restore is a checksummed logical namespace export, not a raw database-file/WAL copy; restore requires the exact installed schema version, verifies the payload and migration checksums, and atomically replaces only the target namespace. The SHA-256 digest is an integrity check, not a backup signature or authenticity guarantee. Full independent-connection, multi-process, contention, and provider-conformance evidence remain outstanding, so this is not a production-readiness certification.


### PostgreSQL AccountingPersistenceAdapter

Import the PostgreSQL provider explicitly from `@thezelijah/accounting-engine/persistence/postgresql`. It accepts a structural connection-pool contract; the package does not import or bundle a PostgreSQL client. The `pg` package is an optional peer dependency for applications using node-postgres.

- `PostgreSQLAdapter extends BaseAdapter` composes the Journal, General Ledger, and Period repositories with the shared Wave E/F snapshot repositories.
- `PostgreSQLDatabase`, `PostgreSQLPool`, `PostgreSQLClient`, and `PostgreSQLTransaction` define the connection-scoped asynchronous database contract.
- `PostgreSQLDatabase.transaction()` pins each callback to one checked-out client. Accounting writes use `SERIALIZABLE`; deferred reads use a repeatable-read, read-only snapshot.
- Serialization failures (`40001`), deadlocks (`40P01`), and unique-key races (`23505`) receive bounded retries. Transaction callbacks may be replayed and must not perform external side effects.
- `compilePostgreSQLParameters` converts repository positional placeholders to PostgreSQL `$1`-style parameters while preserving quoted strings, identifiers, comments, and dollar-quoted bodies.
- `applyPostgreSQLMigrations`, `PostgreSQLMigration`, and `calculatePostgreSQLMigrationChecksum` provide checksummed v1/v2 migrations under a PostgreSQL transaction-scoped advisory lock.
- `encodePostgreSQLSnapshot` and `decodePostgreSQLSnapshot` preserve MajikMoney currency codes and exact minor-unit strings.
- `createPostgreSQLNamespaceBackup` and `restorePostgreSQLNamespaceBackup` provide a checksummed logical namespace export and atomic restore through the standard adapter lifecycle.

Example:

~~~ts
import { Pool } from "pg";
import { createAccountingStore } from "@thezelijah/accounting-engine";
import {
  PostgreSQLAdapter,
  PostgreSQLDatabase,
} from "@thezelijah/accounting-engine/persistence/postgresql";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
});
const database = new PostgreSQLDatabase(pool, {
  maxTransactionRetries: 3,
  retryDelayMs: 10,
});
const adapter = new PostgreSQLAdapter(database, {
  namespace: "tenant-a",
  durable: false,
  crossProcessConcurrency: false,
  closeDatabaseOnClose: true,
});
const store = createAccountingStore({ adapter });
await adapter.initialize();
~~~

The `pg` client must be installed by the application; it is not loaded by the package root or generic persistence entrypoint. Set `durable` and `crossProcessConcurrency` to true only when the actual database deployment, pool behavior, recovery policy, and independent-pool conformance support those declarations. This provider is not certified production-ready by the presence of the adapter or its capability flags.

PostgreSQL backup/restore is a logical namespace export, not a physical base backup, WAL archive, or point-in-time recovery substitute. Restore requires an exact schema version, validates the payload and migration checksums, and atomically replaces only the target namespace. The SHA-256 digest is an integrity check, not a signature or authenticity guarantee. Deployment-specific backup retention, encryption, failover, and recovery remain operational responsibilities. See the [PostgreSQL provider guide](src/core/persistence/providers/postgresql/README.md).


## Accounting Overlays

Import from `@thezelijah/accounting-engine/domains`. The API provides `BaseAccountingOverlay`, country/jurisdiction, subnational/territory, framework, authority, regulatory, recordkeeping, industry and reporting/export base classes, `createAccountingOverlayDefinition`, and `composeAccountingOverlays`.

Composition resolves exact overlay ID/version parents for an explicit reporting period, validates country/effective-date scope and typed contributions, and fails closed on missing parent versions, cycles, conflicting component versions or unresolved exact authority-source references. It does not choose a framework or decide legal applicability.

The catalogue exports the shared root and separate Philippines country, PFRS, SEC, BSP, Insurance Commission, CDA, COA and BIR overlays. Philippine sources remain revalidation-required and pack blueprints metadata-only.


## Foreign Currency Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (merged PR #31).

### Public contracts

- `ForeignCurrencyExchangeRateQuote` and `ForeignCurrencyExchangeRateKind`
- `ForeignCurrencyPosition`
- `ForeignCurrencyConversion` and `ForeignCurrencyRoundingMode`
- `ForeignCurrencyRemeasurement`
- `ForeignCurrencyAccountingValidationError`

### Public functions

- `validateForeignCurrencyExchangeRateQuote(input)`
- `createForeignCurrencyExchangeRateQuote(input)`
- `validateForeignCurrencyPosition(input)`
- `createForeignCurrencyPosition(input)`
- `convertForeignCurrencyAmount(amount, quote, roundingMode, conversionDate?)`
- `calculateForeignCurrencyRemeasurement(position, conversion, classification, asOfDate, provenance)`

A quote retains its source/target currencies, rate date, observed timestamp, half-open effective window, rate kind, fixed `target-minor-units-per-source-minor-unit` convention, positive rational numerator/denominator, approved measurement policy, and source provenance. The resolver requires the policy to match the exact entity/book/accounting basis and `foreign-currency-accounting` subject and to be approved/effective on the rate and conversion dates.

Conversion uses `BigInt` minor units and never floating-point arithmetic. The result retains exact source/target `MajikMoney` amounts, the quote, conversion date, rounding mode, and signed remainder numerator. Remeasurement validates the position context and quote direction, recomputes the conversion, rejects altered result amounts/remainder, and returns a gain/loss difference whose asset/liability sign is deterministic. The caller supplies P&L/OCI classification; no journal is generated or posted.

The module does not fetch or select rates, determine functional currency, perform initial recognition/settlement/foreign-operation translation, or claim complete PAS 21/IAS 21 compliance. It is a bounded accounting evidence/calculation foundation only; full professional review and verification remain separate acceptance gates.


## Lease Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (merged PR #32).

### Public contracts

- `LeaseInitialMeasurementInput`, `LeaseInitialMeasurement`
- `LeaseDiscountRateEvidence`, `LeaseLiabilityPayment`, and `LeasePaymentCategory`
- `LeaseInitialMeasurementAdjustments`
- `LeaseAccountingRecordInput`, `LeaseAccountingRecord`, and `LeaseScheduleLine`
- `LeaseAccountConfiguration`, `LeaseScheduleRecognitionEvent`
- `LeaseAccountingValidationError`

### Public functions

- `validateLeaseInitialMeasurementInput(input)`
- `calculateLeaseInitialMeasurement(input)`
- `validateLeaseAccountingRecord(record)`
- `createLeaseAccountingRecord(input)`
- `recordLeaseScheduleRecognition(record, event)`

Commencement measurement requires explicit entity/book/basis/functional currency, commencement and termination dates, an approved `lease-accounting` measurement policy, source-backed selected future payment records strictly after commencement (payments due at commencement are captured as prepayments), and caller-selected discount-rate evidence (implicit rate or incremental borrowing rate), annual effective decimal rate, day-count convention, and effective date window.

The lease liability is calculated using QuantiFi's public `CashFlowSeries` and `TimeValueOfMoney.xnpv` APIs. Right-of-use asset cost adds prepaid lease payments, initial direct costs, and restoration-cost present value to the liability, then deducts lease incentives. Amounts remain MajikMoney values; QuantiFi supplies the date-based decimal calculation.

A subsequent schedule must allocate every selected payment exactly once to a matching accounting date. Cash must equal the selected payment sum and equal principal reduction plus signed interest. The full principal schedule must amortize the initial lease liability exactly, and total ROU depreciation may not exceed initial ROU cost. Recognition requires posted journal links matching the configured accounts, sides, exact amounts, event provenance, entity/book/basis, functional currency, and schedule date.

The bounded module does not decide whether a contract contains a lease, whether payments qualify for inclusion, which discount rate is suitable, or the amount of direct/restoration costs. It does not generate initial or subsequent journals or generate effective-interest/depreciation schedules. Modifications, reassessments, impairment, termination, sale-and-leaseback, disclosures, complete PFRS 16 / IFRS 16 treatment, and qualified professional review remain outside this slice. The lease subpath is merged through PR #32; software verification and professional review remain separate evidence gates.


## Intercompany Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root. The domain is merged in PR #33; a fresh final-head verification result was not reported, so merge status is not a substitute for software or professional review.

### Public contracts

- `IntercompanyBalanceInput` and `IntercompanyBalanceSnapshot`
- `IntercompanyLedgerSnapshot` and `IntercompanyBalanceIngestionResult` (`imported`, `updated`, or `replayed`)
- `IntercompanySettlementInput`, `IntercompanySettlementResult`
- `IntercompanyConfirmationInput`, `IntercompanyConfirmationResult`
- `IntercompanyBalanceMatch`, `IntercompanyReconciliationException`
- `IntercompanyAccountingValidationError` and `INTERCOMPANY_ACCOUNTING_LIMITS`

### Public functions

- `validateIntercompanyBalanceInput(input)`
- `createIntercompanyBalanceSnapshot(input)`
- `validateIntercompanyBalanceSnapshot(balance)`
- `recordIntercompanySettlement(balance, input)`
- `recordIntercompanyConfirmation(balance, input)`
- `createIntercompanyLedgerSnapshot(input)`
- `recordIntercompanyBalance(ledger, balance)`
- `validateIntercompanyLedgerSnapshot(ledger)`
- `matchIntercompanyBalances(left, right)`

Each source-side balance is bound to an exact entity, counterparty, ledger book, accounting basis, period snapshot, account, functional currency, original accounting date and as-of date. The selected period contains the as-of date; an original posting or historical settlement may predate that period, but cannot follow the as-of date. It requires an approved effective-dated `intercompany-accounting` policy and source provenance plus a posted journal link that matches the exact account, side, amount, entity/book/basis, accounting date and source event. A ledger ingestion snapshot binds one entity/book/basis/functional-currency/period/as-of date, verifies the exact period version, and rejects balances stated at a different date. `recordIntercompanyBalance` returns `imported` for a new balance, `updated` for an append-only successor containing new settlements/confirmations, and `replayed` for an identical full snapshot; changing the original posted balance or rewriting existing history is rejected.

Partial settlements are append-only source events. Each settlement must be on or after the original accounting date and on or before the balance as-of date, use the same currency, reduce the original control-account side, match a posted journal link, and not exceed the remaining amount. The outstanding balance is recomputed from the original amount and the full retained settlement history. Identical idempotency-key/source-event replays return the existing snapshot; conflicting reuse is rejected. Counterparty confirmations are also append-only, must come from the identified counterparty and refer to the same as-of date, and do not overwrite the entity's own balance.

Matching requires reciprocal entities, the same transaction reference, opposite receivable/payable perspectives, compatible accounting-period windows, the same as-of date, and the same currency. The result retains exact right-minus-left minor-unit variance plus pending, disputed or mismatched confirmation exceptions. No implicit FX conversion, netting, forced balancing or journal posting occurs.

The module returns immutable snapshots for caller-owned persistence. It does not authenticate source records or confirmation authority, resolve legal group/control relationships, determine consolidation method or ownership/NCI, generate eliminations, translate foreign operations, or prepare consolidated financial statements. Consolidation is implemented as a separate bounded domain merged in PR #34.


## Consolidation Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root. Consolidation Accounting merged in PR #34; final-head verification and qualified review are separate gates.

### Public contracts

- `ConsolidationScopeSnapshot`, `ConsolidationScopeInput`, and `ConsolidationEntityScope`
- `ConsolidationBalanceComponent` and `ConsolidationTranslationEvidence`
- `ConsolidationBalanceComponentSet` and `ConsolidationBalanceComponentSetInput`
- `ConsolidationEliminationEvidence`
- `ConsolidatedBalanceProjection`
- `ConsolidationAccountingValidationError` and `CONSOLIDATION_ACCOUNTING_LIMITS`

### Public functions

- `validateConsolidationScopeInput(input)`
- `validateConsolidationScopeSnapshot(scope)`
- `createConsolidationScopeSnapshot(input)`
- `validateConsolidationBalanceComponent(scope, component)`
- `createConsolidationBalanceComponent(scope, component)`
- `validateConsolidationBalanceComponentSet(scope, sourceSet)`
- `createConsolidationBalanceComponentSet(scope, sourceSet)`
- `validateConsolidationEliminationEvidence(scope, elimination)`
- `createConsolidationEliminationEvidence(scope, elimination)`
- `projectConsolidatedBalances(scope, completeEntitySnapshots, postedEliminations)`

A scope snapshot captures the parent consolidation book/basis, reporting currency, half-open reporting period, exact cut-off date, effective-dated entity/book/basis membership, an approved `consolidation-accounting` policy and source provenance. The parent appears exactly once and uses the group book/basis. Every source entity must supply exactly one caller-attested complete snapshot at that same cut-off; every component is bound to the exact member book and the group accounting basis. Basis conversion is not implemented, so all members must use that common basis. Completeness is a caller assertion, not an independently proven source extraction.

The caller supplies the resolved full, proportionate or equity method and attests that it has already been applied. This domain records the method and application evidence; it does not select or compute the treatment. Same-currency amounts must remain identical. Cross-currency amounts require a source-book-scoped `closing` FX quote dated at the group cut-off and a conversion date equal to that cut-off; the translated amount is recomputed through the existing Foreign Currency Accounting API using the explicit rounding mode. Negative balances retain their sign. Aggregation uses exact BigInt minor-unit arithmetic and returns MajikMoney totals with immutable component lineage.

Elimination evidence represents an already-posted account-side journal effect in the parent consolidation book. Its account, amount, currency, debit/credit side, date, journal identifiers and source event must match, and every source entity must be inside the effective group perimeter on the elimination date. Duplicate elimination IDs, reused journal lines, duplicate components, missing entity snapshots and out-of-scope evidence are rejected. Source entity books are never mutated.

This first slice is a point-in-time balance-sheet projection, not period activity or consolidated income/cash-flow statements. It does not resolve legal control/group membership, choose accounting methods, calculate ownership or NCI, retrieve/select FX rates, generate translation or CTA schedules, create/post/reverse eliminations, perform nested-group or acquisition accounting, produce consolidated statements/disclosures, implement complete IFRS 10 / IAS 28 / PFRS consolidation treatment, or provide professional assurance. PR #34 is merged; its final-head typecheck, full tests, build, packed-consumer verification and qualified review remain unconfirmed.


## Fund Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (merged PR #35).

### Public contracts

- FundDefinition — entity/book/basis/control-account-scoped fund definition with an opening-balance date, restriction classification, optional source/designation reference, approved policy and provenance.
- FundMovement — positive MajikMoney amount, explicit increase/decrease direction, accounting date, source provenance and exact posted journal link.
- FundBalanceProjection — immutable opening/increase/decrease/closing totals plus included movement lineage at an explicit cut-off.
- FundRestrictionKind, FundMovementKind (including `transfer` and `release`), and FundMovementDirection.
- FundTransferInput and FundTransferRecord.
- FundRestrictionTerms, FundRestrictionConditionEvidence, FundRestrictionReleaseApproval, FundRestrictionReleaseInput and FundRestrictionReleaseRecord.
- FundGeneralLedgerControlBalance and FundGeneralLedgerReconciliation.
- FundAccountingValidationError and FUND_ACCOUNTING_LIMITS.

### Public functions

- validateFundDefinition(input) and createFundDefinition(input)
- validateFundMovement(fund, movement) and createFundMovement(fund, input)
- projectFundBalance(fund, movements, asOfDate)
- recordFundTransfer(sourceFund, destinationFund, input)
- validateFundRestrictionTerms(fund, terms)
- recordFundRestrictionRelease(sourceFund, destinationFund, input)
- validateFundGeneralLedgerControlBalance(projection, input)
- reconcileFundBalanceToGeneralLedger(projection, input)

Each fund definition is bound to one entity, ledger book, accounting basis and control account. Non-unrestricted classifications require a source/designation reference. The fund-accounting policy must be approved and effective at the opening-balance date and at each movement date. Monetary values use MajikMoney, and the engine creates detached immutable snapshots.

Each movement has an explicit increase or decrease direction. The direction is supplied by the caller; it is not inferred from the linked journal debit/credit side. Its journal link must match the exact entity, book, basis, control account, currency, accounting date, source event, amount and posted journal identity. Movement IDs and journal-line reuse are rejected within a projection. The projection includes only movements dated on or before its cut-off and uses exact BigInt minor-unit arithmetic.

Transfer workflows require two source-linked, already-posted fund-control movements in the same entity/book/basis/currency/date scope. A restricted source cannot be transferred into an unrestricted destination through the generic transfer API; that path requires the explicit release workflow. Restriction releases bind caller-supplied effective-dated terms and required conditions to the exact fund-policy version, require evidence for each declared condition and distinct approval attestations, and transfer into an unrestricted fund. The SDK checks structural evidence and requester/approver separation but does not interpret donor/statutory terms, authenticate approvers, or determine legal satisfaction. Neither workflow generates journals.

Fund-to-General-Ledger reconciliation compares a fund projection with a caller-verified, revision-pinned ledger control balance. The caller must normalize the account's natural side into a positive fund-equivalent amount and provide matching fundId/entity/book/basis/account/currency/date and provenance. The result preserves an exact signed variance; no adjustment is generated or posted. The SDK does not query or authenticate the ledger snapshot.

This bounded module still does not allocate shared costs, prepare nonprofit statements, or implement jurisdiction-specific fund accounting standards. Source truth, restriction decisions and accounting judgments remain caller-owned and require appropriate professional review. PR #35 and PR #38 are merged; final-head software verification and qualified fund-accounting review remain separate acceptance gates.


## Government Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (merged PR #36).

### Public contracts

- GovernmentAccountingEffect and GovernmentAccountingEffectKind
- GovernmentBudgetControlSnapshot and GovernmentBudgetAvailability
- GovernmentAccountingValidationError and GOVERNMENT_ACCOUNTING_LIMITS

### Public functions

- validateGovernmentAccountingEffect(input)
- createGovernmentAccountingEffect(input)
- validateGovernmentBudgetControlSnapshot(input)
- createGovernmentBudgetControlSnapshot(input)
- calculateGovernmentBudgetAvailability(snapshot)

Government accounting effects record a caller-supplied event category, transaction reference, authority reference, exact entity/book/basis/account scope, positive MajikMoney amount, accounting date, approved government-accounting policy, source provenance and posted journal-line evidence. The posted line must match the exact context, currency, amount, date and source event; the factory returns detached immutable monetary and journal snapshots.

Budget-control snapshots record caller-supplied appropriation, allotment, obligation and disbursement balances at an explicit as-of date. The validator requires a common currency and the stated monotonic relationship appropriation >= allotment >= obligation >= disbursement, plus exact entity/book/basis scope, an approved effective-dated policy and source provenance. Availability calculations use BigInt minor-unit arithmetic and return MajikMoney values for unobligated appropriation, unobligated allotment, unpaid obligations and disbursement.

The source snapshot is not authenticated or independently reconciled by the SDK; callers remain responsible for source completeness and authority. The effect category and amount/direction are caller-supplied, and are not inferred from debit/credit side. The module does not generate or post journals.

This bounded module does not implement budget authority/planning/execution, authoritative government budget-source integrations, agency/account-code mappings, budget adjustments/reversions workflows, procurement, allotment control, obligation tracking, disbursement management, COA Chart of Accounts, IPSAS/PAG accounting treatments, government statements or regulator schedules/filing. PR #36 is merged; final-head software verification, authoritative source-owner review and qualified government-accounting review remain separate gates.

## Tax Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (PR #37).

### Public contracts

- `TaxAssessmentKind` and `TaxAssessmentResult`
- `TaxAssessmentEvent` and `RecordedTaxAssessmentResult`
- `TaxAccountingValidationError`

### Public functions

- `validateTaxAssessmentResult(assessment, event, recordedAt)`
- `recordTaxAssessmentResult(assessment, event, recordedAt)`

The result is supplied by an external Tax Engine, authorized provider or qualified adviser. The contract records jurisdiction and tax category, assessment period, accounting date, entity/book/basis, positive tax-expense MajikMoney amount, result fingerprint and source provenance. Recording requires between one and 50 posted journal links in the same tax-accounting scope, matching date and currency, source event provenance, unique journal-line identity, valid posting evidence, and debit/credit totals that balance exactly to the supplied assessed expense. The returned result is detached and immutable.

This module does not interpret tax law or entity eligibility; determine rates, classifications, elections, allowances or uncertain tax positions; calculate current/deferred tax, withholding, VAT or income tax; generate/post/reverse journals; prepare returns; or file with a tax authority. The Tax Engine remains the owner of assessment and tax rules. This module validates and records the accounting evidence only. Software verification does not certify the tax result or treatment.

## Specialized Industry Accounting

Import from `@thezelijah/accounting-engine/domains` or the curated package root (PR #37).

### Public contracts

- `SpecializedIndustrySector` and `SpecializedIndustryFactKind`
- `SpecializedIndustryMeasurement` and `SpecializedIndustryMeasurementSummary`
- `SpecializedIndustryAccountingValidationError`

### Public functions

- `validateSpecializedIndustryMeasurement(input)`
- `createSpecializedIndustryMeasurement(input)`
- `summarizeSpecializedIndustryMeasurements(items)`

The module accepts caller-valued source-linked measurements for broad caller-selected sector labels and fact categories. It validates the entity, category, date, MajikMoney amount and provenance, creates detached immutable snapshots, and groups at most 100,000 unique input records by entity, sector, fact category and currency with exact BigInt minor-unit arithmetic. Signed amounts are preserved; no valuation or sign semantics are inferred.

This is a measurement-evidence foundation only. It does not implement financial-instrument classification/measurement, fair value, ECL, derecognition or hedge accounting; nor does it implement insurance, banking, biological-asset, extractive, utilities or other sector recognition/measurement, regulatory-capital, actuarial or reporting rules. Those scopes require separately identified authoritative sources, representative fixtures and qualified review.

## Deferred scope — financial instruments

Financial-instrument accounting is explicitly deferred from the supported package scope. No module in this package claims to implement IFRS 9/PFRS financial-instrument classification/measurement, fair value, expected credit losses, derecognition, hedge accounting or related disclosures. Reconsider this scope only through a separately bounded proposal with authoritative standards/adoption sources, policy ownership, valuation/risk model boundaries, adversarial fixtures and qualified review.


## Utilities

`serializeMajikMoney()` and `deserializeMajikMoney()` are available from `@thezelijah/accounting-engine/utils`. The version-one representation preserves the currency code and exact integer minor units without converting through floating-point major units.

## AccountingEngineClient

`AccountingEngineClient.create()` is the preferred asynchronous factory; `AccountingEngineClient.init()` remains a compatibility alias. Both create the concrete client subclass and initialize an Accounting Store over an isolated in-memory adapter or a caller-supplied adapter with explicit lifecycle ownership. The client can compose exact-version overlays for an explicit reporting period, expose a caller-owned external tax-evidence source to typed extensions, publish immutable lifecycle snapshots and typed events, and dispose client-owned resources idempotently after in-flight operations drain. It does not calculate tax or interpret tax law.

See the [Wave I migration guide](docs/migrations/SDK_ARCHITECTURE_WAVE_I.md).

## AccountingEngineClient — first-party service namespaces

The client composition layer exposes these readonly facades from the root package and `@thezelijah/accounting-engine/client`:

- `client.journals`: versioned journal draft/lifecycle/reversal operations and atomic batch posting followed by projection.
- `client.ledger`: General Ledger reads, account balances, Trial Balance, projection rebuild and projection-only recovery after a successful journal commit.
- `client.periods`: period controls, hard/soft close, checklist tasks/approval, adjustment authorization and recurring schedule lifecycle/candidate date listing.
- `client.reporting`: statement mapping-set validation and comparative financial statement projection. Mapping sets are not persisted by the current reporting repositories.
- `client.actuals`: complete, revision-pinned actuals reads and JSON-safe consumer-envelope creation.
- `client.reconciliation`: source-versioned reconciliation run creation and exact/latest snapshot reads.
- `client.disclosures`: disclosure assembly, caller-supplied requirement-set coverage assessment and snapshot reads.
- `client.audit`: immutable audit evidence register creation and snapshot reads.
- `client.mis`: MIS composition from Accounting Actuals and caller-supplied external series.
- `client.artifacts`: report-artifact manifest creation and reads; the service does not render or store bytes.
- `client.packs`: exact-version jurisdiction, manifest, authority-source, applicability and conformance operations.

These facades call existing domain factories/transitions and persist only through the existing typed snapshot repositories. Missing exact versions are not silently substituted. Latest getters are explicit discovery operations and are not used to resolve an exact requested version.

## Wave K — advanced accounting lifecycle APIs

The APIs below are exported through `@thezelijah/accounting-engine/domains` and the root package facade. They are included in the Wave K implementation branch; final typecheck, tests, build and packed-consumer verification remain pending.

### Foreign Currency Accounting

- `createForeignCurrencyInitialRecognition(input)`
- `createForeignCurrencyOpenItemSnapshot(recognition)`
- `recordForeignCurrencyRemeasurement(snapshot, input)`
- `recordForeignCurrencySettlement(snapshot, input)`
- `calculateForeignCurrencyRemeasurementProposal(input)`
- `translateForeignOperation(input)`
- `recordForeignCurrencyJournalLineage(proposal, journalLinks)`

The lifecycle retains the caller-selected recognition/measurement policy, quote and quote source evidence, spot/closing/average/historical classification, currencies/direction, rounding modes, account mappings, realized-difference P&L/OCI destination, event IDs/idempotency keys and provenance. The open-item snapshot applies remeasurement to the remaining carrying amount before later settlement. Foreign-operation translation requires explicit source-book and presentation-book identities/policies and returns a presentation-book journal proposal. Its translation reserve is the residual of the supplied worksheet, not independent proof of a complete IAS 21/PAS 21 calculation.

### Lease Accounting

- `createLeaseInitialRecognitionProposal(input)`
- `generateLeaseEffectiveInterestSchedule(input)`
- `generateLeaseDepreciationSchedule(input)`
- `remeasureLeaseLiability(input)`
- `recordLeaseImpairment(input)`
- `terminateLease(input)`
- `createLeaseDisclosureSnapshot(input)`
- `recordLeaseJournalLineage(proposal, journalLinks)`

Lease schedules require caller-supplied current carrying value, per-period effective-rate evidence, source payment IDs/amounts, rounding, useful life/residual value/units, and provenance. Modification, reassessment and index/reset decisions remain caller-supplied. Recoverable amounts and termination carrying amounts/consideration are supplied by the caller. The separate-lease decision is retained; the caller owns creating the new lease record when required. Disclosure snapshots are data/coverage evidence, not statutory notes.

### Intercompany Accounting

- `reconcileIntercompanyBalances(input)`

The reconciliation run pins the input balances to one date, matches reciprocal counterparties only on explicit source identity/context, preserves duplicates and unresolved exceptions, and does not adjust or net the entity books.

### Consolidation Accounting

- `validateConsolidationHierarchy(input)`
- `createConsolidationHierarchySnapshot(input)`
- `resolveConsolidationOwnership(hierarchy)`
- `recordConsolidationOwnershipChange(snapshot, input)`
- `createConsolidationScopeFromHierarchy(input)`
- `calculateNonControllingInterest(input)`
- `createConsolidationEliminationProposal(input)`
- `createIntercompanyEliminationProposal(input)`
- `recordConsolidationEliminationLineage(scope, proposal, journalLinks)`
- `reverseConsolidationElimination(input)`
- `projectConsolidatedFinancialStatements(input)`

The hierarchy preserves caller-decided control/method conclusions, ownership fractions, effective dates, policy and source reasons. NCI uses a caller-supplied, classified attribution base. Elimination APIs generate proposals, validate exact posted-lineage and create separate reversal proposals. Statement projection consumes caller-complete translated/method-applied balances, approved mappings, period activity, cash-flow sources and NCI; it returns explicit position and cash-flow reconciliation outcomes.

### Journal and standards boundary

Generated journals are balanced, immutable proposals. The consuming application owns approval, posting, persistence, period controls, authorization and audit access. The modules do not fetch/select rates, determine functional currency, determine legal control, select lease assumptions or interpret accounting standards. The CTA residual, lease disclosures and consolidated statements must not be described as standards-compliant solely because the API returns a result. Qualified review of applicable PAS/PFRS/IAS/IFRS requirements and source completeness is required before making compliance claims or using outputs as statutory reporting.



## Wave L — Authority source review APIs

The source-governance contracts are exported through `@thezelijah/accounting-engine/domains` and the root package facade.

- `AuthoritySourceReviewId`
- `AuthoritySourceReviewDisposition`
- `AuthoritySourceReviewInput`
- `AuthoritySourceReview`
- `AuthoritySourceReviewResult`
- `AUTHORITY_SOURCE_REVIEW_LIMITS`
- `validateAuthoritySourceReviewInput(input, registry)`
- `createAuthoritySourceReview(input, registry)`

`createAuthoritySourceReview` accepts an exact source ID/version and returns an immutable review event, a new source record version, and a new registry snapshot. Earlier source versions are retained unchanged. `amended` and `superseded` dispositions require an exact successor source ID/version already present in the supplied registry. A `confirmed-current` disposition requires `reviewLevel: "professional-review-recorded"` and qualification evidence. The SDK validates caller-supplied review evidence; it does not authenticate the source owner, reviewer, professional qualification, signed instrument or legal conclusion.

The Wave L framework catalogue additionally identifies `GLOBAL-IFRS-AS-2027`, `PH-IPSAS-PAG` and `PH-CDA-COOP-FRF-2022`. These profiles remain metadata-only. No accounting treatment, legal applicability or regulatory schedule becomes executable by profile selection alone.


## Reporting delivery and provider integration (Wave M)

Import from the package root or `@thezelijah/accounting-engine/domains`.

- `ReportDocument`, `ReportRenderer`, `createReportDocument`, `financialStatementProjectionToReportDocument`, and `validateReportDocument`.
- `createCsvReportRenderer`, `createPdfReportRenderer`, `createXlsxReportRenderer`, and `renderReportDocument`.
- `ReportArtifactStorageProvider`, `renderAndStoreReportArtifact`, `sha256Bytes`, and `verifyReportArtifactBytes`.
- `ExternalAccountingSourceAdapter`, `captureExternalReconciliationSource`, and `validateExternalAccountingSourceCapture`.
- `runImmutableReportingSnapshotConformance`, `runReportingSnapshotProviderConformance`, and `runReportArtifactStorageConformance`.

Report delivery hashes actual renderer bytes and verifies actual storage readback bytes before returning an immutable artifact manifest. Storage providers own physical bytes, authorization evaluation, durability, immutability, retention enforcement and recovery. Capability declarations and conformance helpers do not certify production readiness. The baseline PDF and XLSX renderers intentionally support basic single-document outputs, not advanced styles, accessibility tagging, regulator templates or complex layout. See [Reporting Adapters](src/core/domains/reporting-adapters/README.md) and [Reporting, Audit Support and Reconciliation](docs/architecture/REPORTING_AND_ASSURANCE.md).

## Accounting Actuals consumer envelope (Wave M)

- `AccountingActualsConsumerEnvelope`
- `createAccountingActualsConsumerEnvelope(snapshot)`

The version-1 JSON-safe envelope preserves explicit entity/book/basis/period/as-of/stage/chart/currency scope, exact minor-unit strings, Trial Balance rows, posting and reversal lineage, dimensions and source/projection revisions. It contains no Budget Engine types or budget calculations. Budget Engine imports Accounting Engine to consume the data; a separate downstream bridge is responsible for mapping/import and idempotency.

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

This phase does not implement General Ledger balance storage or queries, Trial Balance, accounting-period open/close and cutoff controls, foreign-currency posting, exchange-rate selection, financial statements, tax calculation, accounting framework interpretation, database adapters, authentication, authorization, or approval UI.

## Adapter contracts

`AccountingFoundationsReader` and `ChartOfAccountsReader` are read-only ports. They do not prescribe storage technology. Implementations remain responsible for persistence, authorization, transactionality, concurrent uniqueness, idempotent writes, overlapping effective-version selection, and access control.

## Failure handling

Validation issues expose a stable code, property path, and safe message. Common error codes include `INVALID_ARGUMENT`, `INVALID_IDENTIFIER`, `VALIDATION_FAILED`, `FOUNDATIONS_VALIDATION_FAILED`, `CHART_OF_ACCOUNTS_VALIDATION_FAILED`, `JOURNAL_VALIDATION_FAILED`, `INVALID_JOURNAL_TRANSITION`, `POSTING_IDEMPOTENCY_CONFLICT`, `POSTING_PORT_CONTRACT_VIOLATION`, `INVARIANT_VIOLATION`, `CONFLICT`, `NOT_FOUND`, and `RESOURCE_LIMIT_EXCEEDED`.

## Scope exclusions

Phase 1 supplies accounting context and account definitions. Phase 2 adds functional-currency journal amounts, exact double-entry validation, lifecycle and reversal snapshots, and posting-batch contracts. General Ledger balances, Trial Balance, period lifecycle, reporting statements, accounting-standard rules, foreign-currency accounting, tax calculations, and regulatory filing remain future milestones.

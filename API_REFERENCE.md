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

Dimension definitions can declare controlled values and an `isRequired` flag. When definitions are supplied to `validateAccountingContext` or `createAccountingContext`, unknown dimension IDs, disallowed values, duplicate assignments, and missing required assignments are rejected.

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

## Adapter contracts

`AccountingFoundationsReader` and `ChartOfAccountsReader` are read-only ports. They do not prescribe storage technology. Implementations remain responsible for persistence, authorization, transactionality, concurrent uniqueness, idempotent writes, overlapping effective-version selection, and access control.

## Failure handling

Validation issues expose a stable code, property path, and safe message. Common error codes include `INVALID_ARGUMENT`, `INVALID_IDENTIFIER`, `VALIDATION_FAILED`, `FOUNDATIONS_VALIDATION_FAILED`, `CHART_OF_ACCOUNTS_VALIDATION_FAILED`, `INVARIANT_VIOLATION`, `CONFLICT`, `NOT_FOUND`, and `RESOURCE_LIMIT_EXCEEDED`.

## Scope exclusions

This milestone does not implement journals, monetary postings, balances, trial balances, period lifecycle, reporting statements, accounting-standard rules, tax calculations, or regulatory filing. Currency amounts and cross-currency arithmetic will be introduced with the monetary posting milestone, using MajikMoney values and explicit book policy.

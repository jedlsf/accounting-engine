# Accounting Foundations

> **Status:** Implemented as the first Accounting Engine milestone, subject to the verification status recorded in the pull request.

## Purpose and ownership

Accounting Foundations owns the explicit context required by accounting workflows: legal-entity references, accounting-basis definitions, fiscal calendars, accounting periods, dimensions, ledger books, and resolved context snapshots.

The consuming application or its authoritative registry remains the source of truth for legal identity, framework eligibility, regulatory registration, and identity authentication. This domain stores typed references and validates consistency; it does not establish legal facts.

## Public consumer workflow

1. Create stable, branded identifiers for entity, book, basis, calendar, period, dimension, and context records.
2. Supply versioned definitions with explicit effective dates and audit provenance.
3. Validate the legal entity, accounting basis, fiscal calendar, ledger book, accounting period, accounting date, and dimension assignments together.
4. Create an immutable context snapshot for a downstream accounting workflow.
5. Resolve references through the read-only `AccountingFoundationsReader` port.

Period boundaries are half-open: `startDateInclusive` is included and `endDateExclusive` is excluded. Date-only values are timezone-independent and use QuantiFi's public date parser and comparator.

## Policy inputs

The caller must supply the accounting basis, jurisdiction, functional currency, fiscal calendar, period boundaries, and dimensions. No default framework, currency, fiscal year, or date is inferred from locale.

## Failure behavior and limits

Validation is deterministic and returns path-addressable findings. Factories reject invalid definitions with `AccountingFoundationsValidationError`. Identifiers are trimmed, case-preserving strings between 1 and 128 characters. Dates must be valid ISO calendar dates. Effective ranges must be non-empty.

Audit metadata requires an actor, source reference, and RFC 3339 timestamp with an explicit timezone. Read ports are asynchronous and leave persistence, access control, transactionality, and idempotent writes to the adapter.

## Non-goals

- Journal creation, approvals, posting, or idempotency of journal commands.
- Period open/close state transitions, late-entry rules, or carry-forward.
- Selection or interpretation of IFRS, PFRS, US GAAP, IPSAS, or other standards.
- Entity eligibility determinations or statutory compliance decisions.
- Database models, migrations, authentication, authorization, APIs, or UI.
- Currency conversion, balances, or monetary arithmetic.

## Related domains

- [Chart of Accounts](../chart-of-accounts/README.md) consumes ledger-book references.
- Journal Accounting, General Ledger, Trial Balance, and Period Close are later milestones.
- Framework packs supply versioned accounting-basis requirements; they are not implemented here.

## Agent routing guidance

Start here when configuring an entity, ledger book, accounting basis, fiscal calendar, accounting period, dimension, or workflow context. Do not use this domain to calculate financial amounts or record posted transactions.

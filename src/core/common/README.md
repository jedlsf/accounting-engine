# Shared Accounting Kernel

## Purpose and ownership

The common kernel provides primitive contracts reused by implemented Accounting Engine domains: branded identifiers, date-only handling, timestamps, audit provenance, typed errors, validation findings, and immutable snapshots.

It does not own domain entities, account hierarchies, journals, postings, storage, authentication, or external system integration.

## Public API

- `AccountingIdentifier`, `createAccountingIdentifier`, and `isAccountingIdentifier`
- `AccountingDate`, `parseAccountingDate`, `compareAccountingDates`, and half-open date-range helpers
- `AccountingInstant` and `parseAccountingInstant`
- `AccountingActorReference`, `AccountingSourceReference`, and `AccountingAuditMetadata`
- `AccountingValidationIssue`, `AccountingValidationIssueCode`, and `AccountingValidationResult`
- `AccountingError`, `AccountingValidationError`, `AccountingInvariantError`, `AccountingConflictError`, and `AccountingNotFoundError`
- `cloneAndFreeze` for detached immutable plain-data definitions

## Dependencies and conventions

Date parsing and comparison delegate to QuantiFi's public `DateOnly` API. Currency definitions and monetary objects come from MajikMoney; the common kernel does not create a money type. All relative imports use ESM `.js` specifiers.

Date-only values use `YYYY-MM-DD` without timezone interpretation. Timestamp values must use RFC 3339 with seconds and an explicit `Z` or numeric UTC offset. Date ranges are inclusive-start/exclusive-end.

## Immutability and bounds

Identifiers are trimmed, case-preserving strings between 1 and 128 characters. The clone/freeze helper is deliberately for plain JSON-like data and does not preserve class instances, Maps, Sets, Dates, or functions. Error details and validation findings are shallow- or deep-frozen as documented by their respective types.

## Non-goals

This module does not implement persistence, database transactions, globally unique ID generation, actor authentication, authorization, event publishing, monetary arithmetic, framework selection, or regulatory compliance.

# Phase 1 — Accounting Foundations and Chart of Accounts

> Status: Implementation design for the first runtime milestone.
> Package: `@thezelijah/accounting-engine`
> Related roadmap: `docs/architecture/IMPLEMENTATION_ROADMAP.md`

## Problem and user workflow

Accounting workflows need an explicit and internally consistent context before they can record activity: legal entity, ledger book, accounting basis, functional currency, fiscal calendar, period, accounting date, dimensions, and provenance. Account structure also needs a versioned chart with explicit classification, normal balance, hierarchy, posting behavior, and mapping references.

The Phase 1 consumer workflow is:

1. Define and validate the entity, basis, calendar, period, dimensions, and ledger book.
2. Resolve the selected context and accounting date.
3. Define a chart version for that ledger book.
4. Validate account identities, codes, hierarchy, normal balances, posting controls, and mapping targets.
5. Retain the returned immutable definitions or resolve them through read-only application ports.

## Source-of-truth ownership

- Accounting Engine owns its typed accounting references, versioned book/chart definitions, and cross-reference invariants.
- The consuming application or authoritative registry owns actual legal-entity facts, registration, identity authentication, and framework eligibility.
- MajikMoney owns money representation and currency registry data.
- QuantiFi owns date-only parsing/comparison and matching mathematical calculations.
- Framework packs and regulators own the meaning of their standards and external account codes.
- Persistence, authorization, uniqueness under concurrent writes, and idempotent writes belong to adapters.

## Included public contracts

### Shared kernel

- Branded identifiers by semantic kind, date-only and instant parsers.
- Audit actor/source metadata.
- Stable typed errors and path-addressable validation issues.
- Detached, recursively frozen plain-data factory helper.

### Accounting Foundations

- Legal entity references.
- Versioned accounting basis, fiscal calendar, accounting periods, dimensions, and ledger books.
- A fully resolved AccountingContext.
- Validation of nested references, supported functional currency, effective ranges, half-open periods, dimension uniqueness and optionally controlled values.
- Immutable factories and the AccountingFoundationsReader port.

### Chart of Accounts

- Account types: asset, liability, equity, revenue, expense.
- Explicit normal balance and header/postable behavior.
- Parent hierarchy and explicit external/framework/regulatory/legacy mapping references.
- Account and mapping validation, chart/book consistency, hierarchy cycle/depth checks, resource limits, and immutable factories.
- Read-only ChartOfAccountsReader port.

## Policy and convention decisions

- No accounting framework, jurisdiction, currency, fiscal year, or account treatment is inferred from locale.
- A book's functional currency is a MajikMoney currency code and must be present in MajikMoney's public `CURRENCIES` registry.
- Currency-bearing amounts, conversion, and monetary arithmetic are not part of Phase 1. Later money values must be MajikMoney.
- Dates use QuantiFi's public `DateOnly`, `parseDateOnly`, and `compareDateOnly` API.
- Date ranges are inclusive-start/exclusive-end, including accounting periods and effective dates.
- Periodization describes a fiscal-calendar rule; actual period boundaries remain explicit records.
- Normal balance is caller-supplied. Contra account treatment is not inferred from account type.
- A header account may organize children but is not a posting target. A posting mapping must target a postable account.
- Mapping references identify source namespaces; they do not implement the referenced framework or regulator rules.
- Definition factories are pure and return detached immutable snapshots.
- There are no write commands in this phase. Adapters own storage idempotency and concurrent uniqueness; IDs and version numbers provide caller-visible identity.

## Bounds

- Identifiers: 1–128 characters.
- Code and name lengths are bounded by the domain validators.
- A chart contains at least one and no more than 5,000 accounts.
- A chart has no more than 10,000 mappings.
- Account hierarchy depth is at most 32.
- A context has at most 100 dimension assignments.
- A dimension definition has at most 1,000 controlled values and a basis at most 100 source references.

## Failure model

Validation functions return a deterministic readonly array of issues with a stable issue code, input path, and safe human-readable message. Factory functions throw domain-specific validation errors containing those issues. Invalid IDs, dates, currencies, ranges, references, hierarchy, mappings, and collection bounds are rejected. No automatic correction or coercion is attempted.

## Explicit non-goals

- Journal entries, monetary posting, balancing, idempotent posting commands, general-ledger balances, trial balance, and period close.
- Accounting framework interpretation, tax rules, regulator eligibility, statutory compliance, and report generation.
- Database schemas, transactions, network, user interface, authentication, authorization, or event delivery.
- Generation of statutory or national charts of accounts.
- Implicit currency conversion or selection of exchange rates.

## Alternatives considered

1. **Phase-bounded typed foundations and chart contracts (selected).** Delivers useful, testable definitions and validation without taking on posting or framework semantics.
2. **Type-only scaffold.** Rejected because it would let inconsistent references and account hierarchies pass unchecked.
3. **Implement every accounting domain now.** Rejected because later domains have separate invariants and source-of-truth dependencies; speculative APIs would misrepresent support.
4. **README-only scaffold for all future domains.** Selected for future folders: it documents ownership and routing while leaving runtime APIs for their roadmap phases.

## Review and acceptance focus

- Mismatched entity/book/basis/calendar/period references are rejected.
- Accounting date exactly equal to a period's exclusive end is rejected.
- Unsupported currency codes are rejected using MajikMoney's registry.
- Versioned records and context snapshots are detached and recursively frozen.
- Duplicate codes/IDs, missing parent references, cycles, excessive depth, invalid header/postable behavior, and invalid mapping targets are rejected.
- Public exports are exposed only through curated barrels and package subpaths.
- Unit tests cover valid, invalid, boundary, and immutability cases.

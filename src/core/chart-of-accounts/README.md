# Chart of Accounts

> **Status:** Implemented as the first Accounting Engine milestone, subject to the verification status recorded in the pull request.

## Purpose and ownership

Chart of Accounts owns versioned account classifications and hierarchy for one ledger book: account codes, names, account types, explicit normal balances, header/postable behavior, parent-child structure, and mapping references.

The ledger book owns the chart relationship. Source applications, accounting-framework packs, regulators, and migration tools remain authoritative for their external account namespaces. This domain only records explicit mapping references to internal accounts.

## Public consumer workflow

1. Resolve a `LedgerBookDefinition` from [Accounting Foundations](../accounting-foundations/README.md).
2. Define a versioned `ChartOfAccountsDefinition` with accounts, parent references, normal balances, posting behavior, and mapping references.
3. Run `validateChartOfAccountsDefinition` or call `createChartOfAccountsDefinition` to reject invalid data and return a detached immutable snapshot.
4. Resolve charts and accounts through the read-only `ChartOfAccountsReader` port.

Account types are asset, liability, equity, revenue, and expense. Normal balance is always explicit; contra-account behavior is not inferred. Header accounts cannot be posting-mapping targets. Account codes are unique case-insensitively within one chart version.

## Policy inputs and date behavior

The chart version, effective-from date, exclusive effective-to date, code namespace, normal balance, and posting behavior are caller-supplied. The engine does not ship a default national chart of accounts or infer account treatment from an account code.

## Validation limits

- At least one and at most 5,000 account definitions per chart version.
- At most 10,000 mapping references.
- Maximum hierarchy depth of 32 levels.
- Account code length is limited to 64 characters; account names to 256; descriptions to 2,000.
- IDs and codes are unique within their respective collections.
- Parent references must exist, be acyclic, and point to a header account.
- A posting mapping must target a postable account; a reporting mapping may target either behavior.

Validation returns deterministic, path-addressable issues. Factories reject invalid charts and recursively freeze a detached copy. Read adapters own concurrent uniqueness, persistence, authorization, and selection when effective versions overlap.

## Non-goals

- Journal creation, journal-line validation, posting, and ledger balances.
- Automatic generation of a statutory or industry chart.
- Framework requirements, regulatory compliance, or regulator filings.
- Tax classification or tax calculation.
- Cost centers, cost pools, and enterprise costing models.
- Automatic mapping based on account-code patterns.
- Persisting or mutating chart versions.

## Related domains

Accounting Foundations provides the ledger-book context. Journal Accounting and General Ledger consume chart accounts in later milestones. Framework packs and regulatory overlays may supply mapping references but remain independent modules.

## Agent routing guidance

Start here when a workflow needs to define, validate, version, or resolve account structure. Do not implement journal or ledger behavior inside this domain; route those workflows to their owning modules.

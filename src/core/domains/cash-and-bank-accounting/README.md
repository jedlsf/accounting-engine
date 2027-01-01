# Cash and Bank Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Provider-neutral statement import snapshots, bank-line validation, and explicit candidate matching against posted General Ledger cash/bank control postings.

## Public API

- `prepareBankStatementImport` validates a bounded statement envelope and immutable source lines, preserving transaction date, value date, bank reference, and provenance.
- `matchBankStatementLine` evaluates a caller-selected candidate General Ledger posting against book/entity/basis, control account, currency, exact amount, and expected debit/credit direction.

## Boundaries

Bank account credentials, statement retrieval, payment initiation, transfers, settlement execution, and source transaction ownership remain with banks/payment providers and consuming applications. The engine does not infer matches or modify unmatched lines.

## Integrity and non-goals

Statement lines are immutable and source-referenced. Matching never uses fuzzy amount/date heuristics. Exceptions remain explicit with a machine-readable reason. Currency conversion, bank connectivity, payment rails, and custody of funds are not implemented.

## Related domains

General Ledger, Journal Accounting, Accounts Receivable, Accounts Payable, Shared Subledger Accounting, and optional bank statement adapters.

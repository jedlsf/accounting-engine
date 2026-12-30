# Phase 2 — Journal Accounting and Double-Entry Posting Implementation Plan

> **Execution discipline:** Use test-first development. Keep the PR phase-bounded and do not mark verification complete without actual typecheck, Vitest, build, and consumer evidence.

**Goal:** Implement the second Accounting Engine milestone: immutable journal aggregates, exact double-entry validation, lifecycle transitions, reversals, and atomic idempotent posting-batch contracts.

**Architecture:** Journal Accounting uses Accounting Foundations and Chart of Accounts contracts, MajikMoney for every amount, and an adapter-owned atomic JournalPostingPort. It does not write General Ledger projections.

**Design:** `docs/superpowers/specs/2026-12-30-journal-accounting-double-entry-posting-design.md`

## Task 1 — Public types and typed errors

- [x] Add branded journal, journal-line, and posting-batch identifier kinds.
- [x] Define journal types, line sides, lifecycle statuses, lifecycle events, posting metadata, validation context, batch inputs/results, and adapter port.
- [x] Add JournalValidationError, JournalTransitionError, JournalIdempotencyConflictError, and JournalPostingPortContractError.
- [x] Write the Journal Accounting README before exposing runtime APIs.

## Task 2 — Journal factory and boundary validation

- [x] Validate entity/book/basis/period/chart references against Phase 1 definitions.
- [x] Validate accounting, document, transaction, and effective dates.
- [x] Validate journal IDs, line IDs, line numbers, side values, account references, postable behavior, dimension assignments, and resource limits.
- [x] Require positive MajikMoney line amounts in the ledger book functional currency.
- [x] Validate the registered minor-unit definition so a caller cannot forge a same-code currency with a different scale.
- [x] Allow incomplete/unbalanced drafts; require at least two valid lines and exact balance at workflow boundaries.
- [x] Create detached immutable snapshots while preserving MajikMoney class instances.

## Task 3 — Exact debit/credit balance and lifecycle

- [x] Accumulate with MajikMoney.add and compare exact minor-unit BigInt values.
- [x] Implement draft → submitted → approved → posted state flow.
- [x] Implement submitted → rejected and rejected → draft with reasons.
- [x] Preserve versions and append-only lifecycle event history.
- [x] Implement separate reversal journals with opposite sides and original-line references.
- [x] Mark the original reversed only after verifying a posted exact reversal.

## Task 4 — Posting batches and idempotency

- [x] Define batches constrained to one book and one accounting period.
- [x] Add batch/journal/line resource limits and idempotency-key validation.
- [x] Generate canonical request fingerprints from journal contents and policy/context versions.
- [x] Prepare immutable posted journal snapshots for the persistence boundary.
- [x] Include original-journal reversed snapshots in the same prepared batch as their posted reversals.
- [x] Define an atomic adapter contract for unique book-scoped keys, identical replay, conflict detection, and all-or-nothing commit.
- [x] Validate adapter result shape and ensure returned posted/reversed snapshots match the prepared batch.
- [ ] Implement a production persistence adapter; deliberately outside this database-independent core PR.

## Task 5 — Public API, tests, and docs

- [x] Add the journal-accounting module barrel and root public export.
- [x] Add the `./journal-accounting` package subpath.
- [x] Add Vitest cases for balance, currency, account target, lifecycle, immutability, reversals, batch scope, and idempotency-port behavior.
- [x] Update API_REFERENCE.md, README.md, core module map, AGENTS.md, checklist, technical roadmap, and ADRs.
- [ ] Run `npm install`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check`.
- [ ] Verify root and all three domain subpath imports from a packed consumer installation.
- [ ] Verify a production adapter's concurrent idempotency and atomic reversal behavior before marking Phase 2 complete.

## Deferred to Phase 3+

General Ledger persistence and account balance queries, Trial Balance, opening balances, carry-forward, and projection rebuilds are not part of this milestone.

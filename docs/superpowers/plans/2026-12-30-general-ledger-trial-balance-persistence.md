# Phase 3 — General Ledger, Trial Balance, and Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Implement journal-derived General Ledger postings, account activity/balance queries, unadjusted/adjusted/post-closing Trial Balances, and a provider-neutral persistence adapter with an instance-scoped in-memory default.

**Architecture:** Committed journal batches remain authoritative. A separate idempotent projection creates immutable General Ledger postings and can be rebuilt atomically by book. A composite persistence adapter provides journal and General Ledger repositories; a store factory supplies fresh in-memory storage when no adapter is passed. Trial Balance is calculated from the ledger read model.

**Tech Stack:** TypeScript ESM, MajikMoney, QuantiFi, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-general-ledger-trial-balance-persistence-design.md

## Global Constraints

- All runtime accounting implementation stays under src/core.
- Keep direct runtime dependencies limited to @thezelijah/majik-money and @thezelijah/quanti-fi.
- Preserve strict TypeScript and exactOptionalPropertyTypes; do not use inferred any.
- Use ESM relative import specifiers with .js extensions.
- MajikMoney owns all currency-bearing inputs/outputs; no native-number monetary arithmetic.
- Posted journal and General Ledger history is immutable; no generic update/delete API.
- Every query is bounded, cursor-based, and deterministic.
- No provider-specific storage dependency enters the core package.
- Keep journal history authoritative; Trial Balance is derived from General Ledger postings.

## Review Focus

- Projection replay with identical batch identity but changed payload must conflict without changing any stored postings.
- A reversal chain with a missing or cyclic original must fail rather than be misclassified in Trial Balance.
- A page cursor reused after a collection mutation must be rejected to prevent skipped/duplicated results.
- A failed reversal commit or rebuild must leave all pre-existing journal/ledger state unchanged.
- Large signed debit-credit differences must remain exact beyond Number.MAX_SAFE_INTEGER.

---

### Task 1: General Ledger posting model and projection

**Files:**
- Create: src/core/general-ledger/types.ts
- Create: src/core/general-ledger/errors.ts
- Create: src/core/general-ledger/projection.ts
- Create: src/core/general-ledger/index.ts
- Modify: src/core/common/types.ts
- Modify: src/core/common/errors.ts
- Test: tests/unit/general-ledger.test.ts

**Interfaces:**
- Consumes: JournalPostingCommitResult, JournalEntry, JournalLine, MajikMoney.
- Produces: GeneralLedgerPosting, PreparedGeneralLedgerProjectionBatch, GeneralLedgerProjectionCommitResult, prepareGeneralLedgerProjectionBatch, prepareGeneralLedgerRebuild, calculateAccountBalance.

- [ ] Write tests for one-to-one journal-line projection, exact amount/source preservation, immutability, replay conflict fingerprint generation, and reversal lineage.
- [ ] Run the General Ledger test file and verify expected missing-export/type failures.
- [ ] Implement branded composite posting identity, immutable posting records, bounded projection limits, stable fingerprints, incremental projection, and complete-history rebuild.
- [ ] Add calculateAccountBalance using BigInt minor-unit totals and MajikMoney values.
- [ ] Run General Ledger tests and then the full Vitest suite.
- [ ] Commit the General Ledger projection slice.

### Task 2: Provider-neutral persistence contracts

**Files:**
- Create: src/core/persistence/types.ts
- Create: src/core/persistence/errors.ts
- Create: src/core/persistence/index.ts
- Modify: src/core/journal-accounting/interfaces.ts
- Test: tests/unit/persistence.test.ts

**Interfaces:**
- Consumes: existing JournalPostingPort and Task 1 ledger projection contracts.
- Produces: JournalRepository, GeneralLedgerRepository, AccountingPersistenceAdapter, AccountingStore, query filters/pages, and cursor conflict errors.

- [ ] Write tests for create/read/query, expected-version append, no delete/update surface, bounded pagination, and stale cursor rejection.
- [ ] Run tests and verify expected missing contract/type failures.
- [ ] Define async provider-neutral repositories with explicit journal snapshot and ledger projection methods; no generic CRUD escape hatch.
- [ ] Run persistence contract tests and full Vitest suite.
- [ ] Commit persistence contracts.

### Task 3: Instance-scoped in-memory adapter and store factory

**Files:**
- Create: src/core/persistence/in-memory.ts
- Create: src/core/persistence/factory.ts
- Modify: src/core/persistence/index.ts
- Test: tests/unit/persistence.test.ts

**Interfaces:**
- Consumes: Task 1 ledger types and Task 2 persistence contracts.
- Produces: createInMemoryAccountingPersistenceAdapter, createAccountingStore.

- [ ] Write tests for fresh-store isolation, immutable return snapshots, atomic journal posting/reversal updates, idempotent journal commits, idempotent ledger append, atomic rebuild, and failed-operation no-partial-write guarantees.
- [ ] Run tests and confirm expected failures before implementation.
- [ ] Implement per-instance maps and per-collection generations; validate entire operations before mutating maps.
- [ ] Run persistence and full unit tests.
- [ ] Commit the in-memory adapter and store factory.

### Task 4: Trial Balance calculations and store orchestration

**Files:**
- Create: src/core/trial-balance/types.ts
- Create: src/core/trial-balance/errors.ts
- Create: src/core/trial-balance/calculation.ts
- Create: src/core/trial-balance/index.ts
- Modify: src/core/persistence/factory.ts
- Modify: src/core/persistence/types.ts
- Test: tests/unit/trial-balance.test.ts

**Interfaces:**
- Consumes: Task 1 GeneralLedgerPosting; Task 2 repositories; Task 3 store.
- Produces: TrialBalanceStage, TrialBalanceQuery, TrialBalanceRow, TrialBalance, calculateTrialBalance, AccountingStore.getAccountBalance and AccountingStore.queryTrialBalance.

- [ ] Write tests for opening balance carry-forward, period boundaries, stage inclusion, closing entries, reversal classification, dimension filters/grouping, zero balances, and exact balancing beyond JS safe integer limits.
- [ ] Run Trial Balance tests and confirm expected missing APIs.
- [ ] Implement pure Trial Balance aggregation; derive prior-period opening values from all posted history before the selected period start and current-period movements from the selected stage through asOfDate.
- [ ] Implement store orchestration that pages through authoritative journal history for projection/rebuild and through ledger postings for Trial Balance.
- [ ] Run Trial Balance tests and full Vitest suite.
- [ ] Commit Trial Balance and store orchestration.

### Task 5: Public exports, package entrypoints, docs, and architecture update

**Files:**
- Modify: src/core/index.ts
- Modify: package.json
- Modify: README.md
- Modify: API_REFERENCE.md
- Modify: AGENTS.md
- Modify: CHECKLIST.md
- Modify: docs/README.md
- Modify: docs/architecture/DECISIONS.md
- Modify: docs/architecture/IMPLEMENTATION_ROADMAP.md
- Modify: src/core/README.md
- Modify: src/core/general-ledger/README.md
- Modify: src/core/trial-balance/README.md
- Modify: src/core/persistence/README.md
- Create: docs/superpowers/specs/2026-12-30-general-ledger-trial-balance-persistence-design.md
- Create: docs/superpowers/plans/2026-12-30-general-ledger-trial-balance-persistence.md
- Test: package export / consumer tests where supported.

- [ ] Add curated root and subpath exports for general-ledger, trial-balance, and persistence.
- [ ] Update all status language to reflect merged Phase 1 and Phase 2.
- [ ] Document custom IndexedDB/SQLite/Supabase adapter shape, default in-memory isolation/lifetime, immutability, cursor contract, projection recovery, and non-goals.
- [ ] Run npm run check, packed-tarball consumer tests, and verify every documented export.
- [ ] Commit docs and public exports.

## Final Review

Review all implementation and persistence failure paths, especially adapter atomicity, source journal immutability, projection rebuild concurrency, cursor invalidation, trial-balance stage classification, and exact amount arithmetic. Fix critical/important findings test-first. Keep the PR a draft until npm run check and consumer verification are executed in a network-enabled environment.

# Phase 1 — Accounting Foundations and Chart of Accounts Implementation Plan

> **Execution discipline:** Follow the repository Superpowers guidance. Prefer test-first changes, focused tasks, and evidence-backed completion. Do not mark runtime verification complete without actual command output.

**Goal:** Implement the first Accounting Engine milestone and establish a complete, documented module folder map for later milestones without exposing speculative APIs.

**Architecture:** Shared accounting kernel plus two implemented domains—Accounting Foundations and Chart of Accounts. Future domain folders contain README-only scaffolds. QuantiFi owns date calculations; MajikMoney owns currency representation. Adapters own persistence and idempotent writes.

**Design:** `docs/superpowers/specs/2026-12-30-accounting-foundations-chart-of-accounts-design.md`

## Task 1 — Shared accounting kernel

**Files:** `src/core/common/**`

- [x] Define branded accounting identifiers and common validation issue/result contracts.
- [x] Define base accounting errors, validation errors, invariant/conflict/not-found errors.
- [x] Reuse QuantiFi date-only parser and comparator.
- [x] Define RFC 3339 accounting instant and audit actor/source metadata.
- [x] Implement a detached recursive clone-and-freeze helper.
- [ ] Run common-kernel tests and confirm TypeScript strictness in the package environment.

## Task 2 — Accounting Foundations

**Files:** `src/core/accounting-foundations/**`

- [x] Define entity, basis, fiscal-calendar, period, dimension, ledger-book, and context contracts.
- [x] Define the read-only foundations port.
- [x] Validate supported functional currency using MajikMoney's public registry.
- [x] Validate dates, effective ranges, audit metadata, cross-references, dimension uniqueness, and controlled values.
- [x] Add immutable factories and domain-specific validation errors.
- [x] Write the domain README before adding public exports.
- [ ] Run foundation tests and verify all Phase 1 context edge cases.

## Task 3 — Chart of Accounts

**Files:** `src/core/chart-of-accounts/**`

- [x] Define account classifications, normal balance, header/postable behavior, mappings, limits, and chart version.
- [x] Define the read-only chart-resolution port.
- [x] Validate unique identifiers/codes, parent existence, cycles, hierarchy depth, posting behavior, mapping targets, and effective dates.
- [x] Add immutable chart factory and domain-specific validation errors.
- [x] Write the domain README before adding public exports.
- [ ] Run chart tests, including adversarial hierarchy and resource-bound cases.

## Task 4 — Full module directory scaffold

**Files:** `src/core/README.md` and planned domain `README.md` files.

- [x] Create documented ownership scaffolds for journals, ledger, trial balance, close, financial/management/cost accounting, subledgers, foreign currency, leases, tax accounting, intercompany, consolidation, project/fund/nonprofit/cooperative/government, specialized industry, frameworks, overlays, and reporting adapters.
- [x] Keep planned modules free of placeholder runtime APIs and public exports.
- [x] Add a full module-routing index.

## Task 5 — Public API, package metadata, and documentation

- [x] Export shared kernel, foundations, and chart contracts through curated barrels.
- [x] Add explicit package subpaths for implemented domains only.
- [x] Update README and API_REFERENCE.md.
- [x] Record date, currency, immutability, and module-scope decisions in ADRs.
- [x] Update checklist and technical roadmap status without overstating verification.
- [ ] Verify built ESM and declarations for root and both subpath imports.

## Task 6 — Tests and final verification

- [x] Add unit tests for shared identifiers, dates, and timestamps.
- [x] Add unit tests for foundations, context consistency, effective boundaries, currency validation, and dimensions.
- [x] Add unit tests for chart hierarchy, mappings, duplicates, book consistency, and immutability.
- [ ] Run `npm install`.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Run `npm run check`.
- [ ] Inspect packed tarball and consumer imports.
- [ ] Mark the PR ready only after verification succeeds.

## Deferred to Phase 2+

No journal lines, MajikMoney amount posting, debit/credit balancing, posting idempotency, reversal, GL balances, trial balance, period close, accounting standards implementation, or regulator adapters are part of this plan.

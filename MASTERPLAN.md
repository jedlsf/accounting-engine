# Accounting Engine Masterplan

> **Package:** `@thezelijah/accounting-engine`  
> **Purpose:** durable product scope, ownership and architectural principles.  
> **Current delivery status:** [ROADMAP.md](ROADMAP.md) · **Actionable acceptance gates:** [CHECKLIST.md](CHECKLIST.md).

## 1. Vision

Build an independently usable accounting SDK that can serve as the accounting system of record and reusable accounting domain layer for applications ranging from small businesses to complex multi-entity organizations.

The engine should provide a rigorous foundation for accounting records, journal and posting lifecycles, ledgers, subledgers, controls, financial reporting, and extensible framework-aware accounting. It should remain useful without the wider Majikah Finance Engine ecosystem.

The product is a reusable accounting domain SDK, not a complete ERP, tax, payroll, banking, procurement, or regulatory-filing application.

## 2. Governing principle

**Accounting facts must be explicit, immutable where committed, reproducible from captured inputs, and traceable to their sources and policies.**

This principle governs the data model, posting lifecycle, persistence contracts, reporting projections, integration boundaries and framework strategy.

## 3. Product objectives

1. Provide a trustworthy double-entry system of record with controlled journal lifecycle, atomic posting/reversal and an append-only General Ledger.
2. Support explicit accounting context: legal entity, book, basis, chart, period, functional currency, dimensions and reporting scope.
3. Provide reusable subledger and specialist accounting contracts without absorbing operational systems owned by other products.
4. Produce reproducible financial statements, notes, actuals, reconciliations and audit-support evidence without claiming independent assurance.
5. Support jurisdiction, framework, regulator and industry extensions through exact-version, effective-dated, source-backed packs.
6. Remain provider-neutral, with optional first-party persistence providers and consumer-owned integrations.
7. Publish a stable, strongly typed TypeScript API with clear developer experience and explicit compatibility boundaries.

## 4. Accounting domain scope

### Core system of record

- Accounting foundations, chart of accounts, journals, posting batches, reversals and General Ledger.
- Trial Balance, immutable fiscal periods, operational period controls, close evidence and reopen workflows.
- Multiple entities/books/bases, explicit currencies, dimensions, mappings and accounting policy references.

### Subledgers and management accounting

- Accounts receivable/payable, open items, allocations, aging and control balances.
- Cash and bank statement ingestion/matching contracts.
- Fixed assets, inventory, revenue recognition and expense/accrual schedules.
- Management, cost and project actuals derived from committed ledger activity.

### Financial reporting and assurance support

- Statement of financial position, profit or loss, cash flows and changes in equity.
- Comparative statements, Notes and Disclosures assembly, disclosure coverage assessment and MIS composition.
- Audit-support evidence registers, Accounting Actuals, source reconciliation and report artifacts.
- Baseline PDF/XLSX/CSV rendering and byte-integrity delivery contracts.

The SDK can preserve evidence and generate report outputs, but it does not issue an audit opinion, authenticate professional reviewers, or certify statutory completeness by itself.

### Specialist accounting

- Foreign currency recognition, remeasurement, settlement and foreign-operation translation.
- Lease commencement and subsequent schedules, changes, impairment, termination and related disclosure data.
- Intercompany reconciliation and consolidation structures, ownership snapshots, NCI and elimination proposals.
- Fund and government accounting foundations, external tax-result evidence and bounded industry measurements.

Specialist modules remain bounded by their implemented methods, caller-supplied judgments, source evidence and professional review. Financial-instrument accounting is deferred. Nonprofit, cooperative and sector-specific workflows require their own source-backed scope.

## 5. Framework and jurisdiction strategy

Frameworks are exact-version, effective-dated reporting/accounting context, not global switches.

The architecture separates:
- Accounting standards/framework families and editions.
- Jurisdiction hierarchy and local adoption.
- Authority-source records, amendments, supersession and currentness review.
- Regulator overlays and report schedules.
- Industry and entity-class requirements.
- Recordkeeping and tax-system boundaries.

Philippine-first priorities include Full PFRS, PFRS for SMEs, PFRS for SEs, IPSAS with Philippine Application Guidance and COA, CDA cooperative reporting, SEC, BSP and Insurance Commission reporting. BIR books/e-invoice/recordkeeping provenance remains separate from tax calculations and filing. Global extensibility must not imply that unsupported frameworks are implemented.

A metadata profile or discovery entry does not establish eligibility, accounting treatment, legal applicability, currentness or compliance. Enabling a pack requires authoritative source records, exact effective-date rules, adversarial fixtures and qualified source-owner/professional approval.

## 6. Ownership boundaries

### QuantiFi

QuantiFi owns reusable mathematical and financial calculations. Accounting Engine should reuse matching public APIs rather than duplicate generic formulas.

### MajikMoney

MajikMoney owns currency identity and money representation. Accounting Engine must not introduce another money abstraction or use binary floating-point for posted amounts.

### Accounting Engine

Accounting Engine owns accounting records, accounting workflows, journal/posting invariants, General Ledger and subledger projections, accounting controls, accounting policy references, financial reporting projections and the Accounting Actuals read/export contract.

### Budget Engine

The dependency direction is one-way:

`Budget Engine → Accounting Engine`

Accounting Engine exposes processed, reconciled, posted actuals with accounting context and provenance. Budget Engine owns account/dimension mapping, budget plans, approvals, commitments, forecasts, transfers and budget-versus-actual calculations. Any bridge belongs in Budget Engine or consuming-application composition.

### Tax Engine and other peer systems

Tax Engine or an authorized process owns tax interpretation, tax classification, rates, computation, returns and filing. Payroll, procurement, operational inventory, banking/payment providers, product/service/subscription records, and enterprise costing remain owned by their respective systems. Integrations use explicit public contracts and source lineage; core code does not reach into peer databases or import peer internals.

### Applications and providers

Applications/providers own authentication, authorization, trusted actor identity, tenancy, segregation of duties, network credentials, physical storage, encryption, retention enforcement, monitoring, backup, failover and deployment operations. SDK metadata and conformance helpers are not substitutes for those controls.

## 7. Non-negotiable engineering principles

- Double-entry balance and accounting scope are validated before posting.
- Committed journals are authoritative; General Ledger is an append-only, rebuildable projection.
- Posted history is corrected through reversals/adjustments, not mutation.
- Every state-changing action has explicit identity, source, timestamp, scope and idempotency semantics.
- Exact minor-unit money and explicit currency identity are preserved.
- Dates distinguish transaction, effective, accounting, document and processing time.
- Policies, rates, framework versions and mappings are explicit inputs with provenance.
- Historical decisions and source versions remain reproducible.
- Unsupported, incomplete, ambiguous and stale inputs fail closed or remain visible as exceptions.
- Domains remain independent; dependency direction is acyclic and infrastructure-neutral.
- Tests cover boundaries, invalid inputs, replay, tampering, partial histories and failure behavior.
- Public APIs are documented, curated and verified through packed consumers.

## 8. Architecture and package conventions

Core implementation lives under `src/core/`:

```text
src/core/
  common/       shared kernel
  domains/      accounting domains and curated barrel
  persistence/  provider-neutral ports and optional providers
  utils/        pure developer utilities
  engine/       high-level AccountingEngineClient
```

Public imports are the package root, `/domains`, `/utils`, `/client`, `/persistence`, and opt-in SQLite, IndexedDB and PostgreSQL provider subpaths. Individual domain package subpaths are not published. Optional vendor SDKs must not be eagerly imported by the root/generic persistence entrypoints.

## 9. Maturity and release definition

A mature package release requires a distinct evidence trail for:

1. **Implementation:** the scoped API exists in the merged source and documentation accurately describes its limits.
2. **Software verification:** typecheck, tests, build and packed-consumer checks pass on the stated commit/runtime.
3. **Provider verification:** the selected provider passes real transaction, concurrency, migration, backup, restore and restart tests.
4. **Professional review:** standards-specific treatments and authoritative jurisdiction packs receive qualified review.
5. **Deployment readiness:** the consuming application documents identity/access control, tenancy, encryption, retention, monitoring, backup and recovery.

Not every future jurisdiction or specialist domain blocks an initial reusable SDK release. The supported package scope must be declared honestly and every unsupported capability must remain explicit.

## 10. Planning and governance

- [ROADMAP.md](ROADMAP.md) is the strategic delivery sequence.
- [CHECKLIST.md](CHECKLIST.md) is the single actionable implementation, verification, review and release backlog.
- [docs/README.md](docs/README.md) is the documentation navigation index.
- [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md) records durable architectural decisions.
- Historical design and implementation plans under `docs/superpowers/` provide traceability only; they do not override the current roadmap/checklist.

Review source authority, scope, effective dates, entity eligibility and qualified review before adding framework behavior. Do not reproduce copyrighted standards text or make unsupported compliance, audit, filing or production-readiness claims.

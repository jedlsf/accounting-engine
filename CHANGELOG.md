# Changelog

Changes for each package release are recorded here. This file describes the state prepared for publication; it does not indicate that the package has already been published.

## 0.1.0 — Unreleased

### Added
- Core accounting records and workflows for chart of accounts, journals, double-entry posting, General Ledger, Trial Balance, and period close.
- Financial accounting, statement projection, subledger, management, cost, and project accounting foundations.
- Bounded specialist domains for foreign currency, leases, intercompany, consolidation, fund, government, tax-result evidence, and industry measurements.
- Versioned jurisdiction and accounting-pack metadata, authority-source governance, applicability, and conformance contracts.
- In-memory, SQLite, IndexedDB, and PostgreSQL persistence providers.
- Reporting, disclosures, audit-support evidence, reconciliation, MIS composition, and revision-pinned Accounting Actuals exports.
- Application-facing AccountingEngineClient with lifecycle management, workspace selection, typed events, namespaced accounting services, and transport-neutral endpoint API contracts.
- Baseline PDF, XLSX, and CSV report rendering, plus artifact integrity and storage readback contracts.

### Changed
- Consolidated accounting domains under the public `/domains` package entrypoint.
- Added public `/utils`, `/client`, and opt-in persistence/provider entrypoints.
- Prepared developer documentation, package verification, and public release guidance.

### Scope and assurance
- Framework profiles and authority records are not a blanket implementation of PFRS, IFRS, IPSAS, COA, or regulator requirements. Source revalidation and qualified review remain necessary before authoritative use.
- The package does not authenticate users, authorize access, enforce tenant isolation, or provide an application security boundary.
- The package does not provide tax calculations, tax returns, filing, a complete ERP, or bundled external bank/regulator integrations.
- Provider and deployment durability, concurrency, backup, restore, and recovery claims require evidence from the intended runtime and environment.

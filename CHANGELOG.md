# Changelog

All notable package changes are documented here. Unreleased entries describe the current development state and are not release or compliance claims.

## Unreleased

### Added

- Effective-dated jurisdiction and version-pinned accounting-pack metadata APIs.
- Revision-pinned Accounting Actuals snapshots reconciled against complete journal and General Ledger histories.
- Immutable Audit Support evidence-register foundations with external evidence references and explicit non-assurance status.
- MIS Reporting composition of complete Accounting Actuals with explicitly sourced operational KPI, budget, commitment, forecast, and scenario series.
- `AbstractAccountingPersistenceAdapter` as an exported class-based extension point for optional provider packages.
- First-party `SQLiteAdapter` under the opt-in `/persistence/sqlite` subpath, with SQLite-backed journal, ledger, period, and Wave E/F snapshot repositories.
- Checksummed SQLite namespace backup and validated atomic restore through the standard adapter lifecycle.
- Repository-controlled Node-version CI, CodeQL, dependency-audit, and Dependabot workflow definitions.

### Changed

- Clarified that optional provider dependencies remain isolated behind explicit package subpaths; SQLite is shipped in this package, while IndexedDB and PostgreSQL providers and cross-provider transactions remain out of scope for this wave.
- Expanded persistence concurrency/atomicity coverage for the in-memory reference adapter and documented external-provider conformance requirements.

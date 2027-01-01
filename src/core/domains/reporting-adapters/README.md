# Reporting Adapters

> **Status:** Wave M foundational runtime implementation. PDF, XLSX and CSV rendering, external source contracts, report artifact delivery/readback verification and provider conformance helpers are implemented. Provider-specific production integrations and independent conformance evidence remain external review gates.

## Purpose and ownership

Reporting Adapters translate renderer-neutral report documents and validated external source captures into portable delivery/reconciliation contracts. Source statements, accounting facts, framework selections, disclosure content and reconciliation judgments remain owned by their source domains. Storage providers own physical bytes, credentials, tenant isolation, encryption, authorization evaluation, retention enforcement, durability and recovery.

## Report documents and renderers

- `ReportDocument` is a bounded, portable table model with stable column keys, display labels and typed cell values.
- `createReportDocument` validates and returns a detached immutable snapshot.
- `financialStatementProjectionToReportDocument` converts one exact Financial Reporting comparative column into a table, preserving statement type, line code, signed minor units and currency.
- `createCsvReportRenderer`, `createPdfReportRenderer` and `createXlsxReportRenderer` create dependency-free first-party renderer implementations.
- `renderReportDocument` validates the model and returns the exact renderer output bytes.

The CSV renderer uses RFC-style quoting and prefixes spreadsheet formula-like text cells to reduce formula injection risk. The PDF renderer currently uses a basic Helvetica text layout; non-ASCII glyphs are replaced with a visible question mark, and advanced branding, accessibility tagging, embedded fonts and complex pagination are not implemented. The XLSX renderer emits an uncompressed OOXML workbook with a single worksheet and inline strings; advanced styles, formulas, charts and rich workbooks are not implemented. Consumers should use a specialist renderer where richer layout/accessibility requirements apply.

Cell monetary values should be passed as exact decimal or minor-unit strings. Binary floating-point values are accepted only as generic finite numeric cells; the engine does not reinterpret them as currency.

## Artifact delivery and integrity

`renderAndStoreReportArtifact` performs the following sequence:

1. Validate and render the document to actual `Uint8Array` bytes.
2. Compute SHA-256 and byte length from those bytes using Web Crypto.
3. Require provider-declared durable storage, immutable versioning, access control, retention and readback capabilities.
4. Ask the provider to authorize the actor before write.
5. Store the exact bytes and require a receipt for the requested retention-policy reference.
6. Ask the provider to authorize readback and retrieve the stored bytes.
7. Recompute SHA-256 and byte length from the bytes actually returned by storage.
8. Return an immutable existing `ReportArtifact` manifest only when both values match.

The caller persists the manifest through `store.reporting.reportArtifacts`. This preserves the separation between accounting snapshots and the external object store. A failed readback, mismatched digest, denied operation, missing retention receipt or undeclared capability prevents a verified result from being returned.

The provider contract carries opaque access and retention policy references. The Accounting Engine does not authenticate identities, interpret policy semantics, enforce retention schedules or certify legal retention adequacy. A provider's capability declaration is not independent evidence that it operates correctly. Use `runReportArtifactStorageConformance` against a disposable provider namespace and follow with deployment-specific security, recovery, access-control and retention tests.

## External source adapters

`ExternalAccountingSourceAdapter` is a caller-implemented, read-only extraction boundary. Captures must include adapter ID/version, an exact source revision, capture timestamp, explicit completeness declaration, source fingerprint, source locator and bounded normalized items. The adapter ID/version is retained on the resulting Reconciliation source snapshot and in a separate lineage descriptor. Each item retains a source reference, record version, fingerprint, accounting date, control account, currency and signed integer minor-unit amount.

`captureExternalReconciliationSource` validates the capture and returns a `ReconciliationSourceSnapshot` plus normalized items for `createReconciliationRun`. It does not open network connections, authenticate to a source system, infer completeness, apply fuzzy matching, convert currencies or post journals. The source system and adapter owner remain responsible for extraction correctness and truthful completeness evidence. Fingerprints from external systems are not assumed to be cryptographic digests.

## Provider conformance

- `runImmutableReportingSnapshotConformance` checks exact replay, sequential append, immutable historical reads, latest-version lookup and conflicting-write rejection.
- `runReportingSnapshotProviderConformance` applies the repository suite to report artifacts, reconciliation runs, disclosure assemblies and disclosure assessments.
- `runReportArtifactStorageConformance` exercises provider declarations, authorization for allowed and denied actors, retention receipt, actual-byte readback and SHA-256 verification.

Run conformance only against isolated, disposable namespaces and test policies. A passing contract suite is not a security audit, legal retention opinion, production durability certification or substitute for real provider-specific concurrency/recovery tests.

## Explicit non-goals

- No hidden network clients, provider credentials or cloud SDKs are loaded by the package root.
- No regulator portal submission, e-filing, registration, accreditation or claim of regulator acceptance.
- No creation or posting of accounting journals.
- No framework applicability or statutory disclosure completeness inferred from catalogue metadata.
- No automatic source truth, completeness or assurance certification.

## Accounting Actuals and Budget Engine

`createAccountingActualsConsumerEnvelope` exports complete, reconciled Accounting Actuals as a JSON-safe versioned contract with exact minor-unit strings and source/chart/period/revision/journal/reversal/dimension lineage. It does not export budget values or implement budget mapping, forecasts, commitments, approvals or budget-versus-actual calculations.

Data flows outward from Accounting Engine into the consumer. The package/runtime dependency direction remains Budget Engine (or a bridge owned downstream) importing Accounting Engine. No Budget Engine dependency or type is introduced here.

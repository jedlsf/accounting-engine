# Report Artifacts

> **Status:** Immutable report-artifact manifests implemented. This module does not render or upload files.

## Purpose

A report artifact records the exact output format, renderer/version, file size, MIME type, SHA-256 digest, external storage reference, accounting scope, and exact source snapshot versions represented by a generated file.

## Workflow

The caller renders the financial statement, disclosure, audit-evidence, MIS, or reconciliation output using its chosen renderer and stores the bytes in its own file/object store. It then creates a `ReportArtifact` manifest and persists it through `store.reporting.reportArtifacts`.

## Boundaries

- No PDF/Excel/CSV renderer is bundled.
- No network client, file upload, storage credentials, or regulator submission is included.
- The SHA-256 is a caller-supplied digest of the actual stored bytes; the SDK validates its shape but does not read the file or verify the digest.
- The storage source reference identifies the caller-owned artifact record; storage immutability and access control are external responsibilities.

# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately to **business@thezelijah.world**. Include the affected package version, a concise description, reproduction steps, and the potential impact. Do not publish exploit details before a fix or mitigation is available.

## Security design

Accounting Engine is intended to handle financial records and may be used with commercially sensitive, personal, supplier, customer, banking, and regulated-reporting data. The SDK therefore emphasizes bounded inputs, validation at trust boundaries, explicit source provenance, idempotent state changes, immutable posted history, and versioned framework data.

## What the SDK does not provide

Accounting Engine does not authenticate users or services, authorize reads or writes, prove the identity of actors in audit metadata, enforce tenant isolation, enforce segregation of duties, or maintain an application security access log. Entity, book, actor, and tenant-like identifiers are accounting context; they are not security boundaries.

The SQLite, IndexedDB, and PostgreSQL adapters provide storage operations and logical namespace backup/restore. Their existence does not certify a production security configuration, durability profile, or deployment.

## Consumer responsibilities

Applications and operators must:

- Authenticate people and services and authorize each operation, report, and export.
- Enforce tenant isolation in every provider key, uniqueness constraint, query, and write.
- Enforce segregation of duties using authenticated identities, not caller-supplied labels alone.
- Protect database credentials, API tokens, encryption keys, backups, and source documents.
- Configure encryption, access logging, retention, deletion, monitoring, incident response, and recovery.
- Keep secrets out of accounting records, snapshots, fixtures, and source references.
- Review provider concurrency, transaction, migration, backup, and restore behavior in the intended environment.

These responsibilities belong to the consuming application and deployment. They are not security controls implemented or certified by this package.

## Supported disclosure

Please give the maintainers a reasonable opportunity to investigate and prepare a fix before public disclosure. Share only the information needed to reproduce and assess the issue.

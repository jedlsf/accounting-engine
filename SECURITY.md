# Security Policy

## Scope

Accounting Engine is intended to support financial records and workflows. Future implementations may process commercially sensitive, personal, payroll-adjacent, supplier, customer, banking, and regulated reporting data.

## Reporting a vulnerability

Please report suspected vulnerabilities privately to business@thezelijah.world. Include the affected package version, a concise description, reproduction steps, and any relevant impact. Do not publish exploit details before a fix or mitigation is available.

## Security design requirements

- Validate all external and imported data at trust boundaries.
- Enforce bounded input sizes and bounded processing.
- Preserve tenant and legal-entity isolation in adapters and persisted-data boundaries.
- Keep authorization decisions in consuming applications or explicit authorization ports; do not imply that the SDK authenticates users.
- Make idempotency and replay behavior explicit.
- Keep posted accounting history append-only.
- Avoid logging sensitive financial, personal, authentication, or provider data.
- Store source documents and credentials outside the domain core.
- Require explicit source provenance and audit metadata for state changes.
- Protect framework and rule updates through versioning and review.
- Do not make cryptographic, statutory-compliance, or regulator-approval claims without evidence.

## Current status

The package provides an instance-scoped in-memory adapter and first-party opt-in SQLite, IndexedDB, and PostgreSQL persistence adapters, alongside provider-neutral journal, General Ledger, period, and snapshot contracts. The SDK does not authenticate actors, authorize reads or writes, guarantee tenant isolation, enforce role separation, or maintain a security access log. Book/entity identifiers and accounting audit metadata are domain scope/provenance, not security boundaries or proof of identity. The shipped providers implement storage transactions and logical namespace backup/restore; production security posture still depends on provider configuration and consuming-application controls.

## Consumer and provider security responsibilities

- Authenticate users and services in the consuming application. Treat actor IDs carried in accounting audit metadata as caller assertions.
- Apply authorization to every operation and report/export; do not rely on obscurity of entity, book, journal, or cursor identifiers.
- For multi-tenant storage, enforce tenant scope in provider keys, uniqueness constraints, and every read/write query. Include adversarial cross-tenant access tests; book scope alone does not establish tenant isolation.
- Enforce segregation of duties in the consumer workflow. Distinct submitted/approved actor values are not proof that the actors are different authenticated principals.
- Record access decisions, security-sensitive reads/exports, authorization changes, and administrative actions in a tamper-resistant security audit system outside this package. Accounting audit metadata tracks domain events, not access history.
- Provider implementations own database-specific transaction isolation, migrations, and storage mechanics. The consuming application/operator owns credentials, grants, encryption, key management, backup destinations, retention, restore procedures, and deployment recovery policy. Never place secrets in accounting snapshots or source references.

These are integration requirements, not implemented security controls or a certification of a provider or deployment.

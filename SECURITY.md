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

The initial foundation release does not implement a persistence layer, authentication, authorization, ledger, or regulatory filing integration. Security controls must be assessed again as those capabilities are introduced.

# Jurisdiction and Accounting Packs

## Ownership

This module stores immutable, source-backed jurisdiction definitions, dated subject assignments, and exact-version metadata manifests for framework/adoption, regulatory, recordkeeping, industry, and reporting/export packs.

## Public API

Import from the package root or `@thezelijah/accounting-engine/jurisdiction-and-packs`.

- `JurisdictionDefinition`, `JurisdictionRelationship`, and `JurisdictionRegistry`
- `AccountingPackManifest`, `AccountingPackKind`, and `AccountingPackSelection`
- `createJurisdictionRegistry(input)`
- `resolveJurisdictionPath(registry, query)`
- `resolveJurisdictionRelationships(registry, query)`
- `createAccountingPackManifest(input)`
- `selectAccountingPack(manifests, query)`
- `JURISDICTION_AND_PACK_LIMITS` and `JurisdictionPackValidationError`

## Behavior and boundaries

Jurisdiction parents, relationships, and pack scopes use exact immutable versions. Date ranges use inclusive starts and exclusive ends. A subject may have multiple active jurisdictions, and the caller supplies the relevant jurisdiction ancestry when selecting a pack. Selection requires the exact pack ID/version, Accounting Engine API contract version, entity class, and reporting period; there is no latest-version, address, currency, locale, legal-form, or entity-eligibility inference.

Pack manifests distinguish base accounting frameworks/local adoption from prudential, recordkeeping, industry, and export extensions. A manifest is metadata only: declared topics, source references, test references, and professional-review evidence do not themselves implement accounting rules or establish compliance. The module does not resolve legal applicability or substitute for professional review.

## Resource bounds

One registry is limited to 5,000 jurisdiction versions and 20,000 subject relationships. A manifest is limited to 5,000 jurisdiction scopes and 100 evidence/source references. Manifest topic and limitation lists are each limited to 200 entries.

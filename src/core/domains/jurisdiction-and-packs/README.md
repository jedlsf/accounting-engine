# Jurisdiction and Accounting Packs

## Ownership

This module stores immutable, source-backed jurisdiction definitions, dated subject assignments, and exact-version metadata manifests for framework/adoption, regulatory, recordkeeping, industry, and reporting/export packs.

## Public API

Import from the package root or `@thezelijah/accounting-engine/domains`. Individual domain package subpaths are not exported.

- `JurisdictionDefinition`, `JurisdictionRelationship`, and `JurisdictionRegistry`
- `AccountingPackManifest`, `AccountingPackKind`, and `AccountingPackSelection`
- `createJurisdictionRegistry(input)` and `createJurisdictionRegistrySnapshot(input)`
- `resolveJurisdictionPath(registry, query)`
- `resolveJurisdictionRelationships(registry, query)`
- `createAccountingPackManifest(input)`
- `selectAccountingPack(manifests, query)`
- `JURISDICTION_AND_PACK_LIMITS` and `JurisdictionPackValidationError`
- `JurisdictionRegistrySnapshot`, `createJurisdictionRegistrySnapshot`, and `validateJurisdictionRegistrySnapshotInput`
- `AuthoritySourceRecord`, `AuthoritySourceRegistry`, `AuthoritySourceVersionReference`, `createAuthoritySourceRegistry`, `findAuthoritySource`, and `validateAuthoritySourceRecord`
- `AuthoritySourceReviewInput`, `AuthoritySourceReview`, `AuthoritySourceReviewResult`, `validateAuthoritySourceReviewInput`, and `createAuthoritySourceReview`
- `PackApplicabilityRuleSet`, `createPackApplicabilityRuleSet`, `validatePackApplicabilityRuleSet`, `assessPackApplicability`, and `validatePackApplicabilityAssessmentInput`
- `PackConformanceSuite`, `createPackConformanceSuite`, `assessPackConformance`, and `validatePackConformanceAssessmentInput`
- `PHILIPPINES_AUTHORITY_SOURCE_REGISTRY`, `PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS`, `PHILIPPINES_ACCOUNTING_PACK_CATALOGUE`, and `getPhilippineAuthoritySourceReference`
- `createInMemoryJurisdictionPackPersistenceAdapter` from the `persistence` subpath

## Behavior and boundaries

Jurisdiction parents, relationships, and pack scopes use exact immutable versions. Date ranges use inclusive starts and exclusive ends. A subject may have multiple active jurisdictions, and the caller supplies the relevant jurisdiction ancestry when selecting a pack. Selection requires the exact pack ID/version, Accounting Engine API contract version, entity class, and reporting period; there is no latest-version, address, currency, locale, legal-form, or entity-eligibility inference.

Pack manifests distinguish base accounting frameworks/local adoption from prudential, recordkeeping, industry, and export extensions. A manifest is metadata only: declared topics, source references, test references, and professional-review evidence do not themselves implement accounting rules or establish compliance.

## Shared overlay architecture

The existing versioned jurisdiction hierarchy remains the source of truth for country, subnational, territory and local nodes. Country/framework/regulator requirements are contributed through the separate [Accounting Overlays](../accounting-overlays/README.md) module. Its composer does not infer applicability or select every regulator in a country.

## Phase F source and applicability contracts

`AuthoritySourceRecord` preserves the exact authority/instrument, official HTTPS URL and expected host, source date posture, issue/publication/effective/source-as-of dates, instrument-specific key dates, amendments/supersession relationships, source-review level, currentness assertion, reviewer, and limitations. Registry relationships must resolve to an exact source ID/version. URL host validation restricts sources to the declared authority host or a subdomain. `currentness` is still an explicit source-register assertion; the SDK does not fetch the URL, authenticate the issuing authority, or establish that an instrument remains current.

`PackApplicabilityRuleSet` binds executable declarative predicates to one exact pack/version, jurisdiction/version, entity class, and effective window. Facts are individually typed, sourced, effective-dated and verified; decimal predicates use exact decimal-string comparison rather than floating-point arithmetic. A definitive applicable/not-applicable status requires a professionally-reviewed rule-set record, exact source versions marked `reviewed-current`, all required facts supported by verification evidence, unambiguous matching rules, and an approved case-specific decision review. Missing, unverified, stale, contradictory or out-of-scope inputs fail closed.

`PackConformanceSuite` stores exact fixture fingerprints and authority-source versions. `assessPackConformance` compares observations supplied by an external test runner; it does not execute fixtures. Passing means only that the observed fingerprints match the fixtures declared in that suite. It is not regulator accreditation, a full standards-coverage claim, or professional assurance.

The bundled Philippine and international source-discovery registry snapshot is version 2, refreshed on 1 January 2027. Catalogue source records deliberately remain `revalidation-required`; blueprints are `metadata-only` and are not selectable Accounting Pack manifests. The source register records different authority overlays separately: PFRS/local adoption, SEC, BSP, IC insurer and HMO, CDA, COA NGA/LGU/IPSAS-PAG, and BIR books/CAS/e-invoice. Instrument dates are retained with their actual meaning; publication dates are not substituted for standard effective dates. Known source-date discrepancies remain explicit limitations until resolved from the signed authority instrument.

No packaged rule set claims current legal applicability. A qualified source owner must revalidate current law, scope, effective dates, amendments, eligibility and exclusions and separately approve the executable rule set before an adopting application can reach a definitive applicability result. The engine never infers applicability from locale, address, currency, company label, or legal form.

## Resource bounds

One registry is limited to 5,000 jurisdiction versions and 20,000 subject relationships. A manifest is limited to 5,000 jurisdiction scopes and 100 evidence/source references. Manifest topic and limitation lists are each limited to 200 entries.


A source record can be used by the definitive applicability evaluator only when its exact ID/version is found in the supplied authority registry, its jurisdiction matches the rule set, and its source effective window covers the entire reporting period. A source marked `reviewed-current` must carry `reviewLevel: "professional-review-recorded"` and an explicit professional review evidence reference. The resulting applicability assessment stores the exact authority registry ID, version, and review date as well as the exact authority-source versions, facts, and case-specific reviewer evidence. This is still caller-supplied evidence; the SDK does not authenticate the reviewer, credential, or issuing authority.

A conformance suite also pins its authority registry ID/version. Its assessment references the exact suite ID/version and preserves each observation's execution time and evidence reference. A passed suite is limited to those observed fixtures, not complete standard/regulator coverage.


## Phase L source-governance extension

`createAuthoritySourceReview(input, registry)` validates a review against an exact source ID/version and returns a new registry snapshot, review event and incremented source record version. Prior source versions remain in the new registry unchanged. An amended or superseded disposition must identify an exact successor source already present in the supplied registry. A `confirmed-current` disposition is rejected unless `reviewLevel` is `professional-review-recorded` and qualification evidence is supplied.

The function validates supplied provenance; it cannot authenticate the source URL, reviewer identity, professional qualification, signed instrument or legal conclusion. Persist the returned review event and registry snapshot together. Bundled sources remain `revalidation-required`; the refresh date is not a currentness assertion.

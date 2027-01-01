# Reporting Adapters

> **Status:** Planned in-library module. This folder currently contains documentation only; no runtime types, interfaces, functions, errors, or public exports exist.

## Purpose and ownership

Reporting Adapters will translate supported Accounting Engine report/read models into external reporting, bookkeeping, filing-preparation, and export formats. The module owns format mapping and boundary validation only. Source financial statements, accounting facts, and selected framework/pack versions remain owned by their source domains.

## Packaging decision

First-party reporting adapters are implemented in this repository and shipped as opt-in subpaths of `@thezelijah/accounting-engine`. Do not create separate official adapter repositories or npm packages by default. Optional external SDKs stay isolated in each adapter subpath and must not load from the package root. Consumer-owned custom adapters remain supported.

## Intended workflows

- Convert supported report snapshots to a defined external schema or export format.
- Validate mapping completeness and preserve report, framework, jurisdiction, pack, source, and version provenance.
- Produce deterministic output artifacts with fingerprints and unsupported-item diagnostics.
- Prepare regulator/recordkeeping exports for a caller-controlled review and submission workflow.

## Explicit non-goals

- No credentials, regulator portal submission, filing, registration, accreditation, or claim of regulator acceptance.
- No selection of entity eligibility, accounting treatment, or mandatory disclosures from a metadata catalogue alone.
- No creation or posting of accounting journals.
- No hidden network access or provider-specific infrastructure in the accounting core.
- A generated file is not proof of filing, legal compliance, or regulator acceptance.

## Related modules and integrations

- Financial Reporting supplies statement projections and exact mapping/framework/basis snapshots.
- Notes and Disclosures supplies structured disclosure assemblies.
- Framework Support and Jurisdiction/Accounting Packs provide exact-version metadata, not accounting rules.
- Persistence will store report artifacts only after artifact lifecycle and fingerprint semantics are defined.
- QuantiFi remains the calculation layer and MajikMoney the money layer.

## Implementation gate

Before exposing an adapter, define target schema/version, supported report scope, mappings, source/effective-date rules, unsupported cases, bounds, deterministic output, provenance, error model, tests, and package subpath. Verify that importing the package root does not load optional SDKs.

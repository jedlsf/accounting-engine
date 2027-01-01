# Accounting Overlays

Accounting Overlays provide the reusable extension layer for country-dependent accounting frameworks, jurisdiction requirements, authority sources, prudential rules, recordkeeping, industry packs and reporting formats.

## Base classes

- `BaseAccountingOverlay`: provider-neutral shared root.
- `BaseJurisdictionOverlay` and `BaseCountryOverlay`: country/territory extensions.
- `BaseSubnationalOverlay` and `BaseTerritoryOverlay`: exact jurisdiction-version extensions.
- `BaseFrameworkOverlay`, `BaseAuthorityOverlay`, `BaseRegulatoryOverlay`, and `BaseRecordkeepingOverlay`: separate standards and regulator layers.
- `BaseIndustryOverlay` and `BaseReportingExportOverlay`: industry and reporting specializations.

## Composition rules

`composeAccountingOverlays` accepts exact overlay ID/version references and an explicit reporting period. It resolves declared parents in parent-first order, and rejects missing versions, cycles, conflicting versions of one component, country mismatches, effective-date gaps, invalid contributed records and unresolved authority-source references.

Contributions are additive; there is no last-write-wins override. Composition does not select a framework, infer entity eligibility or decide legal applicability. The separate, fail-closed framework applicability evaluation remains separate and fail-closed.

## Initial Philippines graph

```text
GLOBAL-BASE
├── GLOBAL-IFRS-AS
└── PH-COUNTRY
    ├── PH-PFRS
    ├── PH-SEC
    ├── PH-BSP
    ├── PH-IC
    ├── PH-CDA
    ├── PH-COA
    └── PH-BIR
```

The country node contributes the source registry. Framework, securities, prudential, insurance, cooperative, public-sector and recordkeeping layers are independently selectable. A company does not inherit all regulators merely because it is registered in the Philippines.

Philippine source records remain `revalidation-required`; pack blueprints remain `metadata-only`. They are discovery metadata, not legal or compliance determinations.

## Adding a country

Extend `BaseCountryOverlay` using the ISO alpha-2 code, then contribute its own framework profiles and authority-source registry. Add regulators and recordkeeping as separate child overlays pinned to exact parent versions. Add subnational/dependent territory definitions to the versioned `JurisdictionRegistry` and target exact jurisdiction versions from the corresponding overlay.

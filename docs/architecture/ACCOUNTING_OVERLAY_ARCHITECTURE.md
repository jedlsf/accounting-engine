# Accounting Overlay Architecture

## Purpose

Jurisdiction-dependent requirements need globally reusable structure and locally owned content. Jurisdiction identity, local framework adoption, regulator rules, recordkeeping requirements and industry packs remain distinct. The extension model follows the persistence adapter principle: shared contracts at the root, independent country and authority implementations at the edges.

## Abstract hierarchy

```text
BaseAccountingOverlay
├── BaseJurisdictionOverlay
│   ├── BaseCountryOverlay
│   ├── BaseSubnationalOverlay
│   └── BaseTerritoryOverlay
├── BaseFrameworkOverlay
├── BaseAuthorityOverlay
├── BaseRegulatoryOverlay
├── BaseRecordkeepingOverlay
├── BaseIndustryOverlay
└── BaseReportingExportOverlay
```

## Bundled graph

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

Each Philippine child is independently selectable. Composition resolves only requested overlays and their exact parents. Contributions are additive and version conflicts fail closed.

## Jurisdiction and territory

The existing `JurisdictionRegistry` remains the exact-version hierarchy for global, supranational, country, subnational, territory and local nodes. Territory and subnational overlays target an exact `JurisdictionParentReference`; the composer verifies the ancestry and its effective period. The overlay country code indicates the sovereign-country context; it does not replace the versioned jurisdiction hierarchy.

## Phase B framework extensibility

Framework family identifiers are extensible. New framework profiles explicitly declare `requiredAccountingBasisFamily`; they are not assumed to use IFRS merely because they do not start with `pfrs-`. The existing four PFRS/IFRS family codes retain a compatibility mapping. Country profile overlays supply candidate profiles only; explicit exact-version selection and entity eligibility remain separate.

## Phase F legal/source boundary

The Philippine authority register is discovery metadata and remains `revalidation-required`. Pack blueprints remain `metadata-only`. The shared overlay layer does not fetch/authenticate publications, authenticate reviewer credentials, establish legal completeness or replace professional review. Definitive applicability still requires the existing Phase F exact pack/jurisdiction/source versions, effective periods, verified facts, professionally reviewed rules and case-specific approved decision.

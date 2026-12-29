# Accounting Engine Architecture Design

> Status: Approved design baseline for the initial architecture PR.
> Scope: Repository foundation, architecture, domain routing, framework support, and phased implementation plan.
> Package: @thezelijah/accounting-engine

## Intent

Create an independently reusable TypeScript accounting engine for business and organizational accounting from general-ledger foundations through financial, managerial, and specialized accounting. The package must work independently and be composable into the broader Majikah Finance Engine ecosystem.

Philippine accounting applicability is first-class alongside global framework compatibility. The engine should support a configurable Philippine business landscape without becoming a Philippines-only fork.

## Goals

- Use QuantiFi for reusable mathematical and financial calculations.
- Use MajikMoney for every currency-bearing runtime value.
- Own accounting records, journals, posting lifecycle, general ledger, trial balances, period close, accounting subledgers, accounting workflows, and reporting projections.
- Cover basic bookkeeping, financial accounting, management accounting, cost accounting from the accounting-record perspective, and specialized domains.
- Support multi-entity, multi-book, multi-currency, and multi-framework reporting architecture.
- Version and effective-date all framework packs, amendments, interpretations, local adoption metadata, and regulator overlays.
- Make Philippine PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting, and public-sector IPSAS/PAG first-class planned profiles.
- Preserve future support for IFRS/IAS, US GAAP, and other local frameworks.
- Use Vitest and strict TypeScript.
- Keep all core implementation under src/core.
- Expose public facades only through src/index.ts and src/accounting-engine.ts.
- Remain database-, transport-, cloud-, and UI-independent.

## Non-goals

- Making Accounting Engine a tax calculation or tax filing package.
- Absorbing Costing, Payroll, Budget Management, Financial Modeling, Cash & Runway, KPI, or other peer engines.
- Owning operational invoice, order, payment, inventory-quantity, employee, or bank-provider source records.
- Embedding jurisdiction thresholds, rates, or framework selection as hidden defaults.
- Claiming certification or statutory compliance without implementation evidence and professional review.
- Shipping full copyrighted standards text.

## Approaches considered

1. Broad layered accounting package (selected): complete accounting domain map, modular ownership boundaries, versioned framework packs, QuantiFi/MajikMoney foundations, and sequenced delivery. This meets comprehensive scope while preserving independent engines.
2. General-ledger-only: useful as the first vertical slice but too narrow as the long-term product scope.
3. All-finance monolith: rejected because it duplicates peer-engine responsibilities and undermines independent installation and versioning.

## Architecture decisions

- QuantiFi calculates; MajikMoney represents money; Accounting Engine owns accounting.
- All accounting core implementation lives under src/core.
- Public facades are src/index.ts and src/accounting-engine.ts.
- Package identity is @thezelijah/accounting-engine.
- Direct runtime dependencies are @thezelijah/quanti-fi and @thezelijah/majik-money.
- Vitest is the test runner.
- Accounting records and postings remain append-only after final posting; corrections use reversals and adjustments.
- Framework selection is explicit and effective-dated.
- Accounting frameworks remain distinct from regulator-reporting and recordkeeping overlays.
- Tax Engine and Costing Engine remain independent peers.

## Philippine framework strategy

The framework architecture must distinguish:
- Full PFRS Accounting Standards and locally adopted PAS/PFRS metadata.
- PFRS for SMEs, including the Third Edition effective January 1, 2027, with earlier application permitted.
- PFRS for Small Entities (PFRS for SEs), with current SEC applicability rules resolved separately.
- The amended Philippine Financial Reporting Framework for Cooperatives under CDA MC 2022-25.
- IPSAS with Philippine Application Guidance and applicable COA government accounting manuals.

It must separately model:
- BSP Financial Reporting Package and Manual of Accounts.
- Insurance Commission reportorial requirements, including PFRS 17 sector extensions.
- SEC filing/reporting overlays.
- BIR books-of-accounts, computerized accounting records, and export requirements.

BIR rules are not treated as a general-purpose accounting framework. Tax computations remain external to this engine. All sources require periodic verification.

## Global compatibility

The registry must support an international framework family, local adoption profiles, edition/version, authority, jurisdiction, effective dates, transition, interpretations, reliefs, and exclusions. US GAAP and additional local frameworks are future packs, not included as implemented functionality in the foundation PR.

## Package and code constraints

- Root package name: @thezelijah/accounting-engine.
- ESM TypeScript.
- Strict TypeScript with exact optional properties and unchecked indexed access checks.
- Direct dependencies: @thezelijah/majik-money and @thezelijah/quanti-fi.
- Vitest tests.
- All core accounting logic under src/core.
- Public entrypoints at src/index.ts and src/accounting-engine.ts.
- No inferred or explicit any.
- No alternate money type and no native number arithmetic for posted money.
- Public APIs documented with JSDoc.
- Domain documentation and curated exports accompany implementation.

## What remains for the builder

The builder chooses internal module filenames and exact public domain APIs during each implementation phase, subject to the constraints above. The foundation PR must not invent complete accounting APIs before the associated behavior and tests exist. It may expose only the package identity and foundation exports.

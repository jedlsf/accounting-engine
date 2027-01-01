# Specialized Industry Accounting

> **Status:** Supported bounded source-measurement foundation only. No sector-specific accounting treatment is implemented by this module.

## Purpose and ownership

This module accepts source-linked monetary measurements supplied by a specialist system, valuation provider or qualified adviser. It groups caller-valued facts by entity, caller-selected sector, broad fact category and currency.

The source owner and qualified accounting reviewer retain responsibility for measurement methodology, valuation, recognition, classification, assumptions and authoritative policy.

## Supported contract

- SpecializedIndustryMeasurement captures a stable measurement identity, entity, caller-selected sector/fact category, MajikMoney amount, measurement date and source provenance.
- validateSpecializedIndustryMeasurement returns deterministic field-level validation findings.
- createSpecializedIndustryMeasurement produces a detached immutable snapshot.
- summarizeSpecializedIndustryMeasurements groups up to 100,000 unique measurement records with exact BigInt minor-unit arithmetic and retains immutable source lineage.

## Explicit boundaries

This module does **not** implement banking, insurance, agriculture/biological assets, extractives, utilities or other sector-specific recognition/measurement rules; fair value or actuarial models; impairment; regulatory capital; prudential ratios; PFRS/IFRS/IPSAS/US GAAP decisions; chart-of-accounts mappings; journal generation; sector statements; or regulatory schedules.

It does not claim to support financial instruments. Financial-instrument accounting is deferred from the supported package scope until a bounded classification/measurement, fair-value, expected-credit-loss, derecognition and hedge-accounting scope has authoritative sources, executable fixtures and qualified review.

## Related modules

- financial-accounting, financial-reporting and general-ledger — accounting records and reports.
- fund-accounting, government-accounting, cooperative-accounting and nonprofit-accounting — separately owned domains with their own workflow gates.
- QuantiFi — calculation primitives; MajikMoney — currency-aware amounts.
- External specialist and valuation systems — source facts and methodology.

## Verification and assurance

Tests cover exact grouping, signed minor-unit totals, currency separation, duplicate identities, malformed input, provenance and immutability. A passing software check does not validate the source measurement or establish sector compliance.

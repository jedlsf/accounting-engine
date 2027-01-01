# Foreign Currency Accounting

> **Status:** First bounded Wave D specialist domain implemented on the PR branch. The module is proposed as a supported public SDK domain; typecheck, tests, build, packed-consumer verification, and professional review must still pass their separate gates.

## Purpose and public entrypoints

Foreign Currency Accounting owns accounting-side representations of explicit exchange-rate evidence, foreign-currency monetary positions, exact conversion outcomes, and caller-classified remeasurement differences.

- Package subpath: `@thezelijah/accounting-engine/foreign-currency-accounting`
- Root facade: curated exports from `@thezelijah/accounting-engine`

## Rate quote contract

A `ForeignCurrencyExchangeRateQuote` requires:
- A stable quote identifier, distinct supported source and target currencies, and a rate date.
- An observation timestamp and half-open effective-date window.
- A declared quote kind: `spot`, `closing`, `average`, `historical`, or `contractual`.
- An explicit `target-minor-units-per-source-minor-unit` convention and positive exact rational numerator/denominator, each bounded to 80 digits.
- An approved measurement `AccountingPolicyReference` for `foreign-currency-accounting`, effective on both the rate date and conversion date.
- Source provenance: source identity/version, record and event identity, fingerprint, capture timestamp and actor.

The module does not fetch, select, invert, interpolate, average, or silently substitute quotes. Applications resolve and supply the exact quote appropriate to the accounting event. Rate-source authenticity and source-owner review remain external.

## Exact conversion and rounding

`convertForeignCurrencyAmount` uses integer minor units and `BigInt` throughout; it does not use floating-point arithmetic.

- `down`: truncates the fractional target minor unit toward zero.
- `up`: rounds away from zero when a fractional target minor unit exists. Amounts are non-negative magnitudes in this module.
- `half-up`: rounds a tie upward for a non-negative magnitude.

The immutable result retains source/target `MajikMoney`, exact quote, conversion date, rounding mode, and signed remainder numerator after rounding. The quote convention is deliberately expressed in minor units so currency precision is explicit; callers must normalize the source rate to this convention before constructing a quote.

## Position and remeasurement

A `ForeignCurrencyPosition` binds positive foreign and functional currency amounts to an entity, book, accounting basis, measurement date, asset/liability side, and source provenance. The two currencies must differ.

`calculateForeignCurrencyRemeasurement`:
- Confirms quote direction and policy entity/book/basis match the position.
- Re-computes the conversion for the requested as-of date rather than trusting a caller-supplied result.
- Rejects an altered target amount, source amount, conversion date, or rounding remainder.
- Determines the gain/loss direction from asset versus liability position semantics.
- Requires the caller to state `profit-or-loss` or `other-comprehensive-income` recognition classification.

The result is a detached immutable difference. It does not generate or post journals.

## Ownership and non-goals

QuantiFi remains the shared mathematical layer and MajikMoney the monetary representation layer. Accounting Engine owns the accounting context, policy references, provenance, position, and remeasurement contracts.

This module is not a complete implementation of Philippine Accounting Standard 21 (PAS 21, the Philippine adoption of IAS 21) or International Accounting Standard 21 (IAS 21). It does not implement:
- Functional-currency determination or initial recognition workflows.
- Market-data providers, rate-source authentication, quote-selection policy, or automatic currency conversion.
- Settlement accounting, foreign-operation translation, or translation reserve workflows.
- Journal generation/posting, full exchange-difference policy, or framework-specific disclosures.
- Professional assurance or a claim of standards compliance.

A consuming application still needs qualified accounting policy review and separate workflows/tests for initial recognition, settlement, closing-rate selection, foreign-operation translation, journal lineage, and disclosure requirements before claiming a supported accounting treatment.

## Related architecture

- [Implementation roadmap](../../../docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Accounting domain map](../../../docs/architecture/ACCOUNTING_DOMAIN_MAP.md)
- [Framework support](../../../docs/architecture/FRAMEWORK_SUPPORT.md)
- [Progress checklist](../../../CHECKLIST.md)

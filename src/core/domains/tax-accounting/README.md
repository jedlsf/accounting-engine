# Tax Accounting

> **Status:** Supported bounded evidence-recording domain. This is not a tax engine, tax-law resolver, tax-provision calculator, filing system, or professional opinion.

## Purpose and ownership

Tax Accounting records an externally determined tax assessment alongside accounting context and already-posted journal evidence. The assessment owner remains the Tax Engine, an authorized tax integration, or a qualified tax adviser.

## Supported contract

- TaxAssessmentResult captures the external result identifier, jurisdiction/category, assessment period, accounting date, entity/book/basis, positive MajikMoney tax expense, source fingerprint and provenance.
- TaxAssessmentEvent supplies a stable source event and the posted journal links supporting the accounting effect.
- validateTaxAssessmentResult returns deterministic field-level validation findings.
- recordTaxAssessmentResult returns detached immutable facts and journal evidence only when the posted links match the assessment context, date, currency and amount and balance exactly.

## Explicit boundaries

This module does **not** determine tax law or entity eligibility; calculate current/deferred tax, withholding, VAT, income tax or other taxes; decide tax classifications, rates, elections, allowances or uncertain tax positions; generate/post/reverse journals; prepare returns; file with a tax authority; or claim BIR/other jurisdiction compliance. Source completeness, source authenticity, tax treatment and professional conclusions remain with the assessment owner.

The package-level tax-accounting subpath is limited to recording and validating externally owned assessment evidence. It must not be represented as a replacement for Tax Engine.

## Related modules

- subledger-accounting — provenance and posted journal-link contracts.
- journal-accounting and general-ledger — journal and ledger system of record.
- Tax Engine / authorized tax provider — assessment calculation and tax-law ownership.
- framework-support and jurisdiction overlays — metadata and source-backed applicability foundations, not tax advice.

## Verification and assurance

The unit suite covers valid recording, immutable snapshots, context/date/currency mismatch, malformed provenance, unbalanced evidence and invalid amounts. A passing software check does not certify the external assessment or its tax treatment.

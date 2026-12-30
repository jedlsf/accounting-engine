# Notes and Disclosures Assembly Design

**Date:** 2026-12-31  
**Status:** Approved implementation direction for the next consolidated Wave E slice.

## Intent

Add a reusable Notes and Disclosures assembly capability that takes a selected column from an existing Financial Reporting projection and attaches explicit, structured disclosure sections to its existing note metadata. This moves the current note contract beyond metadata-only references without pretending that the engine has implemented PFRS, IFRS, US GAAP, IPSAS, regulator-specific or industry-specific disclosure requirements.

## Approaches considered

1. **Extend Financial Reporting in place.** This would keep the API close to the current note metadata but mix financial-statement projection with disclosure-content classification and review state. It also makes future disclosure-specific validation harder to isolate.
2. **Add a separate Notes and Disclosures domain (selected).** It consumes Financial Reporting's immutable projection column and note metadata, validates the content and evidence, and produces an immutable assembly snapshot. This preserves one-way ownership and gives the disclosure workflow a focused public surface.
3. **Generate framework-specific statutory notes now.** Rejected for this slice. Current Framework Support profiles are metadata-only and cannot determine disclosure applicability, calculate all schedules, or establish statutory completeness. Generating them would create unsupported compliance claims.

## Architecture

Add `src/core/notes-and-disclosures` as a separate public module. It depends on public types from Financial Reporting and the shared accounting kernel; Financial Reporting does not depend on the new module.

The factory accepts a complete `FinancialStatementProjection`, the zero-based index of the selected comparative column, note-section inputs keyed to that column's existing `FinancialStatementNote` IDs, and creation audit metadata. Mapping-set identity/version and common entity/book/basis/currency/stage provenance are derived from the projection rather than separately supplied. It creates a detached immutable snapshot that retains the selected report's Trial Balance scope, framework selection, policy references, statement-line identities, note metadata and disclosure evidence.

Each disclosure section is explicitly one of:

- `calculated-schedule`: caller-supplied measurements with a declared calculation method and per-measurement source references. The engine records values; it does not calculate or select accounting treatment.
- `externally-supplied`: caller-supplied content with a source record/version.
- `professional-judgment`: preparer-authored narrative, preparation actor/time, evidence references and optional reviewer actor/time.
- `unsupported`: explicit reason and whether the item is marked required by the caller.

Measurements support MajikMoney amounts, decimal quantities, text, date and boolean values. Monetary magnitudes are non-negative MajikMoney instances with a separate, validated sign and must use the report column's functional currency.

## Assembly state

- `incomplete`: at least one section is marked unsupported and required.
- `requires-review`: no required unsupported section exists, but at least one professional-judgment section has not been reviewed.
- `assembled`: no required unsupported sections and no pending professional-judgment reviews.

Every result has `coverageAssessment: "not-assessed"`. These states describe assembly workflow only; none establishes that all disclosures required by a selected framework, regulator or industry pack have been identified or satisfied.

## Required invariants

- The selected column index must resolve within the supplied projection; mapping-set identity/version and common entity/book/basis/currency/stage provenance are derived from that same projection.
- Each note metadata record in the selected projection column must appear exactly once in the assembly input; each included note has one or more sections.
- Note IDs, section IDs and measurement IDs are unique within the assembly.
- Note and section statement-line references resolve to the selected column; section references must also remain within the parent note's declared line/policy scope.
- Every external fact, calculated measurement and professional-judgment section retains its source/evidence reference.
- Professional-judgment review actor and timestamp are supplied together or omitted together.
- Required unsupported items remain visible and make the assembly `incomplete`; optional unsupported items remain visible without silently becoming supported.
- Inputs are bounded and validated before a snapshot is returned. Plain data is cloned/frozen; MajikMoney instances are cloned using the public MajikMoney API and frozen separately.
- No implicit framework interpretation, applicability/eligibility resolution, content invention, schedule calculation, audit opinion, filing, submission or persistence is added.

## Non-goals

This slice does not implement a framework/industry disclosure catalogue, determine required notes, prove disclosure completeness, calculate depreciation/inventory/lease/tax/financial-instrument schedules, write journal entries, create an audit workflow, render PDF/XBRL/spreadsheet files, file or submit reports, or provide storage adapters.

## Public API target

- `DisclosureAssemblyInput` (complete projection plus selected column index), `DisclosureAssembly`, `DisclosureNoteInput`, `DisclosureNote`
- `DisclosureSection` and its four discriminated variants
- `DisclosureMeasurement` and `DisclosureMeasurementValue`
- `createDisclosureAssembly(input)`
- `validateDisclosureAssemblyInput(input)`
- `DisclosureValidationError`
- Resource limits for note, section, measurement, text and source-reference counts

The module is exported through the root facade and the `@thezelijah/accounting-engine/notes-and-disclosures` package subpath only after the tests and documentation describe the implemented boundary.

## Verification

Focused Vitest coverage is required for assembly, all four section kinds, report-line/policy linking, source provenance, assembly state, duplicate/missing references, bounds, currency/sign correctness and detached immutable MajikMoney snapshots. Full `npm run check` and packed-consumer imports remain required before merge; if those commands cannot be executed in the working environment, the PR must state that limitation and remain draft.

# Wave B — Financial Reporting Foundation Design

## Objective

Close Wave B by combining the existing Phase 5 financial statement foundation with an explicit, versioned framework-selection layer. Every comparative report column must identify the selected accounting basis and framework profile/version, reporting period, application posture, and source evidence.

## Scope

1. Retain Phase 5's four-statement projections, comparative periods, explicit chart-version mappings, source-classified cash-flow movement inputs, note metadata, and reconciliation.
2. Add an immutable metadata-only framework profile contract and exact ID/version resolver.
3. Publish the initial Philippine profiles: Full PFRS Accounting Standards, PFRS for SMEs Third Edition, and PFRS for SEs.
4. Publish a separate global IFRS Accounting Standards reference profile.
5. Require source-backed eligibility attestations for PFRS for SMEs and PFRS for SEs.
6. Require an explicit early-application election for a reporting period beginning before the PFRS for SMEs Third Edition ordinary effective date.
7. Require source-backed standard-specific effective-date review for Full PFRS and global IFRS, where a single date for the whole profile would be misleading.
8. Make Financial Reporting require a resolved selection per reporting period and preserve its profile/basis versions in each comparative output column.
9. Synchronize the package export, API and installation docs, domain map, roadmap, checklist, and agent instructions.

## Effective-date semantics

All reporting ranges use inclusive-start/exclusive-end dates. For a profile with a single profile-level effective window, selection evaluates the reporting-period start. PFRS for SMEs Third Edition has the ordinary effective date 2027-01-01; early application is allowed only when the profile permits it and the caller records an explicit election.

Full PFRS and global IFRS are standard-specific. Their effective dates, local adoption, amendments, reliefs, and deferrals cannot be compressed into one profile-wide date. Selection therefore requires a caller-supplied source attestation that standard-specific effective dates were reviewed for the reporting period.

## Historical reproducibility

The resolver returns a detached, recursively frozen snapshot containing the selected profile record and a copy of the accounting-basis identity/version. Financial Reporting stores this selection in every comparative period column. Reports do not re-resolve against the current catalogue when read later. A future version is registered as a separate profile version; it does not mutate the existing object.

## Safety and scope boundary

The catalogue provides identity and selection metadata, not a standards rules engine. It does not determine entity eligibility, interpret recognition/measurement/presentation/disclosure requirements, calculate transition adjustments, create dual-book journals, or certify statutory reporting. Cooperative, public-sector, US GAAP, and regulator-specific profiles remain separate future modules. A professional review is required before any compliance or framework-coverage claim.

## Verification plan

- Test catalogue separation and profile identity.
- Test exact ID/version resolution and reject silent fallback.
- Test profile-window start boundaries and exclusive end behavior.
- Test explicit SME early application and missing/invalid elections.
- Test required eligibility and standard-date attestations.
- Test jurisdiction and accounting-basis-family mismatch.
- Test immutable historical profile and basis snapshots.
- Test Financial Reporting rejects a selection that does not match its accounting context, jurisdiction, or reporting-period dates.
- Run focused tests, full Vitest, typecheck, build, and packed-consumer import checks on the final PR head.

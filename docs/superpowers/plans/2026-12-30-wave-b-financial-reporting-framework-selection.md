# Wave B — Financial Reporting Foundation Implementation Plan

## Implementation checklist

- [x] Add framework-profile identity, family, adoption status, effective-date model, source provenance, and selection snapshot types.
- [x] Add profile and selection validation with explicit resource bounds.
- [x] Add immutable profile creation and exact profile ID/version resolution.
- [x] Add initial Philippine PFRS, SME Third Edition, SE, and global IFRS metadata catalogue records.
- [x] Add early-application, eligibility-attestation, standard-date-attestation, jurisdiction, and basis-family checks.
- [x] Integrate framework selection into each Financial Reporting period input and output column.
- [x] Remove the prior freeform framework label from the mapping set in favor of typed, versioned selection.
- [x] Add tests for effective dates, attestations, exact version resolution, jurisdiction, and historical immutability.
- [x] Add framework-support package exports and public documentation.
- [x] Synchronize roadmap, checklist, masterplan, domain map, architecture decisions, README, and AGENTS guidance.
- [ ] Run focused tests and full Vitest on the final PR head.
- [ ] Run npm run check on the final PR head and retain typecheck/test/build output.
- [ ] Verify packed root, financial-reporting, and framework-support imports.
- [ ] Record independent accounting-professional review of source register, effective-date posture, eligibility process, and sample reporting outputs.

## Deferred work

This phase does not implement standards interpretation, recognition/measurement/presentation/disclosure rules, transition adjustment calculations, automatic cross-framework conversion, dual-book journal generation, cooperative or government framework packs, US GAAP, or regulator overlays. Those require separate, bounded packs and reviewed accounting cases.

## Release gate

Do not describe the initial catalogue as PFRS/IFRS compliant or treat merge status as package verification. The Wave B exit condition requires output basis/profile/version metadata, tested effective-date posture, and immutable historical selection snapshots; release and professional review gates remain open until evidence is recorded.

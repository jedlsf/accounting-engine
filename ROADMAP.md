# Accounting Engine Roadmap

> **Baseline:** `main` at `330391945c0a63ca02abd39dda53b079f9d0e950e2cfc5b80c86653a059f8c34` (2 January 2027; PR #46 merged the approved client/remote API design and implementation plan, not the production implementation).
>
> **Status convention:** “Implemented” means the scoped code is merged. It does not imply final-main test evidence, qualified professional approval, authoritative framework activation or production deployment certification.

This document is the strategic delivery overview. Use [CHECKLIST.md](CHECKLIST.md) for actionable tasks and evidence records; use [MASTERPLAN.md](MASTERPLAN.md) for long-term product scope and architectural ownership.

## Milestone and wave status

| Wave / milestones | Scope | Implementation status | Remaining boundary |
|---|---|---|---|
| A — 0–4 | Foundations, chart of accounts, journals, posting, General Ledger, Trial Balance, periods and close | **Implemented** | Final-main verification and real-provider evidence |
| B — 5–6 | Financial accounting, four mapped statements, comparatives and framework profile selection | **Implemented** | Framework profiles are metadata; qualified presentation review remains |
| C — 7–9 | AR/AP, cash/bank, fixed assets, inventory, revenue/expense schedules, management/cost/project actuals | **Implemented** | Operational source integrations, additional fixtures and domain review |
| D — 10–13 | FX, leases, intercompany, consolidation, fund, government, tax-evidence and specialized-industry domains | **Bounded implementations merged; scope remains partial** | Wave K final-main verification/review; nonprofit/cooperative/sector treatments; authoritative public-sector behavior; financial instruments deferred |
| E — 14 | Notes and Disclosures, Audit Support, Accounting Actuals, MIS, Reconciliation, snapshots and report artifacts | **Implemented foundation** | Authoritative disclosure catalogues, external connectors, provider conformance and professional review |
| F — 15 | Jurisdiction hierarchy, versioned packs, authority sources, applicability and conformance contracts | **Implemented foundation** | Source revalidation, professionally reviewed executable rules and country/sector coverage |
| G–H — 16 | BaseAdapter and SQLite, IndexedDB and PostgreSQL providers | **Provider implementations merged** | Real-runtime, independent-connection, recovery and deployment evidence |
| I | Unified domain layout, `/domains`, `/utils`, `/client` and persistence entrypoints | **Implemented** | Final package consumer verification |
| Client API extension plan (PR #46) | Namespaced `AccountingEngineClient` services and transport-neutral, endpoint-specific remote API extensions | **Design and implementation plan approved; source implementation pending** | Implement the approved plan, tests, compatibility and packed exports; no concrete service integrations or remote provider are claimed |
| J | Verification harness, fail-closed local provider test guards, browser runner and packed-consumer verification | **Harness implemented** | Maintainer-run matrix and evidence recording |
| K | FX and lease lifecycles, intercompany reconciliation, nested consolidation, NCI and eliminations | **Implementation merged** | Final-main lifecycle/adversarial tests and qualified PAS/PFRS/IFRS review |
| L | Philippine authority-source governance and 2027 framework metadata | **Implementation merged** | Sources remain revalidation-required; applicability rules, schedules and qualified review are not activated |
| M | PDF/XLSX/CSV baseline renderers, report storage/readback contracts, SHA-256 verification, source capture lineage and Accounting Actuals export | **Implementation merged** | Provider execution, independent reader checks, production storage evidence and downstream consumer bridge |

## Current workstream priorities

### Wave N — final verification, documentation and release readiness

This remains the next repository milestone. A local `npm run check` has now passed, but the supplied output did not capture the tested commit SHA or Node.js/npm versions and did not show `npm ci`; it is preliminary evidence rather than completion of the pinned main-branch/runtime matrix.

1. Re-run `npm ci` and `npm run check` on the exact main commit, recording its SHA, Node.js/npm versions and complete output; the initial local run is recorded in the verification matrix but is not pinned to a commit/runtime.
2. Verify supported Node.js 22.12.x, 24.x and 26.x configurations.
3. The supplied standard run passed 306 tests with 11 skipped and exercised Wave K–M coverage; execute the environment-gated SQLite/PostgreSQL/browser suites separately and do not count skipped suites as passing.
4. The packed verifier passed all eight declared package entrypoints; still perform a separate clean external consumer installation and smoke test.
5. Reconcile support statements, API documentation, changelog and examples with the shipped code.
6. Decide the initial public package version, publish, install from the registry and run consumer smoke tests.

Wave N remains open. The initial standard package gate and eight-entrypoint packed verification have local passing evidence; exact-main/runtime, real-provider, browser, professional-review and publication gates remain outstanding.

### Provider assurance

- Execute SQLite native independent-connection and multi-process tests.
- Execute PostgreSQL server/pool tests, including a separate restore database.
- Execute Chromium IndexedDB tests with separate contexts and a dedicated worker; add other browsers only when they become supported targets.
- Test crash/restart, restore, quota/eviction, failover and deployment recovery for the intended provider environment.
- Keep provider capability declarations conservative until the corresponding guarantees have evidence.

### Framework and professional activation

- Revalidate bundled Philippine authority records against official instruments, amendments, adoption/effective dates, transition rules, entity class and scope.
- Create exact-version executable applicability rules and disclosure/schedule catalogues only after source-owner and qualified professional review.
- Keep Full PFRS, PFRS for SMEs, PFRS for SEs, IPSAS/PAG/COA, CDA, SEC, BSP, Insurance Commission and BIR recordkeeping scopes distinct.
- Record professional review for enabled accounting treatments and reporting requirements.

### Specialist scope

- Verify Wave K FX, lease, intercompany and consolidation lifecycle behavior.
- Review fund restriction/release/transfer semantics and government accounting boundaries.
- Add nonprofit/cooperative workflows and industry-specific treatments only when authoritative sources, bounded requirements, test fixtures and qualified reviewers are available.
- Financial-instrument accounting remains deferred until separately scoped. Tax calculations, returns and filing remain Tax Engine/authorized-process responsibilities.

### Reporting and ecosystem integrations

- Validate baseline PDF/XLSX output with independent readers; add accessibility, typography and regulator templates only for selected use cases.
- Execute reporting snapshot conformance against each first-party persistence provider.
- Implement and test actual artifact-store providers with authorization, tenant isolation, retention, legal-hold, encryption and recovery evidence.
- Add source-specific connectors only when required; the SDK currently exposes contracts rather than bundled cloud/bank/regulator connectors.
- Implement the Accounting Actuals import bridge in Budget Engine or application composition, never as an Accounting Engine dependency.

## Scope boundaries

Accounting Engine remains an accounting SDK. Database/network/UI infrastructure, authentication, authorization, tenancy, physical storage, operational retention, monitoring, deployment and recovery are supplied by applications/providers. Budgeting, commitments, forecasts and budget-versus-actual belong to Budget Engine. Tax law, tax computation, returns and filing belong to Tax Engine or an authorized process.

See [CHECKLIST.md](CHECKLIST.md) for acceptance gates and [docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md](docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md) for the manual evidence protocol.

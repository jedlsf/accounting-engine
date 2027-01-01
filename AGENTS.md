# Repository Instructions for Coding Agents

## Project purpose

Accounting Engine is an independently installable TypeScript SDK for accounting records, accounting workflows, accounting controls, and accounting reporting. It is part of the Majikah Finance Engine ecosystem and must remain usable without the integrated suite.

## Governing architecture

- QuantiFi calculates. Reuse its public formula and numerical APIs whenever the semantics match.
- MajikMoney represents all currency-bearing runtime values. Do not define another money class, money interface, currency arithmetic abstraction, or implicit conversion mechanism.
- Accounting Engine owns accounting records, journal and posting invariants, ledgers, subledgers that are within its scope, accounting-period workflows, accounting policy application, and accounting reporting projections.
- Accounting Foundations owns immutable fiscal-period date definitions. Accounting Periods and Close owns separate operational period controls, cutoffs, adjustment permissions, close checklists/evidence/approvals, and reopen events.
- Accounting framework packs are versioned policy/reporting extensions. Do not hardcode a jurisdiction or framework as a universal default.
- Applications and adapters compose the engine. Core logic must not require a database, network, UI, message broker, cloud provider, or web framework.
- Peer finance engines integrate through documented public contracts and ports. Never import their source internals or query their databases directly.

## Mandatory source organization

All accounting core implementation must live under src/core.

The only root public facades are:
- src/index.ts
- src/accounting-engine.ts

Keep src/index.ts deliberately small. Use src/accounting-engine.ts as the curated accounting-engine facade. Add public exports only through intentional barrels and the package export map.

Wave I target organization:

~~~text
src/core/
  common/       # shared kernel
  domains/      # independent accounting domains + domains/index.ts
  persistence/  # provider-neutral repositories and first-party providers
  utils/        # developer-experience helpers + utils/index.ts
  engine/       # AccountingEngineClient + contract + engine/index.ts
~~~

The current `main` source tree remains pre-migration until the Wave I implementation PR physically moves domain folders. Do not create a parallel domain tree or describe planned package paths as shipped before that change merges. In the implementation PR, move existing domain folders history-preservingly into `src/core/domains/`; keep `common` and `persistence` outside it. Expose implemented domain barrels through `./domains`, DX helpers through `./utils`, and `AccountingEngineClient` through `./client`. Preserve root named exports and existing persistence/provider entrypoints; remove individual domain package subpaths without deprecated aliases.

Domains own their accounting behavior and may depend on `common`, QuantiFi, and MajikMoney, but must not import `engine`, `persistence`, or `utils`. `utils` may compose common/domain APIs but is never a domain dependency. `engine` is the high-level application composition layer and must not be imported by domains. Keep dependencies acyclic and never import through the package root from inside core.

Planned folders may be README-only only when a roadmap or explicit user request calls for the full directory map. They must state that no runtime API exists and must not contain fake types, placeholder methods, or public exports. Do not create empty directories. Each implemented domain must have its own README.md describing ownership, public surface, non-goals, related domains, and agent-selection guidance.

DRY rules: inventory before extracting; share only behavior with identical semantics; keep accounting-specific validation/rules domain-owned; prefer pure deterministic functions for validation, normalization, mapping, inspection, and migrations; pass clocks, identifiers, persistence, and external integrations explicitly. Utilities must delegate to domain factories/validators, parse `unknown` safely, require explicit migration versions, and never mutate persisted/posted accounting history.

## Dependency policy

Runtime dependencies:
- @thezelijah/majik-money
- @thezelijah/quanti-fi

Do not add a dependency on MajikProduct, MajikService, MajikSubscription, Tax Engine, Costing Engine, Payroll Engine, Budget Engine, or another peer engine to the core package merely to simplify an integration. Use engine-owned ports and first-party optional adapters shipped inside this repository/package. Do not create separate official first-party adapter repositories or npm packages by default. Consumer-owned custom adapters may remain external.

Never:
- introduce circular dependencies;
- deep-import QuantiFi or MajikMoney internals;
- duplicate QuantiFi formulas when an existing public API has matching semantics;
- use native JavaScript number arithmetic for posted monetary amounts;
- implicitly convert currencies or select exchange rates;
- mutate finalized postings;
- treat a quote, estimate, catalogue definition, or forecast as an actual transaction;
- infer tax law, accounting framework, eligibility, or recognition policy from locale alone.

## One-way peer-engine dependency rules

- Budget Engine depends on Accounting Engine; the direction must remain `Budget Engine -> Accounting Engine`.
- Accounting Engine exposes processed, compatible, provenance-preserving posted actuals and accounting context through its own public APIs.
- Do not import Budget Engine packages/types, add Budget Engine as a dependency, accept a Budget Engine class/function/callback, invoke budget workflows, or host a Budget Engine plugin in Accounting Engine.
- Budget Engine owns budget records, versions, approvals, transfers, commitments, forecasts, scenarios, execution controls and budget-versus-actual calculations.
- A bridge that composes both engines belongs in Budget Engine or a separate application/integration package and must not reverse the package dependency.
- Accounting actuals include committed posted facts only and must declare book/entity/basis/period/as-of/stage/currency/account/dimension scope and source/reversal lineage. Draft or unposted entries are not actuals.

## Accounting integrity

- Journal submission, approval, and posting must enforce balanced debit/credit totals within the defined book and currency rules. Functional-currency-only posting is the Phase 2 scope; foreign-currency processing requires explicit later-phase policy.
- Production journal adapters must atomically persist every posting batch and enforce unique ledger-book/idempotency-key semantics.
- Committed journals are authoritative accounting history. General Ledger postings are immutable, append-only, rebuildable projections derived from those journals.
- A General Ledger projection batch must be idempotent by source journal batch; a reused batch identity with different payload is a conflict.
- A whole-book rebuild may replace only the derived General Ledger read model. It must never rewrite journal history and must use source-history/projection revisions to detect concurrent writes.
- Posted journal and General Ledger history is append-only. Corrections use explicit reversals or adjustment journals; no generic update/delete operation is allowed.
- Operational period controls are separate, versioned snapshots keyed by book and immutable foundation period; never mutate fiscal period dates to represent close state.
- When a period control is registered, the persistence adapter must enforce status, cutoff, and referenced authorization/checklist inside the same atomic journal commit that writes posted journals and reversal snapshots. Application preflight alone is insufficient.
- Soft close permits only approved, journal-scoped adjusting/reversal entries or approved-checklist closing journals. Hard close blocks every new posting. Reopen requires a reason and external source authorization. Unregistered periods preserve legacy behavior without a close guarantee.
- Financial statement presentation must use explicit chart-version account mappings and an explicit positive side; never infer line presentation from account type, normal balance, or account name.
- Structured disclosure sections must be classified as calculated schedules, externally supplied facts, professional judgments or unsupported items; preserve exact report, policy, line and source/evidence links. An assembly workflow status is not a framework-completeness or audit-assurance determination.
- Full financial statements must reject account-filtered and dimension-filtered Trial Balances. Dimension-grouped Trial Balance rows can be aggregated back to account scope.
- Cash-flow statements require positive caller-supplied movements with direction, activity classification, and source reference. Trial Balance account balances alone do not reconstruct cash-flow categories.
- Recognition/measurement policies are caller-supplied references. Store source, scope, approval, and effective dates; do not interpret the framework or calculate accounting treatment.
- Subledger control balances use an explicit signed convention (debit positive, credit negative) and reconcile against complete General Ledger history with matching book/entity/basis/control account/currency/as-of scope. Variances are returned exactly; never post an automatic correction.
- Subledger source snapshots preserve source system, source record/version, source event, payload fingerprint, capture timestamp, actor, and optional correlation ID.
- A subledger posting link must identify the exact committed journal, line, posting batch, source request fingerprint, and accounting context. A schedule or source record alone is not evidence of a posted accounting effect.
- Receivable/payable allocations must be positive, same-currency, bounded by the outstanding item, and idempotent by an explicit key. Conflicting replays fail.
- Asset, inventory, revenue, and expense schedules accept explicit caller-calculated amounts and selected policy versions. Do not select valuation/recognition methods or generate journals implicitly.
- Management, cost, and project actuals must be derived from posted GL lines using explicit account classifications, positive-side conventions, dates, and dimensions. Preserve source journal/line/batch identities and fingerprints in every output.
- Comparative financial statements must use the same entity, book, basis, functional currency, and Trial Balance stage; chart versions may differ only with explicit account mappings for each version.
- Every postable chart account must be mapped or explicitly excluded with a reason before it can be omitted from a generated statement.
- Every state-changing command must have explicit actor, source, timestamp, accounting date, idempotency, and audit semantics where applicable.
- Distinguish transaction date, effective date, accounting date, document date, and processing timestamp.
- Support explicit entity, ledger book, accounting period, functional currency, transaction currency, and reporting currency contexts.
- Preserve source identity and provenance for imported instructions.
- Calculations and reports must be reproducible from captured inputs, policy/framework versions, and source references.
- Define transaction and posting limits; reject unsafe or unbounded inputs.

## Persistence adapter rules

- Persistence is provider-neutral. Core code depends only on public adapter contracts. First-party provider adapters belong in this repository/package as opt-in subpaths; consumer-owned custom providers may remain external.
- `createAccountingStore()` creates a fresh, instance-scoped in-memory adapter when no adapter is supplied. Never use a module-level singleton or shared global storage map.
- Use accounting-specific repository semantics: `createDraft`, `appendSnapshot`, `get`, `query`, `commitBatch`, `appendBatch`, and explicit `replaceProjection` for derived read-model rebuilds.
- Do not add generic `put`, `update`, or `delete` operations for posted journals or General Ledger postings.
- Journal lifecycle writes use optimistic expected-version checks. Posting and reversal updates commit atomically.
- General Ledger projection writes are idempotent by source journal posting batch and must reject conflicting payloads.
- Query pages are bounded, deterministic, and cursor-based. Cursors bind to filter and collection generation; stale cursors must fail rather than silently skip or duplicate results.
- A custom adapter must implement the complete atomicity, concurrency, immutability, revision, and replay contract; interface conformance alone does not prove its database transaction behavior.
- Optional first-party provider SDKs must be isolated behind optional peer dependencies and opt-in subpaths; the package root must not eagerly import them.
- The in-memory adapter is ephemeral and intended for tests, prototypes, and short-lived workflows. It is not durable production persistence.

## Frameworks and jurisdiction packs

Read docs/architecture/FRAMEWORK_SUPPORT.md and docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md before implementing framework behavior.

Framework requirements:
- Framework identity, edition, version, authority, source references, effective dates, transition provisions, and supported scope must be explicit.\n- Framework Support resolves only exact profile IDs/versions; never fall back to a latest version or infer a profile from locale.\n- Initial Wave B profiles are metadata-only. Their existence must not be represented as standards interpretation, entity eligibility determination, statutory-report completeness, or compliance evidence.\n- Each Financial Reporting period must carry a resolved immutable Framework Support selection; output columns preserve the selected profile and accounting-basis versions.
- Do not assume that IFRS and locally adopted PFRS have identical effective dates, endorsement status, reliefs, or regulatory treatment.
- Keep accounting frameworks distinct from regulatory reporting overlays and recordkeeping requirements.
- Never hardcode entity-size thresholds or eligibility classifications without a current, authoritative, effective-dated source.
- The Philippine profiles must account for PFRS Accounting Standards, PFRS for SMEs, PFRS for SEs, the amended cooperative framework, and public-sector IPSAS with Philippine Application Guidance.
- BSP, Insurance Commission, SEC, COA, CDA, and BIR requirements belong in separately versioned reporting or compliance adapters where applicable.
- Do not ship or reproduce copyrighted standards text. Store source metadata and original implementation guidance; link to authorized standard-setter/regulator sources.

## Wave D implementation guardrails

- Treat `src/core/specialized-accounting/foundations.ts` as in-progress prototype code until its imports, referenced types, tests, module barrel, core exports, package subpaths and packed consumer all agree.
- Foreign-currency rates must be explicit, source-backed and versioned. Distinguish transaction, functional and presentation currency; never fetch/select a rate implicitly or treat a rational quote helper as a full PAS 21 implementation.
- Lease schedules accept caller-valued assumptions. Do not infer lease identification, discount rates, renewal options, modification treatment or compliance with PFRS 16/IFRS 16.
- Tax accounting may record externally computed results only. Tax Engine/authorized professionals own tax-law interpretation, classification, rates, assessment computation, return preparation and filing.
- Intercompany source facts and group hierarchy belong to the authoritative corporate/group system. Consolidation adjustments must be a separate, reversible layer and must never mutate subsidiary journals or GL history.
- Each framework/overlay record must preserve issuing authority, instrument/version, dates, jurisdiction, entity/industry/taxpayer scope, supersession, official source URL, review date, supported output and limitations. Exact historical versions must be retained; no latest-version fallback.
- Keep CDA/COA frameworks, SEC adoption, BSP prudential reporting, IC reportorial schedules, and BIR books/ORUS/e-invoice/PTI rules separate. A catalogue record or export does not imply filing, portal submission, registration, accreditation, acceptance or compliance.
- Do not claim industry coverage from an aggregation of caller-supplied amounts. Every sector needs its own supported calculation scope, source authority, tests and qualified reviewer.
- Do not publish or document a Wave D function in API_REFERENCE until it is exported through a valid barrel and passes the package consumer check.

## Domain routing

Use docs/architecture/ACCOUNTING_DOMAIN_MAP.md as the initial domain index and docs/architecture/IMPLEMENTATION_ROADMAP.md for sequencing.

| Problem or workflow | Start with |
|---|---|
| Account structure and chart validation | Accounting Foundations and Chart of Accounts |
| Journal drafting, review, approval, balancing, posting, and reversal | Journal Accounting |
| Posted account activity, ledger balances, and projection recovery | General Ledger |
| Unadjusted, adjusted, post-closing, or dimension-filtered trial balance | Trial Balance |
| Provider selection, journal storage, ledger projection storage, or store construction | Persistence adapter / Accounting Store |
| Period open/soft-close/hard-close, cutoffs, close checklist/evidence/approvals, reopen, recurring occurrence generation | Accounting Periods and Close |
| Period adjustment authorization, late-entry provenance, adjusting/reversal journal creation and posting | Accounting Periods and Close + Journal Accounting |
| Immutable fiscal-period dates and accounting context | Accounting Foundations |
| Recognition/measurement policy references and effective-date resolution | Financial Accounting |\n| Framework profile identity, exact version resolution, jurisdiction/date posture, eligibility or standard-date evidence | Framework Support |
| Statement of financial position, income statement, cash-flow statement, changes in equity, comparative columns, notes, and reconciliation | Financial Reporting + Trial Balance + explicit mappings |
| Concrete PFRS/IFRS/US GAAP/IPSAS presentation or disclosure rules | Selected implemented Framework Pack; never infer from generic mapping metadata |
| Cost center, profit center, variance, responsibility reporting | Management Accounting |
| Budget actuals consumed by Budget Engine | Accounting Engine public actuals/read APIs; Budget Engine owns the downstream adapter and all budget calculations |
| Structured notes and disclosure assembly | Notes and Disclosures module; framework-pack applicability and required-disclosure coverage remain unassessed |
| Audit evidence, unified reconciliation and MIS reports | Reporting and Assurance architecture; inspect implemented Audit Support/MIS modules and the still-planned unified Reconciliation work |
| Enterprise cost pools, allocation drivers, detailed cost model | Costing Engine through a documented integration port |
| Tax law, rate selection, taxable classification, tax assessment | Independent Tax Engine; Accounting Engine records resulting accounting effects |
| Customer and supplier balance control | Accounts Receivable / Accounts Payable subledgers |
| Subledger control-account reconciliation, signed balance conventions, and shared journal provenance | Shared Subledger Accounting + General Ledger |
| Customer receivable open items, receipt allocations, aging, and control balances | Accounts Receivable |
| Supplier payable open items, payment allocations, aging, and control balances | Accounts Payable |
| Bank statement import and exact candidate matching | Cash and Bank Accounting + General Ledger |
| Prepaid/accrual schedules and expense recognition evidence | Expense Accounting + Journal Accounting |
| Deferred-revenue schedules and recognition evidence | Revenue Recognition + Financial Accounting + Journal Accounting |
| Inventory valuation snapshots and issue/COGS journal evidence | Inventory Accounting + Cost Accounting |
| Depreciation schedule inputs and posted recognition links | Fixed Asset Accounting + QuantiFi |
| Ledger-derived center, cost, and project actuals with source lineage | Management Accounting / Cost Accounting / Project Accounting |
| Asset register and depreciation postings | Fixed Asset Accounting, reusing QuantiFi calculations |
| Inventory valuation postings and COGS | Inventory Accounting; detailed cost methods may integrate with Costing Engine |
| Cash ledger and bank reconciliation | Cash and Bank Accounting |
| Functional currency and exchange differences | Foreign Currency Accounting |
| Group elimination and consolidated statements | Intercompany and Consolidation Accounting |
| Philippine PFRS/SME/SE/Cooperative/Government reporting | Framework Support and Philippine Framework Packs |
| BIR records or regulator schedules | Regulatory reporting / records adapters, not the general-ledger core |

## Reporting, assurance and data ownership

- Financial Reporting owns mapped statement projections; Notes and Disclosures, Audit Support and bounded MIS Reporting composition are implemented/exported foundations. Unified Reconciliation remains planned.
- Notes assembly is not a full disclosure generator. Cash-flow statement projection requires explicit source-classified movements. MIS composition preserves external operational and planning series but does not adapt or calculate them; management/cost/project actual views are not a complete budget or forecast engine.
- A report generated or reconciled by Accounting Engine is not an independent auditor opinion. Preserve external auditor evidence and sign-off; never self-certify an output as audited.
- Distinguish accounting frameworks from local adoption, regulatory, prudential, recordkeeping and reporting/export overlays.
- Jurisdiction applicability must be explicit, hierarchical, effective-dated and source-backed; do not infer it from a single country field, locale, currency or registered address.
- Expand persistence contracts deliberately for each supported aggregate. Document current repositories separately from future targets; interface conformance does not prove durable transaction guarantees.
- Every report/actuals result must retain complete source scope, posting lineage, policy/framework versions, currency, period/stage, completeness and reconciliation status.

## TypeScript and quality

- Preserve strict TypeScript. Do not introduce explicit or inferred any.
- Keep exactOptionalPropertyTypes and noUncheckedIndexedAccess enabled.
- Use ESM import specifiers with .js extensions in TypeScript source.
- Use Vitest for all unit and integration tests.
- Add tests before implementing behavior and verify the failing case before the implementation.
- Public classes, interfaces, types, enums, functions, and methods require useful JSDoc.
- Recurring schedule generation returns bounded date/key descriptors only; it never creates or posts journal facts. Recognition/measurement choices and accrual/deferral amounts must be explicit caller inputs.
- Public fields with non-obvious meaning require property-level JSDoc.
- Document currency, units, dates, assumptions, framework versions, rounding behavior, limits, and failure cases.
- Keep functions deterministic and side-effect boundaries explicit.
- Avoid mutable global calculation configuration.
- Use focused modules and curated public barrels.

## Documentation and package discipline

- Update the relevant domain README and API_REFERENCE.md when public APIs change.
- Update framework documentation whenever a profile, rule source, or effective date changes.
- Add runnable examples only for APIs that actually exist.
- Do not document planned capabilities as implemented.
- Do not add empty folders, speculative adapters, placeholder runtime APIs, or unsupported compliance claims. README-only planned domain scaffolds are allowed when explicitly requested and must remain unexported until implementation.
- Keep root facades stable and update package exports intentionally. Optional adapter modules use explicit opt-in subpaths and are not re-exported from the root if doing so would eagerly load an optional SDK.
- Run npm run check before proposing a merge.

## Master planning documents

Use the root planning documents together; they serve different purposes:
- `MASTERPLAN.md`: long-term product scope, accounting ownership, framework goals, and non-negotiable principles.
- `ROADMAP.md`: strategic milestone and delivery-wave overview.
- `CHECKLIST.md`: actionable domain, framework, testing, documentation, and release acceptance gates.
- `docs/architecture/IMPLEMENTATION_ROADMAP.md`: detailed technical phase deliverables and exit criteria.

Keep these documents aligned. Do not duplicate the detailed implementation roadmap into the strategic roadmap, and do not mark planned capabilities complete without implementation and verification evidence.


## Wave G persistence adapter framework

- Extend `BaseAdapter` for all new provider-specific Accounting Engine persistence adapters. `AbstractAccountingPersistenceAdapter` is retained only as a deprecated compatibility base.
- A provider adapter must implement the accounting-aware `JournalRepository`, `GeneralLedgerRepository`, and `AccountingPeriodRepository` contracts. Do not replace posting, reversal, optimistic-version, ledger-projection, or period-close semantics with generic CRUD.
- A provider may reuse `BaseSnapshotRepository` for Wave E/F snapshots by implementing `PersistenceSnapshotStorageDriver`. Its `transaction` operation must make read/latest/insert atomic under concurrent writes across the provider's actual deployment boundary.
- Keep `BaseAdapter` capability declarations separate from conformance evidence. Setting `durable`, `atomicTransactions`, or `crossProcessConcurrency` to true is not proof that the provider meets the contract.
- Keep connection strings, credentials, provider SDK clients and secret material out of adapter descriptors, health-check metadata, errors, and logs. Keep optional vendor SDKs isolated from the package root and required dependencies.
- Durable provider migrations must be ordered, versioned, checksummed, serialized across concurrent instances, and safely retryable. Backup/restore must verify a consistent snapshot and payload checksum before making recovered data available.
- The in-memory provider is an isolated reference implementation, never durable or cross-process storage. Do not claim IndexedDB, SQLite, PostgreSQL, Supabase, AWS, GCP, Firebase, MongoDB or other provider support until concrete repositories and provider-specific conformance evidence are shipped.


## Wave H durable persistence providers

- Implement first-party IndexedDB, SQLite, and PostgreSQL providers under `src/core/persistence/providers/`; use explicit opt-in package subpaths. Do not eagerly import provider SDKs from the package root or generic `/persistence` entrypoint.
- Every first-party provider extends `BaseAdapter` and implements the accounting-specific Journal, General Ledger, and Period repositories. Reuse Wave E/F `BaseSnapshotRepository` only with a driver whose transaction is atomic across independent provider instances.
- Preserve atomicity for the full journal commit, including all posted journals and reversal-original snapshots, and enforce period gates in that same transaction. Do not replace accounting semantics with generic CRUD or application-side preflight checks.
- Enforce book-scoped idempotency, immutable snapshot sequencing, optimistic versions, ledger source uniqueness, projection revisions, and stable cursor generations with provider-native constraints and transactions.
- Persist MajikMoney values losslessly using exact currency and minor-unit representations; never convert accounting amounts to JavaScript floating-point numbers.
- Keep dependencies optional, configuration typed, secrets private, queries parameterized, resource limits bounded, and error/health output sanitized.
- Migrations must be ordered, versioned, checksummed, serialized across concurrent instances, and safely retryable. Backups must represent a consistent provider snapshot and restore only after payload checksum and schema validation.
- Run a shared provider conformance suite against real provider instances, not only mocks or the in-memory adapter. Test independent connections, failure injection, retries, conflicts, restart recovery, migration concurrency, backup, and restore.
- Do not advertise a provider or set capability declarations to true until the implementation and provider-specific conformance evidence support those claims. Supabase, AWS, GCP, Firebase, MongoDB, and other consumer integrations remain custom `BaseAdapter` implementations unless concrete modules are separately delivered and tested.

# Architecture Decisions

This file records the decisions that govern the Accounting Engine architecture. Changes require an explicit review and an update to affected docs and tests.

## ADR-001 — Independent Accounting Engine package

**Decision:** Accounting is an independent, installable TypeScript package named @thezelijah/accounting-engine.

**Reason:** Accounting domain logic must be reusable outside the integrated Majikah suite and independently versioned.

## ADR-002 — QuantiFi and MajikMoney are direct foundations

**Decision:** The package depends directly on @thezelijah/quanti-fi and @thezelijah/majik-money.

**Reason:** QuantiFi owns reusable mathematical/financial calculations; MajikMoney owns currency-bearing value representation and currency-safe arithmetic.

**Constraint:** Do not duplicate matching QuantiFi calculations or create another money abstraction.

## ADR-003 — All accounting core lives under src/core

**Decision:** All core domain logic, accounting use cases, core contracts, policies, and ports live under src/core. The public facades are src/index.ts and src/accounting-engine.ts.

**Reason:** A clear repository convention makes accounting behavior discoverable and enforces core ownership.

## ADR-004 — Broad accounting scope, phased delivery

**Decision:** The long-term package covers financial, management, and specialized accounting, while implementation begins with general-ledger foundations.

**Reason:** The product scope is comprehensive but the first implementation slice must establish reliable posting and ledger invariants before subledgers and specialist reporting.

## ADR-005 — Global framework registry with Philippine-first profile planning

**Decision:** Frameworks are independently versioned and effective-dated. Philippine profiles are first-class alongside an extensible global architecture.

**Reason:** Local adoption dates, standard editions, regulatory reliefs, and entity applicability can differ. A single hardcoded framework would not be safe or reusable.

## ADR-006 — Frameworks and regulator overlays remain distinct

**Decision:** PFRS, PFRS for SMEs, PFRS for SEs, cooperative reporting frameworks, and IPSAS/PAG are framework families or profiles. BSP FRP, Insurance Commission reporting, SEC requirements, COA formats, and BIR books-of-accounts requirements are modeled as separate overlays/adapters.

**Reason:** These requirements have different authorities and purposes. Combining them as interchangeable GAAP profiles would misrepresent the compliance model.

## ADR-007 — Tax and Costing remain sibling engines

**Decision:** Accounting may maintain tax accounting balances and cost reporting, but tax calculation and enterprise cost-model ownership remain separate.

**Reason:** This preserves ecosystem boundaries and avoids conflicting sources of policy and formula logic.

## ADR-008 — Append-only posted ledger history

**Decision:** Posted journals are not mutated or deleted. Corrections use explicit reversals and adjustment journals.

**Reason:** Accounting history must remain traceable, auditable, and reproducible.

## ADR-009 — No infrastructure requirements in the core

**Decision:** No database, network, UI, cloud, provider, or message broker is mandatory in the core package.

**Reason:** Standalone use, storage portability, testing, and future deployment flexibility.

## ADR-010 — Standards provenance and copyright controls

**Decision:** Framework profiles store version/source metadata and original implementation logic. They do not bundle full copyrighted standards text.

**Reason:** Maintain source traceability and respect licensing while preserving the ability to explain implemented scope.

## ADR-011 — Framework eligibility is explicit

**Decision:** The engine does not infer framework eligibility from locale or stale thresholds. A caller or separately reviewed applicability service supplies the selected framework context.

**Reason:** Regulatory classification depends on current rules and entity facts and can change over time.


## ADR-012 — First implementation slice is Foundations and Chart of Accounts

**Decision:** Phase 1 implements only Accounting Foundations and Chart of Accounts runtime contracts. Later accounting domains receive README-only planned module scaffolds until their roadmap phases begin.

**Reason:** Every accounting workflow needs explicit entity/book/basis/calendar/period/account context, while journal posting, ledger projections, subledgers, and framework rules have separate invariants and should not be represented by speculative placeholder APIs.

## ADR-013 — Date-only accounting boundaries reuse QuantiFi

**Decision:** Accounting date values use QuantiFi's public `DateOnly`, `parseDateOnly`, and `compareDateOnly` APIs. Period and effective-date ranges use inclusive-start/exclusive-end boundaries.

**Reason:** QuantiFi already provides timezone-independent date-only validation and comparison. A shared half-open convention avoids ambiguous period-end membership and duplicate date arithmetic.

## ADR-014 — Currency identity reuses MajikMoney registry

**Decision:** Functional currency is represented as a code using MajikMoney's public `CurrencyDefinition["code"]` contract and is validated against `CURRENCIES`. This milestone does not introduce a second money abstraction or monetary arithmetic.

**Reason:** A ledger-book currency setting is an identifier, while actual currency-bearing values in future posting workflows must be MajikMoney instances.

## ADR-015 — Definition factories return detached immutable snapshots

**Decision:** Phase 1 definition factories validate input, deep-clone plain data, and recursively freeze returned snapshots. Read-only ports define adapter-facing resolution without prescribing persistence.

**Reason:** Versioned accounting context and chart definitions should not change through accidental caller mutation, while storage, concurrency, and idempotent writes remain application-adapter concerns.


## ADR-016 — Journal posting amounts use MajikMoney

**Decision:** Journal lines carry positive MajikMoney amounts with a separate debit/credit side. Debit and credit totals are accumulated with MajikMoney and compared in exact minor units. Phase 2 supports only the ledger book's functional currency.

**Reason:** Accounting postings must not lose precision through native JavaScript number arithmetic. Foreign-currency conversion and rate selection require separate explicit policy and are deferred to the foreign-currency phase.

## ADR-017 — Journal workflow snapshots are immutable and append-only

**Decision:** Every journal transition returns a detached, frozen snapshot with an incremented version and an appended lifecycle event. Posted journal content is not edited; reversal creates a separate journal and links the original only after the reversal is posted.

**Reason:** Review history, posted accounting content, and corrections must remain reproducible and traceable.

## ADR-018 — Posting idempotency is an atomic adapter contract

**Decision:** The core prepares posted snapshots and a deterministic request fingerprint, while JournalPostingPort requires adapter-level uniqueness on the ledger-book/idempotency-key pair and atomic all-or-nothing persistence. Identical requests replay the original result; a reused key with a different fingerprint is a conflict.

**Reason:** Durable idempotency cannot be guaranteed by a database-independent pure core without ownership of the adapter's transaction and uniqueness boundary.


## ADR-019 — General Ledger is a rebuildable projection of journal history

**Decision:** Committed journal batches remain the authoritative accounting history. General Ledger postings are immutable, append-only projections created one-for-one from committed journal lines. A full-book rebuild may replace only the derived ledger projection, using the latest journal snapshot per journal ID and source-history/projection revision checks.

**Reason:** Separating source journals from derived ledger read models permits safe retries, reconciliation, and recovery without creating a competing source of truth or rewriting posted journal history.

## ADR-020 — Provider-neutral accounting persistence with an isolated memory default

**Decision:** Accounting Engine defines provider-neutral journal and General Ledger repository contracts. `createAccountingStore()` creates a fresh, instance-scoped in-memory adapter when no adapter is supplied. First-party durable provider adapters are maintained in this repository/package as opt-in subpaths by default; consumer-owned custom adapters may be implemented externally. One store uses one composite adapter; cross-provider distributed transactions are not promised.

**Reason:** Consumers can select storage without coupling accounting logic to one database SDK or requiring provider dependencies. In-memory storage gives tests and ephemeral workflows a zero-configuration implementation while making its process-local lifetime explicit.

## ADR-021 — Persistence operations preserve posted accounting immutability

**Decision:** Persistence uses accounting-specific operations such as `createDraft`, `appendSnapshot`, `commitBatch`, `appendBatch`, and explicit `replaceProjection`. Generic `put`, `update`, or `delete` operations are not exposed for posted journals or individual General Ledger postings. Journal posting/reversal writes are atomic; ledger projection append is idempotent by source journal batch.

**Reason:** Generic mutable CRUD semantics are unsafe for posted accounting facts. Corrections belong in new journals and reversals; only derived read models can be replaced through an explicit, revision-protected rebuild.

## ADR-022 — Accounting repository pages use generation-bound cursors

**Decision:** Journal and General Ledger query interfaces use bounded, deterministic pagination with opaque cursors bound to the original filters and collection generation. A cursor used after the collection changes or with different filters is rejected.

**Reason:** A cursor tied only to a sort key can silently skip or duplicate rows while writes occur between pages. Generation-bound cursors make snapshot invalidation explicit.

## ADR-023 — Trial Balance stages and opening balances are explicit projections

**Decision:** Unadjusted Trial Balance excludes adjusting and closing journals; adjusted Trial Balance adds adjusting journals; post-closing Trial Balance adds only actual posted closing journals. Opening balances derive from all posted activity strictly before the selected period start. Reversals inherit the effective classification of their original journal. The engine never synthesizes a closing journal.

**Reason:** Trial Balance is a deterministic view of posted history rather than a posting workflow. Explicit stage and period rules avoid silently applying closing entries, treating reversals as ordinary journals, or seeding balances outside auditable journal history.

## ADR-024 — Operational period control is separate from fiscal-period definition

**Decision:** Accounting Foundations remains the source of truth for immutable fiscal period dates. Accounting Periods and Close stores a separate, versioned operational control keyed by book and period, with explicit open/soft-closed/closed state, cutoff policy, and append-only lifecycle events.

**Reason:** A fiscal calendar definition and the operational permission to post are different concepts. Keeping them separate avoids rewriting period boundaries to represent workflow state and lets close/reopen history remain auditable.

## ADR-025 — Period posting policy is enforced inside atomic persistence

**Decision:** The journal persistence adapter must validate the current period control and any referenced adjustment authorization or close checklist inside the same atomic operation that commits posted journals and reversal snapshots. Soft-close and cutoff exceptions require explicit journal-scoped authorization; hard close rejects every new posting. Unregistered periods retain the legacy behavior without implying close protection.

**Reason:** Checking period status only in application code before persistence is vulnerable to a race with a concurrent close. Enforcing the rule at the commit boundary makes the posting decision consistent with the snapshot that is actually written.

## ADR-026 — Recurring journal generation does not create or post accounting facts

**Decision:** Recurring schedule definitions reference an application-owned journal template and generate bounded, deterministic occurrence descriptors with explicit calendar and month-end rules. Journal creation, review, approval, and posting remain explicit workflows.

**Reason:** A recurrence schedule describes when an accounting instruction may be needed; it does not supply source transactions, recognition decisions, or authorization to create posted facts.

## ADR-027 — Accounting policies are explicit effective-dated references

**Decision:** Financial Accounting stores recognition and measurement policy references scoped to entity, book, accounting basis, subject, and kind. Policy approval and supersession are explicit immutable events. Resolution requires an exact effective match; no policy is inferred from jurisdiction, framework label, or account type.

**Reason:** Policy source, effective date, approval, and accounting scope must be traceable without claiming that a generic reference is itself a framework interpretation or measurement calculation.

## ADR-028 — Financial statement presentation is explicit and chart-versioned

**Decision:** Financial Reporting uses explicit chart-version account mappings, amount basis, positive side, statement hierarchy, and explicit exclusions. Full-statement projection rejects Trial Balances that have been account- or dimension-filtered. It retains Trial Balance/account mapping lineage and reports reconciliation results without changing amounts.

**Reason:** Account type and normal balance do not uniquely determine external statement presentation, contra-account treatment, or disclosure classification. Mapping must be a deliberate, versioned input.

## ADR-029 — Cash-flow statements require source-classified cash movements

**Decision:** The cash-flow statement consumes caller-supplied operating/investing/financing movements with direction, positive MajikMoney amounts, and source references. Opening and closing cash balances come from explicit Trial Balance account mappings; reconciliation compares opening cash plus net movements with closing cash.

**Reason:** Trial Balance totals alone cannot reconstruct the nature or classification of cash receipts and payments. The engine must not fabricate cash-flow categories or imply that an incomplete cash-flow statement is complete.

## ADR-030 — Framework profile selection is explicit, versioned, and metadata-only until reviewed

**Decision:** Framework Support stores immutable profile metadata and resolves only an exact profile identifier/version for a caller-supplied accounting basis, entity jurisdiction, and reporting-period range. The initial catalogue distinguishes locally adopted Philippine PFRS profiles from the global IFRS reference. Early application and entity eligibility require explicit evidence where applicable; standard-specific adoption dates require source-backed review. The registry does not infer eligibility or interpret standards.

**Reason:** PFRS and IFRS can differ by adoption timing, local modifications, reliefs, and jurisdictional scope. A metadata resolver provides traceable selection without pretending to automate accounting judgement or compliance.

## ADR-031 — Every comparative reporting column snapshots its selected framework and basis versions

**Decision:** Each Financial Reporting period input must include a resolved framework selection. Each output column retains the immutable profile metadata/version and accounting-basis identity/version together with the reporting-period dates and application posture. The legacy optional freeform framework label on the mapping set is removed in favor of this typed selection.

**Reason:** A report should remain reproducible when a profile or accounting-basis register adds a later version. Each comparative period may have its own historical selection; a mutable registry lookup at report-display time must not rewrite the original report basis.


## ADR-032 — Shared subledger reconciliation uses signed minor-unit control balances

**Decision:** Subledger control balances use debit-positive and credit-negative signed minor-unit integer strings. A shared reconciler compares an explicit book/entity/basis/control-account/currency/as-of tuple against complete General Ledger history and returns exact GL-minus-subledger variance with journal-line lineage.

**Reason:** Each subledger needs a consistent, deterministic way to reconcile its accounting-side aggregate without owning or rewriting General Ledger records. Explicit scope and opening history prevent false matches caused by partial queries.

## ADR-033 — Subledger source and posting provenance are first-class contracts

**Decision:** Subledger source snapshots retain source system/type/identifier/version, record version, event ID, source fingerprint, capture timestamp, actor, and optional correlation ID. A posted journal link retains journal, line, batch, source request fingerprint, accounting context, date, amount, side, actor, and timestamp.

**Reason:** An accounting balance must be explainable back to the authoritative operational source and the committed journal line. A schedule or source document alone is not evidence of a posted accounting effect.

## ADR-034 — Subledger schedules accept caller-selected methods and amounts

**Decision:** Asset depreciation, inventory valuation/issue costing, revenue recognition, and prepaid/accrual expense schedules accept explicit policy references and caller-supplied planned amounts. Validation may enforce bounds, totals, currencies, chronology, and posted journal links, but it does not choose accounting treatment or generate journals.

**Reason:** Recognition and measurement choices depend on framework, source facts, contracts, and professional judgement. Keeping these inputs explicit avoids implying standards interpretation or duplicating QuantiFi/Costing Engine ownership.

## ADR-035 — Management, cost, and project actuals are ledger-derived and provenance-preserving

**Decision:** Management, cost, and project views use only posted General Ledger lines within explicit book/entity/basis/period/dimension/account mappings. Account categories and positive sides are caller-supplied. Every included amount retains source journal, line, posting batch, accounting date, side, signed minor-unit value, and source fingerprint.

**Reason:** Internal performance views must be reproducible from actual ledger facts. Explicit mappings prevent silent account semantics, and retained lineage enables drill-through, reconciliation, and audit support.


## ADR-046 — Specialized accounting policies are exact-version and effective-dated

**Decision:** Specialized accounting workflows use explicit policy IDs/versions, authority/source references, jurisdiction, scope and half-open effective dates. No latest-version fallback or implicit framework selection is permitted.

**Reason:** Recognition, measurement and statutory applicability differ by jurisdiction, effective date and entity facts. An explicit immutable policy snapshot allows historical reproduction without claiming standards interpretation.

## ADR-047 — Foreign-currency rates and rounding are caller-selected evidence

**Decision:** FX conversion accepts an explicit source/target quote represented as a rational ratio of minor units, quote date/type, source provenance and rounding mode. Remeasurement records preserve the quote and explicit P&L/OCI classification.

**Reason:** Rate sources, rate choice, exchangeability and rounding depend on the applicable policy and facts. The accounting core must not silently choose a rate or introduce floating-point monetary arithmetic.

## ADR-048 — Advanced accounting measurements remain explicit caller inputs

**Decision:** Lease, financial-instrument and tax modules capture caller-valued amounts/schedules or external model results, exact policy/source references and matching posted journal links. They do not select accounting treatment, calculate present value/ECL/tax, or interpret standards.

**Reason:** Those decisions rely on legal terms, source facts, valuation models, tax legislation and qualified professional judgement. Capturing results preserves accounting provenance while keeping peer calculation engines independent.

## ADR-049 — Consolidation components must be pre-adjusted and eliminations journal-backed

**Decision:** Consolidation scopes explicitly identify parent/component entities, books, bases, ownership, methods and effective windows. Component balances must carry an assertion that the caller applied the selected method/ownership treatment and any required translation. Each elimination must match a committed journal link in the group book.

**Reason:** The SDK cannot determine control, ownership, consolidation method or translation from a balance alone. Requiring upstream method application and posted elimination evidence prevents unsupported group adjustments.

## ADR-036 — Specialized frameworks and regulatory overlays are distinct metadata registers

**Decision:** Specialized framework records and regulator/recordkeeping overlays use separate catalogues and explicit source date models. Issue/publication, effective, early-application, source-as-of, deadline and commencement dates are distinct. Current entries remain metadata-only.

**Reason:** Framework authority and regulator obligations serve different purposes; combining them would misstate the accounting basis. Metadata records do not establish entity applicability, legal effectivity, compliance, filing, approval or accreditation.

## ADR-037 — Specialist sector records and reporting manifests preserve external evidence

**Decision:** Fund, nonprofit, cooperative, government and sector-specific records capture explicitly classified external source data, versioned policy and posted journal evidence. Reporting manifests bind output fingerprints to period, jurisdiction, framework/overlay IDs, policy and source references.

**Reason:** The accounting SDK must retain an auditable bridge from specialized source facts to booked effects and generated artefacts without taking ownership of external legal, actuarial, donor, budget, operational or regulator decisions.


## ADR-038 — Budget Engine depends on Accounting Engine in one direction

**Decision:** Budget Engine depends on Accounting Engine and consumes its public posted-actual and accounting-context APIs. Accounting Engine must not import Budget Engine, declare it as a dependency, accept a Budget Engine class/function/callback, invoke budget workflows or host a Budget Engine adapter/plugin. Any bridge belongs in Budget Engine or the consuming application.

**Reason:** Accounting Engine is the authoritative owner of posted accounting facts; Budget Engine owns budgets, versions, approvals, commitments, forecasts and budget-versus-actual calculations. One-way consumption keeps actuals reusable and avoids circular coupling.

## ADR-039 — Jurisdiction applicability is hierarchical, multi-valued and effective-dated

**Decision:** Jurisdiction is not represented solely by a single country code on a legal entity. The target registry supports hierarchical global/supranational, country, subnational, territorial and local scopes, and multiple explicit effective-dated jurisdiction relationships for entities, establishments, transactions, assets, tax events and reporting artifacts.

**Reason:** Legal registration, transaction tax, property, regulatory supervision and reporting jurisdiction may differ. Explicit source-backed scope is safer than inferring applicability from address, currency or locale.

## ADR-040 — Audit support and audited assurance are separate states

**Decision:** Accounting Engine may prepare reproducible financial statements, audit schedules, evidence registers and external auditor references. It must not characterize its own report as independently audited without external auditor opinion/sign-off evidence.

**Reason:** Internal approval, reconciliation and evidence completeness do not constitute an independent audit opinion or certification.

## ADR-041 — Accounting actuals are a stable downstream read model

**Decision:** The target Accounting Actuals contract exposes only committed posted accounting facts with explicit entity/book/basis/period/stage/account/chart/dimension/currency scope, journal/reversal/source lineage, completeness and reconciliation metadata. Draft and unposted journals are excluded; incomplete queries cannot masquerade as complete snapshots.

**Reason:** Budget Engine and other consumers need consistent, reproducible actuals without direct database access or hidden account/date assumptions.

## ADR-042 — Persistence expansion follows supported aggregate ownership

**Decision:** The current persistence contract must be described accurately as journal, General Ledger and period-control repositories. Future persistence expansion is accepted domain by domain to cover supported foundations, charts, policies/framework selections, subledgers, cash/bank records, asset/inventory/recognition schedules, reconciliations, disclosure/audit artifacts and report records. Authoritative records remain immutable; derived read models have explicit rebuild semantics.

**Reason:** A producer factory or in-memory object is not a complete persistent workflow. Provider-neutral contracts should cover every supported aggregate without implying that durable transaction guarantees are supplied by the core.

## ADR-043 — Structured disclosure assembly preserves evidence without claiming framework completeness

**Decision:** Notes and Disclosures is a separate public module that consumes one Financial Reporting projection column and assembles caller-supplied calculated schedules, external facts, professional judgments and unsupported items. It preserves the exact mapping-set, period, framework/basis, statement-line, policy, note and source/evidence snapshots. Its workflow states report only assembly/review readiness; framework/industry disclosure coverage is always marked not assessed until an authoritative, versioned and professionally reviewed applicability catalogue exists.

**Reason:** Disclosure content has distinct provenance, preparation and review semantics from statement projection. A separate domain keeps those responsibilities bounded while making unsupported requirements visible. Current framework metadata cannot establish mandatory disclosures, statutory completeness or audit assurance.

**Constraint:** Do not calculate schedules, invent content, infer applicable disclosures, certify completeness, issue audit opinions, or render/file reports from this module. Financial Reporting does not depend on Notes and Disclosures; the new module consumes its public report contracts.

## ADR-044 — Jurisdiction and pack selection use exact effective-dated versions

**Decision:** Jurisdiction definitions, subject relationships, and accounting-pack manifests are immutable and effective-dated. Parent references and pack scopes identify exact jurisdiction versions. Pack selection requires an exact pack ID/version, API contract version, caller-resolved jurisdiction ancestry, entity class, and reporting period; it never infers legal applicability or selects the latest version. Framework adoption, regulatory/prudential, recordkeeping, industry, and reporting/export packs remain distinct metadata kinds.

**Reason:** Jurisdiction applicability is multi-valued and can change over time. Explicit scope and exact historical versions make reports reproducible without inferring accounting or legal policy from locale, currency, address, or entity form.

## ADR-045 — Accounting Actuals must prove journal-to-ledger completeness

**Decision:** The Accounting Actuals reader captures explicit context, chart, as-of date, and Trial Balance stage. It pages complete journal and General Ledger histories under stable revisions, rebuilds the expected projection from authoritative posted journal snapshots, and compares each persisted ledger line before returning a complete snapshot. The result contains posted actuals and lineage only; budgets, forecasts, and peer-engine callbacks remain outside Accounting Engine.

**Reason:** A downstream consumer must not mistake partial or stale projections for posted actuals. Verifying complete source history and projection identity at read time provides a reproducible provider-neutral contract without introducing a Budget Engine dependency or claiming durable-provider guarantees.


## ADR-050 — First-party adapters ship inside the Accounting Engine package

**Decision:** First-party persistence, source-system, reporting/export, and other Accounting Engine adapters are implemented in this repository and shipped as opt-in subpaths of `@thezelijah/accounting-engine`. They are not split into separate official adapter repositories or npm packages by default. Domain-owned adapters live with their owning domain; cross-domain integrations and persistence providers use focused in-package modules. Optional third-party SDKs are isolated behind optional peer dependencies and must not be eagerly loaded by the package root. Consumer-owned custom adapters remain supported through public ports.

**Reason:** Keeping first-party adapters in this repository and package reduces release fragmentation and keeps adapter behavior versioned with the contracts it implements, while explicit subpaths preserve modular installation and avoid forcing optional provider/source SDKs on core consumers.

**Constraints:**
- Never add an optional SDK as a mandatory dependency solely for an adapter.
- The package root must remain importable without optional SDKs.
- Add each adapter subpath only when the adapter, tests, documentation, compatibility range, and failure behavior are complete.
- Do not reverse peer-engine ownership. In particular, the Budget Engine consumer adapter belongs in Budget Engine or application composition, not Accounting Engine.


## ADR-051 — Wave E reconciliation consumes verified actuals and uses explicit source matching

**Decision:** Unified Reconciliation compares caller-normalized, versioned source snapshots against an `AccountingActualsSnapshot` produced by `readAccountingActuals`. The actuals snapshot must be complete, reconciled, and scope-identical (entity, book, basis, period, date range, as-of date, and functional currency). Line-level matches are created only from caller-supplied identical matching references and are accepted only when account, currency, signed minor-unit amount, and accounting date are equal. All ambiguities, missing counterparts and value mismatches remain explicit exceptions.

**Reason:** A reconciliation workflow must not accept a caller-set flag as proof that ledger history is complete, infer matches from narrative/amount/date alone, or conceal differences by automatically adjusting balances.

**Constraints:**
- No fuzzy matching, automatic tolerance, hidden currency conversion, source mutation, forced balance, or generated adjustment journal.
- Source revisions/fingerprints and both actuals revisions remain in the result.
- Reconciliation status is a comparison result, not proof of external source authenticity/completeness.
- Any future matching suggestion remains non-authoritative until explicitly accepted and recorded by the caller.

## ADR-052 — Disclosure coverage is assessed against a caller-maintained exact-version requirement set

**Decision:** Notes and Disclosures may assess an assembly against a requirement set that explicitly binds framework profile/version, accounting basis/version, jurisdiction, entity class, effective-date window, authority source/version, catalogue revision, reviewer evidence, exact note identifiers and required section kinds. The assessment is a separate immutable result; the assembly's own coverage status remains `not-assessed`.

**Reason:** A completeness result is meaningful only against a defined and reviewable universe of requirements. The SDK should make missing/unsupported requirements visible without pretending that metadata selection alone is legal interpretation.

**Constraints:**
- The requirement-set owner remains responsible for source research, currentness, applicability, completeness, amendments, and qualified review.
- The SDK does not authenticate authority, infer entity eligibility, interpret accounting standards, or certify legal/regulatory compliance.
- An assessment marked complete means only that all mandatory requirements in the exact supplied set passed.


## ADR-053 — Pack applicability requires exact authority evidence and separately reviewed decisions

**Decision:** Wave F stores authority/instrument records as exact ID/version snapshots with official-host URL constraints, explicit source date posture, instrument-specific key dates, amendment/supersession relationships, currentness assertions, reviewer evidence, and limitations. Applicability rule sets bind one exact pack ID/version, jurisdiction ID/version, entity class and effective window to declared typed facts and bounded predicates. A definitive `applicable` or `not-applicable` result requires a professionally-reviewed rule-set record, exact cited authority versions marked `reviewed-current` and in scope, verified facts covering the reporting period, non-conflicting matching rules, and an approved case-specific decision review.

**Reason:** A jurisdiction or pack manifest is selection metadata, not proof that an instrument applies to an entity or period. Authority publication dates, effective dates, source-as-of dates and transition dates have different meanings; collapsing them or inferring eligibility from address, currency, locale or legal-form labels would create unsupported compliance conclusions.

**Constraints:**
- The SDK does not fetch or authenticate official URLs, determine legal applicability, curate an exhaustive legal catalogue, interpret standards, or confer professional qualifications.
- Bundled Philippine source records remain `revalidation-required`, and the 17 bundled pack blueprints remain `metadata-only`. No Philippine executable rule set is claimed as professionally approved.
- Missing, unverified, undeclared, out-of-window or mismatched facts; stale or out-of-scope sources; conflicting rules; and missing/rejected case review fail closed.
- Conformance assessments compare observations supplied by an external runner. Passing is limited to the exact declared fixture set and is not regulator accreditation or proof of complete standards coverage.

## ADR-054 — Wave F evidence snapshots extend the optional persistence boundary

**Decision:** `AccountingPersistenceAdapter.jurisdictionPacks` is optional and `AccountingStore.jurisdictionPacks` is always exposed. The default is an isolated process-local in-memory repository set for jurisdiction registry snapshots, pack manifests, authority-source registries, applicability rule sets/assessments, and conformance suites/assessments. The repositories reuse Wave E immutable versioned-snapshot semantics.

**Reason:** Source registries, rule sets, assessments and fixture observations are versioned evidence aggregates, but they have distinct lifecycle ownership from journal posting and the General Ledger. They must remain available through a provider-neutral boundary without pretending that an in-memory fallback is durable.

**Constraints:**
- Custom providers may implement `jurisdictionPacks`; omitting it creates an in-memory fallback that is not persisted in the custom database.
- Durable transactionality, concurrent append/replay, uniqueness, tenant isolation, migration, backup and recovery must be demonstrated against the actual provider in Wave G.
- The Accounting Actuals consumer contract documents the downstream mapping and acceptance boundary. Any Budget Engine bridge is implemented in Budget Engine or consuming-application composition, never inside Accounting Engine.


## ADR-055 — Configurable BaseAdapter and transactional provider drivers

**Decision:** New persistence providers extend `BaseAdapter`, which supplies safe adapter identity/configuration, declared capability metadata, lifecycle/health hooks, and optional migration/backup/restore hooks. Accounting-specific Journal, General Ledger and Period repositories remain provider implementations. Wave E/F immutable evidence snapshots may reuse `BaseSnapshotRepository` over a provider's `PersistenceSnapshotStorageDriver`, whose transaction boundary encloses read/latest/insert operations.

**Reason:** Provider authors should share configuration, lifecycle, snapshot validation, immutable versioning and replay behavior without forcing unrelated storage products into one generic CRUD abstraction. Posted accounting history, reversals, period-close enforcement, ledger projections and rebuilds need accounting-specific transactional semantics.

**Constraints:**
- `AbstractAccountingPersistenceAdapter` remains as a deprecated compatibility subclass; new providers use `BaseAdapter`.
- Declared capabilities do not constitute conformance evidence. Providers must prove transactionality, multi-instance concurrency, replay/conflict, isolation, migrations, backup, restore and recovery against their actual implementation.
- `InMemoryAdapter` is a reference adapter for tests and short-lived processes only. It is not durable or cross-process.
- Provider-specific IndexedDB, SQLite, PostgreSQL, Supabase, AWS, GCP, Firebase and MongoDB implementations are not supported until complete repositories and provider-specific tests are shipped.
- Vendor credentials and SDK clients remain private to the provider adapter. Optional SDKs must not enter mandatory dependencies or be loaded by the package root.

## ADR-056 — Tax evidence and industry measurement are bounded public domains; financial instruments are deferred

**Decision:** Move the externally assessed tax-result recorder into a dedicated `tax-accounting` module and the caller-valued, source-linked industry measurement aggregator into a dedicated `specialized-industry-accounting` module. Each module owns its contracts, validators/factories, typed errors, JSDoc, README, focused/adversarial tests, root export and package subpath. Keep the shared `specialized-accounting` directory limited to metadata-only framework/regulatory catalogues and report-artifact manifest evidence helpers. Explicitly defer financial-instrument accounting from the supported package scope until a separate scope proposal has authoritative classification/measurement, fair-value, ECL, derecognition and hedge-accounting sources, representative conformance fixtures, and qualified review.

**Reason:** Domain ownership should be explicit even when a module intentionally offers only a narrow evidence boundary. Tax calculations and tax-law decisions belong to Tax Engine or an authorized tax owner; sector valuation and accounting policy belong to authoritative specialist sources and qualified reviewers. Publishing a thin, caller-valued aggregation helper must not imply sector treatment or a complete financial-instrument accounting implementation.

**Constraints:**
- Tax Accounting records externally determined result facts and validates already-posted journal evidence only. It does not calculate tax, classify tax positions, determine legal applicability, generate journals, prepare returns or file.
- Specialized Industry Accounting validates and groups caller-valued monetary facts only. It does not implement recognition, measurement, valuation, actuarial, prudential, impairment, regulatory-capital or disclosure rules for any industry.
- Financial instruments are not a supported accounting domain and must not be advertised as implemented or compliant.
- Qualified source-owner and professional review remain separate from software validation and merge status.


## ADR-057 — Fund release and transfer workflows require explicit source attestations and posted evidence

**Decision:** Extend the Fund Accounting public domain with three bounded workflows: (1) equal-and-opposite inter-fund transfers backed by two already-posted fund-control movements, (2) restriction releases into an unrestricted fund using caller-supplied effective-dated terms, declared conditions, source-linked condition evidence and distinct approver attestations, and (3) exact reconciliation of a date-pinned fund projection against a caller-verified, fundId-scoped and normalized General Ledger control balance.

**Reason:** The fund definition and balance projection foundation did not establish how a restricted balance could be released, how a transfer should appear across fund-level records, or how an aggregate should be compared with its General Ledger control account. These workflows need explicit evidence and must preserve source-system and posting ownership.

**Constraints:**
- The SDK does not interpret donor, grant, statutory or board terms; callers supply their meaning, effective window, required conditions and minimum approval count.
- Condition satisfaction and approvals are caller attestations. The SDK checks structure, provenance, effective dates, policy-version binding and requester/approver separation; it does not authenticate identities or determine legal/contractual satisfaction.
- Transfers and releases require exact already-posted journal-link evidence for both fund movements. The SDK never generates or posts journals and never mutates source fund or General Ledger records.
- A generic transfer cannot move a restricted fund directly into an unrestricted fund. The explicit release workflow is required and the destination must be unrestricted.
- General Ledger reconciliation consumes a caller-verified, revision-pinned snapshot. The caller must scope the source snapshot to the exact fund or fund dimension, normalize the control account's natural side to a positive fund-equivalent amount, and provide the revision/provenance. A variance is returned, never auto-adjusted.
- Software validation does not replace qualified fund-accounting review, source-owner verification, authorization, internal controls or jurisdiction-specific accounting requirements.


## ADR-058 — Unified domain, utilities, and application-client entrypoints

**Status:** Implemented and merged in PR #40.

**Decision:** Adopt Approach A for the SDK architecture simplification. Physically group accounting domain folders under `src/core/domains/` and publish them through one `./domains` barrel. Keep `common` and `persistence` outside the domain directory. Add `src/core/utils/index.ts` and `./utils` for higher-level developer-experience helpers that delegate to authoritative domain APIs. Add `src/core/engine/` with an `AccountingEngineClient` implementing `AccountingEngineClientContract`, exported through `./client`. Preserve the package root facade and existing persistence/provider entrypoints. Remove individual domain package subpaths without deprecated forwarding aliases.

**Reason:** A single domain entrypoint simplifies discovery and package consumption while physically separating accounting capabilities from shared infrastructure, utility composition, and application lifecycle orchestration. Domains remain independently consumable and must not depend on the application client.

**Constraints:**
- Existing domain behavior, public root named exports, tests, READMEs, accounting invariants, persistence repositories/providers, and source lineage must be preserved.
- `common` is the lowest-level shared kernel. Domains may depend on common, QuantiFi, and MajikMoney, but not on engine, persistence, or utils. Persistence uses common/domain contracts. Utils compose common/domain APIs. Engine composes lower layers. The root facade composes public barrels. No cycles or imports through the package root from core.
- Strict TypeScript, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, bounded inputs, and ESM `.js` relative imports remain mandatory.
- Repeated cross-domain primitives are shared under core only when their semantics are identical. Domain-specific accounting rules remain domain-owned. Pure validation/normalization/transformation/inspection helpers should be deterministic and side-effect-free where practical.
- Utilities delegate to domain factories/validators, accept `unknown` at parse boundaries, require explicit source and target versions for migrations, and never mutate persisted records or posted accounting history.
- `AccountingEngineClient.init()` is asynchronous, uses existing `AccountingStore` and `AccountingPersistenceAdapter` contracts, has explicit adapter lifecycle ownership, exposes immutable observable state, and disposes idempotently. Domains remain usable without the client.
- Tax configuration is an external evidence/integration boundary only. No tax calculation, rate selection, legal interpretation, return preparation, or filing is added.
- No UI framework dependency or framework-specific hook is added. Planned paths are not current public exports until the implementation PR lands.
- The clean package export consolidation is intentionally breaking for consumers importing individual domain subpaths. The migration path is the unified `./domains` entrypoint; no deprecated aliases ship.

**Implementation references:** [Wave I design](../superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md), [domain/export plan](../superpowers/plans/2027-01-01-accounting-domain-export-consolidation.md), [utilities plan](../superpowers/plans/2027-01-01-accounting-sdk-utilities.md), and [client plan](../superpowers/plans/2027-01-01-accounting-engine-client.md).


## ADR-059 — Report delivery verifies the stored artifact bytes

**Decision:** Wave M renders a bounded `ReportDocument` through explicit renderer contracts, computes SHA-256 and byte length from the actual output bytes, and verifies the same values against bytes read back from the caller-supplied artifact store before returning a verified artifact manifest.

**Reason:** A digest of a manifest or source-history fingerprint does not prove that the stored file bytes match the rendered output.

**Boundary:** The storage provider owns physical bytes, immutable object versions, access enforcement, retention, encryption and recovery. The SDK's provider contract and conformance helpers are not independent security, durability or legal-retention certification.

## ADR-060 — Accounting Actuals export is versioned and downstream-neutral

**Decision:** Accounting Actuals exposes a versioned JSON-safe consumer envelope that preserves complete reconciled scope, exact minor-unit strings, posting/reversal/dimension lineage and source/projection revisions. Budget Engine imports and interprets this contract from the downstream side.

**Reason:** Consumers need stable, lossless actuals transport without weakening the one-way package dependency.

**Boundary:** Account/dimension mapping, idempotent import, unmapped exceptions, budgets, commitments, forecasts and budget-versus-actual calculations remain in Budget Engine or consuming-application composition. Accounting Engine has no Budget Engine dependency or runtime integration hook.

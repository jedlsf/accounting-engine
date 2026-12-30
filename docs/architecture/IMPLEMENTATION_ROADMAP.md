# Accounting Engine Implementation Roadmap

> Status: Phase 0 architecture foundation is merged. Phase 1 implementation is present in the current implementation PR; runtime verification and consumer-package verification remain pending. Later phases remain planned.

## Delivery principles

- Build a working vertical slice before expanding a domain.
- General Ledger Foundations are the first accounting implementation; broad accounting coverage is the long-term package scope.
- Keep Tax, Costing, Payroll, Budget, Financial Modeling, Cash & Runway, and KPI capabilities as independent peer engines.
- Reuse QuantiFi and MajikMoney.
- Deliver accounting-framework support as reviewed, versioned packs.
- Each phase includes domain documentation, JSDoc, unit tests, integration/contract tests where appropriate, and curated public exports.
- Do not claim a framework or regulator's compliance beyond the verified and professionally reviewed scope.

## Phase 0 — Repository and architecture foundation

Deliver:
- Package identity @thezelijah/accounting-engine.
- ESM and strict TypeScript configuration.
- Vitest setup and baseline package tests.
- Direct dependencies on MajikMoney and QuantiFi.
- Root public facades src/index.ts and src/accounting-engine.ts.
- Domain map, framework strategy, Philippine source register, architecture, agent guidance, and roadmap.
- Public export and dependency-direction conventions.

Exit criteria:
- Package typechecks and builds.
- Vitest runs the foundation tests.
- Root entrypoints work from a consumer import.
- Package identity and required dependencies are verified.
- No accounting functionality is claimed prematurely.

## Phase 1 — Accounting foundations and chart of accounts

> Implementation status: Code, domain documentation, public contracts, validation, factories, and unit tests have been added in the Phase 1 PR. Do not mark this phase complete until the full package check and consumer-install verification have run successfully.

Deliver:
- Legal-entity and ledger-book references.
- Accounting basis, functional currency, fiscal calendar, and period context.
- Account types, normal balances, account hierarchy, and posting controls.
- Versioned chart-of-accounts definitions and mapping references.
- Explicit source, actor, and audit metadata.
- Typed interfaces and stable validation errors for entity, basis, fiscal calendar, accounting period, dimension, ledger book, and resolved context.
- Immutable, detached factories for foundation definitions and context snapshots.
- Read-only adapter ports for foundations and chart resolution.
- Documented module scaffolds for planned later accounting domains, without placeholder runtime APIs.

Exit criteria:
- Invalid account structures are rejected.
- Books and account definitions are immutable/versioned where required.
- Currency and accounting context are explicit.
- Unit and contract tests cover account hierarchy and validation.

## Phase 2 — Journal accounting and double-entry posting

> Implementation status: Journal contracts, exact balance validation, lifecycle transitions, reversals, posting-batch preparation, and the atomic idempotent adapter port are included in the Phase 2 PR. Keep the phase open until package tests and consumer verification pass, and until a production adapter demonstrates the idempotency contract.

Deliver:
- Journal entry and journal line contracts.
- Debit/credit classification and balanced journal validation.
- Draft, submitted, approved, posted, rejected, and reversed lifecycle where applicable.
- Posting batches and idempotency keys.
- Source transaction references and posting audit metadata.
- Immutable lifecycle snapshots and append-only workflow history.
- Atomic posting-batch port with a ledger-book-scoped idempotency contract.
- Reversal journal creation with exact line-by-line references to the original.

Exit criteria:
- Unbalanced journals cannot post.
- Duplicate idempotency keys cannot create duplicate postings.
- A posted journal cannot be mutated or deleted.
- Cross-currency or cross-book balancing follows explicit book policy, never implicit conversion.

## Phase 3 — General ledger and trial balance

Deliver:
- Append-only ledger postings.
- Account activity and balance queries.
- Opening balances and carry-forward.
- Unadjusted, adjusted, and post-closing trial balances.
- Dimension and period filters.

Exit criteria:
- Ledger totals reconcile to posted journals.
- Trial balance debit and credit totals reconcile.
- Opening/closing boundaries are tested.
- Read models can be rebuilt from immutable posting history.

## Phase 4 — Accounting periods, adjustments, and close

Deliver:
- Period calendar and period status transitions.
- Cutoff controls and late-entry handling.
- Accruals, deferrals, recurring/adjusting journals, and reversals.
- Close checklist metadata, approvals, and evidence references.
- Reopen/close correction workflows subject to explicit authorization.

Exit criteria:
- Closed-period posting rules are explicit.
- Corrections preserve the original history.
- Close is repeatable, auditable, and testable.

## Phase 5 — Financial accounting and reporting foundation

Deliver:
- Accounting policy references for recognition and measurement.
- Statement of financial position, income statement, cash-flow statement, and changes in equity projections.
- Comparative periods and financial statement mapping contracts.
- Notes/disclosure metadata and source lineage.
- Framework-aware reporting interfaces.

Exit criteria:
- Reports reconcile to the selected books and trial balance.
- Classification and measurement choices are caller- or policy-supplied.
- Output includes reporting basis and framework edition metadata.

## Phase 6 — Initial global and Philippine framework packs

Deliver:
- Full PFRS Accounting Standards profile architecture and selected verified requirements.
- PFRS for SMEs versioned pack, including the Third Edition from January 1, 2027 and early application metadata.
- PFRS for SEs profile with explicit applicability inputs.
- IFRS/IAS reference profile with local adoption metadata.
- Framework transition and dual-basis reporting workflows.

Exit criteria:
- Edition selection is effective-dated.
- Framework differences cannot silently mutate a historical book.
- Supported requirements and exclusions are documented.
- Qualified professional review is recorded for released claims.

## Phase 7 — Receivables, payables, cash, and reconciliation

Deliver:
- Accounts receivable and payable accounting subledgers.
- Aging, allocation, control-account reconciliation, and write-off workflows.
- Cash books and bank statement import ports.
- Matching, reconciliation status, and exception workflows.

Exit criteria:
- Subledger totals reconcile to general ledger control accounts.
- Duplicate source documents and settlement events are idempotent.
- Bank provider connectivity remains an optional adapter.

## Phase 8 — Fixed assets, inventory, revenue, and expense accounting

Deliver:
- Fixed asset accounting register and depreciation postings.
- Inventory valuation, issue, adjustment, and COGS accounting.
- Deferred revenue and revenue recognition schedules.
- Prepaid expenses, accruals, expense allocation, and amortization.
- Reuse of QuantiFi accounting and cost-accounting calculations.

Exit criteria:
- Schedules reconcile to general ledger postings.
- Methods, periods, assumptions, and framework versions are explicit.
- External asset/inventory/contract systems remain source-of-truth for their operational data.

## Phase 9 — Management, cost, and project accounting

Deliver:
- Cost centers, profit centers, responsibility accounting, and segment dimensions.
- Cost classifications and accounting-side cost reporting.
- Standard/actual cost variance and COGS reporting.
- Project costs, project revenue, WIP, and project profitability.
- Optional Costing Engine public ports.

Exit criteria:
- Management views reconcile to the ledger where they use posted facts.
- Enterprise cost models remain in Costing Engine.
- Estimates and allocations preserve source/version provenance.

## Phase 10 — Foreign currency, lease, financial instruments, and tax accounting

Deliver:
- Foreign currency accounting and explicit exchange-difference workflows.
- Lease accounting schedules and postings under selected framework versions.
- Financial-instrument accounting extensions where supported.
- Current/deferred tax accounting balances and reconciliation.
- Tax Engine integration ports without embedding tax law in Accounting Engine.

Exit criteria:
- Currency/rate/date conventions are explicit.
- Tax computations are sourced from selected versioned tax rules outside this engine.
- Framework-specific treatment and limitations are documented.

## Phase 11 — Intercompany and consolidation accounting

Deliver:
- Intercompany accounts, confirmations, settlement matching, and elimination journals.
- Group hierarchy, consolidation scope, translation and adjustment entries.
- Consolidated reporting projections and non-controlling-interest accounting metadata.

Exit criteria:
- Consolidation scope and ownership inputs are explicit.
- Eliminations preserve source references.
- Consolidated reports can be reproduced.

## Phase 12 — Philippine specialized framework and regulator packs

Deliver:
- CDA amended cooperative financial reporting framework support.
- IPSAS with Philippine Application Guidance and applicable COA government accounting mappings.
- BSP Financial Reporting Package and Manual of Accounts adapter.
- Insurance Commission/PFRS 17 reporting extensions.
- BIR books-of-accounts and computerized accounting records/export adapter.

Exit criteria:
- Each pack has current official source references and effective dates.
- Each overlay is distinct from the accounting framework.
- Regulator formats and recordkeeping status are not overstated as certification or approval.

## Phase 13 — Specialized accounting and further global frameworks

Deliver:
- Fund, nonprofit, government, cooperative, and specialized industry extensions.
- Agriculture/biological asset, insurance, financial services, extractive, utility, and other bounded sector modules.
- US GAAP and other global/local framework packs as prioritized and researched.
- Additional language, localization, and report presentation support where justified.

Exit criteria:
- Each specialized module has an explicit owner and non-goals.
- Framework source and professional review evidence are retained.
- Global compatibility does not require country-specific branches of the general ledger.

## Phase 14 — Production hardening and ecosystem integration

Deliver:
- Contract and consumer-install verification.
- Package-tarball and public export checks.
- Persistence adapter examples and event/inbox/outbox ports where needed.
- Tenant, authorization, observability, retention, and data minimization guidance.
- Optional adapter packaging based on actual independent consumers.
- Integrated suite workflows without coupling the core package to suite infrastructure.

Exit criteria:
- Standalone installation remains supported.
- Domain contracts do not depend on database or transport internals.
- End-to-end workflows preserve idempotency, provenance, and framework versioning.
- Published claims accurately match tests and reviewed functionality.

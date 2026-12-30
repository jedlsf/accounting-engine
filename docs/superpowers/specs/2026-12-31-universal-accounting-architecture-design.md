# Universal Accounting Architecture and Reporting Completeness Design

> **Status:** Approved design direction for the Accounting Engine roadmap.
> **Scope:** Architecture and planning documentation only; this change does not implement new runtime APIs.
> **Date:** 2026-12-31

## Intent

Make `@thezelijah/accounting-engine` a genuinely independent, configurable and extensible accounting SDK that can support business workflows across countries, territories, entity types and industries without embedding every jurisdiction or operational system into the universal core.

The SDK must provide reliable accounting facts, reusable calculations and typed integration contracts. Jurisdiction-specific accounting treatments, regulatory requirements, external operational systems and persistence providers must attach through explicit, versioned extensions and adapters.

The Budget Engine is a downstream consumer of Accounting Engine, never an upstream dependency of it.

## Goals

1. Preserve an infrastructure-neutral accounting core that is independently installable and usable without the Majikah application suite.
2. Define a hierarchical, effective-dated jurisdiction model that can represent global/supranational, country, subnational, territorial and local authorities, plus multiple applicable jurisdictions for one entity or transaction.
3. Establish independently versioned framework, local-adoption, regulatory-overlay and specialist-industry pack boundaries.
4. Expand provider-neutral persistence design to cover every implemented accounting aggregate and derived read model, while keeping provider implementations external.
5. Define stable processed-accounting-data contracts that downstream engines can consume without scraping internal databases or importing private implementation details.
6. Complete reporting design for Trial Balance, Statement of Financial Position, Income Statement, Cash Flow Statement, Statement of Changes in Equity, notes/disclosures, audit support, management information and reconciliation.
7. Provide audit-ready evidence and reproducible reports without claiming independent audit assurance or regulatory acceptance.
8. Make MIS and management reporting composable with operational metrics from external systems.
9. Keep actual accounting facts distinct from budgets, commitments, forecasts, estimates and scenarios.
10. Define conformance, compatibility, verification and professional-review gates for future adapters and packs.

## Explicit Budget Engine dependency direction

The dependency is one-way:

`Budget Engine -> Accounting Engine`

- Accounting Engine owns posted journals, General Ledger facts, Trial Balance projections, accounting periods, chart and dimension context, accounting classifications, and source lineage.
- Accounting Engine exposes stable public queries/helpers and processed actuals suitable for budget calculations and reporting.
- Budget Engine owns budgets, budget versions, proposals, approvals, appropriations/authority where that is its defined scope, commitments, transfers, budget execution, forecasts and budget-versus-actual logic.
- Budget Engine may depend on and import Accounting Engine's public API. Accounting Engine must not depend on, import, call, register, or name Budget Engine types or runtime packages.
- No Budget Engine adapter, callback, class or function is accepted by Accounting Engine. An application may compose a Budget Engine instance/function with Accounting Engine data at its own composition boundary. If a dedicated bridge package is useful, it belongs on the Budget Engine side or in a separate integration package and must preserve the one-way package dependency.
- Accounting Engine must not store or mutate budget records, forecast inputs or budget approvals.
- Accounting Engine can expose committed actuals and accounting context; it must not label those values as budgets or forecasts.

## Reporting and assurance design

The target reporting set is:

| Deliverable | Accounting Engine responsibility | Current baseline |
|---|---|---|
| Trial Balance | Generate unadjusted, adjusted and post-closing projections from complete posted ledger history. | Implemented; verification gates remain. |
| Balance Sheet | Generate the Statement of Financial Position using explicit chart-version mappings and ending balances. | Implemented as a financial-statement projection. |
| Cash Flow Statement | Project cash flows from source-classified movements and mapped opening/closing cash. | Implemented with explicit caller-supplied movement inputs; direct/indirect reconstruction is not complete. |
| Profit and Loss | Generate the Income Statement using explicit mappings and period movements. | Implemented as a financial-statement projection. |
| Audited Balance Sheet | Provide reproducible, audit-ready schedules/evidence and an immutable report artifact for independent audit. | Accounting data can support preparation; audit-support workflow is planned. An independent audit opinion remains external. |
| Statement of Changes in Equity | Project opening balances, mapped movements and closing balances. | Implemented as a generic mapped statement; equity movement generation is not inferred. |
| Notes to Accounts | Assemble structured, source-linked disclosures selected by the applicable framework pack. | Note metadata and source links exist; disclosure content and complete framework-specific note generation are planned. |
| Budget Report | Consume budget outputs from Budget Engine and combine with accounting actuals where an application/reporting layer requests it. | Budget ownership and calculation are explicitly external. Accounting Engine supplies actuals and accounting context only. |
| MIS Report | Combine ledger-derived financial actuals with approved dimensions and external operational measures. | Management, cost and project actual views exist; a complete MIS reporting layer is planned. |
| Reconciliation Statement | Provide consistent matching, variance, provenance, exception and approval outputs across accounting domains. | Subledger-to-GL reconciliation, exact bank-candidate matching and statement equations exist; a unified workflow/report is planned. |

Report outputs must preserve entity, book, accounting basis, framework/overlay versions, period, Trial Balance stage, currency, mappings, source references, policy versions, generation inputs and reconciliation outcomes. Do not infer account presentation, cash-flow classifications, disclosure applicability or framework treatment.

## Architecture boundaries

### Universal core

Owns accounting definitions, journal and posting invariants, ledger facts, periods/close, accounting subledgers, accounting policy references, generic report projections, accounting reconciliation primitives, provenance and deterministic validation.

### Framework, jurisdiction and industry packs

Own only the supported versioned accounting treatments, mappings, disclosures and applicability evidence they explicitly implement. Packs must declare authority, source/version, jurisdiction scope, entity/industry scope, effective and transition dates, dependencies, supported topics, limitations, test evidence and qualified review. A catalogue entry or selected profile is not proof of compliance.

### Adapters and provider ports

Provide replaceable interfaces for durable persistence, source-system ingestion, identity/authorization, banking, payroll, tax, ERP, external reporting and regulatory systems. Adapter implementations remain outside the core package. Conformance suites must test atomicity, idempotency, ordering, concurrency, replay, source provenance, scope isolation and failure recovery.

### Reporting and assurance

Financial Reporting owns financial-statement projections. Notes and Disclosures owns structured disclosure assembly. Audit Support owns evidence registers, audit requests, findings, proposed adjustments, working-paper links and external sign-off references. Reconciliation owns cross-domain reconciliation workflows and exception lifecycle. MIS Reporting composes accounting actuals with explicitly sourced external operational measures.

### Budget integration

Accounting Engine exposes accounting actuals and accounting context through its own public query/read contracts. Budget Engine consumes those APIs and owns budgets and forecasts. A separate application or Budget-side adapter may compose the systems; the Accounting Engine core remains unaware of Budget Engine.

## Accounting actuals contract requirements

Future public actuals/read models should include, as applicable:

- Entity, ledger book, accounting basis, fiscal period, accounting date/as-of date and explicit reporting stage.
- Functional currency and transaction/reporting currency where supported; no implicit conversion.
- Account ID and chart version; explicit caller/pack-defined budget-category mappings when needed.
- Dimensions and dimension-definition versions.
- Posted journal, journal line, posting batch, reversal lineage and source fingerprints.
- Positive debit/credit magnitude, side and exact signed minor-unit values using MajikMoney semantics.
- Opening balances, current-period movements and ending balances where the requested projection supports them.
- Completeness metadata, source-history/projection revisions, query scope and reconciliation status.
- Explicit exclusions, unresolved items and errors; never return silently partial actuals.

Only committed accounting facts belong in actuals. Draft, unapproved, rejected, unposted, forecast and budget values must not be represented as posted actuals. Adjustments and reversals must preserve their accounting lineage. Every query must state whether it returns unadjusted, adjusted or post-closing data.

## Jurisdiction and applicability requirements

- Jurisdiction identifiers must be stable and not limited to a single country string on an entity.
- Model jurisdiction kind, parent/child relationships, authority, official codes, aliases, effective ranges, source links, version and supersession.
- An entity, transaction, establishment, asset, tax event or report may have multiple applicable jurisdictions.
- Applicability must be explicit and effective-dated; never infer it solely from registered address, currency, locale or legal form.
- Separate accounting framework adoption from tax, prudential, statutory filing, recordkeeping, electronic invoicing and other regulatory overlays.
- Preserve the exact selected historical pack/profile versions for reproducible reports.

## Persistence completeness requirements

The current persistence facade covers journal, General Ledger and period-control repositories. The target provider contract must be extended deliberately to versioned foundations, charts, accounting policies/framework selections, subledgers, bank statements/matches, assets, inventory, recognition schedules, management/cost/project views where persisted, reconciliations, disclosure artifacts and audit-support records. Derived read models must be rebuildable from authoritative records; immutable accounting facts must not expose generic update/delete operations. This is a future acceptance target, not a claim that these repositories currently exist.

## Non-goals

- Owning budgets, budget versions, budget approvals, commitments or forecasts.
- Making Accounting Engine depend on Budget Engine, or invoking a Budget Engine callback from its core.
- Becoming an ERP, payroll, procurement, inventory-operations, banking, payments, tax-computation or financial-modeling platform.
- Claiming that report generation constitutes audit certification, statutory compliance, regulator approval, filing or accreditation.
- Hardcoding every jurisdiction's requirements into the universal core.
- Publishing speculative runtime APIs or README-only domain scaffolds as implemented features.
- Reproducing copyrighted accounting standards text.

## Approaches considered

1. **Monolithic universal package.** Put every jurisdiction, industry, budget and operational workflow directly into Accounting Engine. Rejected because it couples unrelated domains, bloats the core, makes effective-date changes risky and creates reverse dependencies.
2. **Independent versioned packs and one-way peer-engine consumption.** Keep accounting invariants in the core; let jurisdiction/framework/industry packs and provider adapters extend it; let Budget Engine depend on Accounting Engine's public actuals/context APIs. **Selected** because it preserves standalone use, clear ownership, composability and a one-way dependency graph.
3. **Bidirectional callback/plugin composition.** Allow Accounting Engine to accept a Budget Engine instance or callback and invoke it. Rejected because it makes the accounting SDK aware of downstream budget semantics and creates reverse coupling even without a package import.

## Acceptance principles

- Every capability is labeled implemented, partial, prototype, planned or externally owned.
- Public API documentation describes only actual exports.
- Each implementation PR carries domain-specific tests, source references and appropriate review.
- A report is called audited only when an independent auditor's opinion/sign-off exists and is linked as external evidence.
- Budget Engine consumes Accounting Engine; there is no reverse package or runtime dependency.
- Design and roadmap documents stay synchronized; implementation checklists are not marked complete until verification evidence exists.

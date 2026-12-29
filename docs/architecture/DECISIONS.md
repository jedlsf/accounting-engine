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

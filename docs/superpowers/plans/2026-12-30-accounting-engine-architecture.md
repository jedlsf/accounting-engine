# Accounting Engine Architecture and Repository Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Establish the initial independent Accounting Engine repository, architecture documentation, Philippine/global framework strategy, strict TypeScript package foundation, and Vitest baseline.

**Architecture:** A broad layered accounting package owns accounting records and workflows while reusing QuantiFi and MajikMoney. Framework packs are explicit, versioned, and effective-dated; Philippine regulator requirements remain separate overlays and adapters.

**Tech Stack:** TypeScript ESM, Node.js, @thezelijah/quanti-fi, @thezelijah/majik-money, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-accounting-engine-design.md

## Global Constraints

- Package name is @thezelijah/accounting-engine.
- Direct dependencies are @thezelijah/majik-money and @thezelijah/quanti-fi.
- All core accounting implementation lives under src/core.
- The only root public facades are src/index.ts and src/accounting-engine.ts.
- Use Vitest for tests.
- Strict TypeScript; no explicit or inferred any.
- Use MajikMoney for every currency-bearing value.
- Reuse QuantiFi calculations before introducing new formulas.
- Framework profiles and regulator overlays are versioned and effective-dated.
- Philippine framework eligibility and regulator requirements are never inferred from locale or stale thresholds.
- No accounting domain is documented as implemented unless code and tests exist.

## Review Focus

- A currency mismatch or accidental implicit conversion must be rejected by accounting workflows.
- An unbalanced journal must never reach a posted state.
- Duplicate source instructions must not create duplicate postings.
- A closed period must reject or explicitly route late postings.
- A framework edition boundary or early-adoption decision must select the intended profile without mutating historic reports.

These behaviors are not implemented in this foundation PR; they are required review targets for the future vertical slices.

---

### Task 1: Repository foundation and package toolchain

**Files:**
- Create: package.json
- Create: tsconfig.json
- Create: tsconfig.build.json
- Create: tsconfig.typecheck.json
- Create: vitest.config.ts
- Create: src/index.ts
- Create: src/accounting-engine.ts
- Create: src/core/index.ts
- Create: tests/unit/accounting-engine.test.ts
- Create: .gitignore

**Interfaces:**
- Produces the package identity constant ACCOUNTING_ENGINE_PACKAGE_NAME from src/accounting-engine.ts and re-exports it through src/index.ts.
- Uses direct package dependencies @thezelijah/majik-money and @thezelijah/quanti-fi.
- Tests use Vitest and import only the root facade.

- [ ] Write the failing package identity test named accounting engine exposes its package identity.
- [ ] Run npm test and verify the test fails because the public constant is absent.
- [ ] Implement the constant and root re-export in src/accounting-engine.ts and src/index.ts.
- [ ] Configure strict TypeScript build and typecheck plus Vitest.
- [ ] Run npm run check and verify typecheck, tests, and build succeed.

### Task 2: Architecture, accounting domain map, and integration boundaries

**Files:**
- Create: docs/architecture/ARCHITECTURE.md
- Create: docs/architecture/ACCOUNTING_DOMAIN_MAP.md
- Create: docs/architecture/DECISIONS.md
- Create: docs/README.md

**Interfaces:**
- Architecture defines package boundaries and invariants.
- Domain map routes use cases to Accounting-owned domains or independent peer engines.
- Decisions records the enduring architectural choices.

- [ ] Verify architecture names QuantiFi and MajikMoney as direct foundations.
- [ ] Verify all core source implementation remains under src/core.
- [ ] Verify the domain map separates Tax Engine and Costing Engine ownership.
- [ ] Verify accounting and integration invariants are documented.

### Task 3: Global and Philippine framework support

**Files:**
- Create: docs/architecture/FRAMEWORK_SUPPORT.md
- Create: docs/architecture/PHILIPPINES_ACCOUNTING_LANDSCAPE.md

**Interfaces:**
- Framework Support defines the generic framework-pack and registry contract.
- Philippine Landscape records the national framework families and separate regulator overlays.
- Both documents link to official source authorities and record source review date.

- [ ] Verify PFRS Accounting Standards, PFRS for SMEs, PFRS for SEs, CDA amended framework, and IPSAS with PAG are distinct entries.
- [ ] Verify BSP, Insurance Commission, SEC, COA, and BIR requirements are modeled as separate overlays/adapters where applicable.
- [ ] Verify PFRS for SMEs Third Edition effective date and early-application rule are explicit.
- [ ] Verify no entity-size threshold or tax treatment is hardcoded.

### Task 4: Roadmap and repository agent guidance

**Files:**
- Create: docs/architecture/IMPLEMENTATION_ROADMAP.md
- Create: AGENTS.md
- Create: README.md
- Create: API_REFERENCE.md
- Create: INSTALLATION_GUIDE.md
- Create: SECURITY.md
- Create: CONTRIBUTING.md

**Interfaces:**
- README links the public architecture and accurately labels the foundation-only implementation status.
- AGENTS routes work to the correct domain and enforces source/dependency rules.
- Roadmap defines phase deliverables and exit criteria.

- [ ] Verify each roadmap phase has deliverables and an exit condition.
- [ ] Verify the README does not claim unimplemented accounting functionality.
- [ ] Verify agent instructions preserve domain boundaries and framework versioning.

### Task 5: Final verification and PR review

**Files:**
- Verify all files created in Tasks 1–4.
- No additional implementation files without a recorded design decision.

**Interfaces:**
- Package scripts provide typecheck, test, build, and aggregate check.
- All public documentation links point to existing files or authoritative external sources.

- [ ] Parse package.json and all TypeScript configuration files as JSON.
- [ ] Run npm run check after dependencies are installed.
- [ ] Inspect the branch diff and verify no source implementation or compliance claim exceeds the design.

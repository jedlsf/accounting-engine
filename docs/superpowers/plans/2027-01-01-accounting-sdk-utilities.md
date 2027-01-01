# Accounting SDK Utilities Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox ([ ]) syntax for tracking.

**Goal:** Add src/core/utils as a focused developer-experience layer for payload builders, parsers, inspectors, explicit migrations/upgrades, and supported serialization helpers.

**Architecture:** Utilities sit above common and domains, do not own accounting rules, and are never imported by domain implementations. Helpers delegate to authoritative domain APIs, remain pure where possible, and are added only for demonstrated consumer workflows.

**Tech Stack:** TypeScript 7, NodeNext ESM, Vitest, domain factories/validators, QuantiFi and MajikMoney public APIs.

**Spec:** docs/superpowers/specs/2027-01-01-accounting-sdk-architecture-simplification-design.md

## Global Constraints

- Keep strict TypeScript, noImplicitAny, exactOptionalPropertyTypes, and noUncheckedIndexedAccess.
- Use ESM .js relative imports.
- Use MajikMoney and exact minor-unit arithmetic; reuse QuantiFi calculations.
- Domain rules remain domain-owned; utils may compose but never replace them.
- Parsers accept unknown and validate before returning typed records.
- No untyped payload bags, persistence mutation, journal posting, or posted-history rewriting.
- Public helpers/types require JSDoc and focused adversarial tests.

## Review Focus

- Unsafe casts accept malformed input.
- Helpers duplicate or subtly alter authoritative domain validation.
- Serialization converts MajikMoney through floating-point values.
- Migrations guess versions, mutate inputs, or modify posted accounting history.
- Builders invent currency, dates, context, approvals, or source evidence.

---

### Task 1: Inventory utility boundaries

**Files:** Create docs/architecture/SDK_UTILITIES.md; modify src/core/README.md; test tests/unit/architecture.test.ts.

**Interfaces:** Existing common/domain helpers -> inventory of true duplication and prioritized DX use cases.

- [ ] Compare constructors, validation results, immutable cloning, provenance, pagination, normalization, and mapping helpers. Extract only truly identical semantics.
- [ ] Select real consumer workflows; do not add empty or speculative helper directories.
- [ ] Assert domain source does not import core/utils; utils may import common/domains but not root facade or engine.
- [ ] Commit: docs: define accounting SDK utility boundaries.

### Task 2: Add module/barrel

**Files:** Create src/core/utils/index.ts and focused helper modules only when implemented; test tests/unit/utils/.

**Interfaces:** Implemented helpers -> @thezelijah/accounting-engine/utils.

- [ ] Add tests/unit/utils/utils-exports.test.ts for explicit public exports.
- [ ] Run npm test -- tests/unit/utils/utils-exports.test.ts. Expected: FAIL because the barrel is absent.
- [ ] Add explicit exports; do not wildcard-export internal helper folders.
- [ ] Commit: feat: add accounting SDK utilities entrypoint.

### Task 3: Builders and constructors

**Files:** src/core/utils/builders/; tests/unit/utils/payload-builders.test.ts.

**Interfaces:** Existing domain inputs/factories -> typed payload builders.

- [ ] Test deterministic results, explicit caller inputs, input non-mutation, and no invented IDs/currencies/dates/frameworks/policies/approvals/source evidence.
- [ ] Run npm test -- tests/unit/utils/payload-builders.test.ts. Expected: FAIL.
- [ ] Implement only demonstrated builders. Constructors delegate to the owning domain factory; payload construction remains separate from persistence/posting.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: add typed accounting payload builders.

### Task 4: Parsers and inspectors

**Files:** src/core/utils/parsers/, src/core/utils/inspectors/; tests/unit/utils/payload-parsers.test.ts and payload-inspectors.test.ts.

**Interfaces:** unknown payload + authoritative validators/factories -> validated immutable values or structured findings.

- [ ] Test malformed primitives/arrays, missing fields, enum errors, resource bounds, invalid dates/IDs, unsupported versions, and invalid MajikMoney values.
- [ ] Run parser tests and verify failure before implementation.
- [ ] Parse by explicit version, then delegate to the owning validator/factory; never use unchecked casts.
- [ ] Test missing references, duplicates, broken relationships, scope mismatches, and integrity summaries. Inspectors compose existing validation rather than creating new rules.
- [ ] Run focused parser/inspector tests. Expected: PASS.
- [ ] Commit: feat: add validated accounting payload inspection.

### Task 5: Migrations/upgrades and supported serialization

**Files:** src/core/utils/migrations/; tests/unit/utils/payload-migrations.test.ts.

**Interfaces:** Explicit versioned payload -> pure new payload and migration report.

- [ ] Test supported/unsupported/missing/future versions, malformed input, resource limits, determinism, replay, and input immutability.
- [ ] Require explicit source and target versions; reject unknown/ambiguous paths. Never auto-select latest.
- [ ] Return new payload/report; never persist automatically. Posted facts remain immutable.
- [ ] Add serialization only for supported contracts, preserving MajikMoney currency and exact minor-unit strings. Do not add a generic serializer for arbitrary classes.
- [ ] Run focused tests. Expected: PASS.
- [ ] Commit: feat: add explicit accounting payload migrations.

### Task 6: Publish utils path and verify

**Files:** Modify package.json, scripts/verify-packed-package.mjs, tests/unit/architecture.test.ts, API_REFERENCE.md, INSTALLATION_GUIDE.md, README.md.

**Interfaces:** @thezelijah/accounting-engine/utils.

- [ ] Assert type/import/default targets point to dist/core/utils/index.
- [ ] Test packed imports for representative implemented helpers and prove optional providers are not eagerly loaded.
- [ ] Document only shipped helpers and explicit source versions/money/context.
- [ ] Run npm run check and git diff --check. Expected: all type, tests, build, packed, and whitespace checks pass.
- [ ] Commit: feat: publish accounting SDK utilities.

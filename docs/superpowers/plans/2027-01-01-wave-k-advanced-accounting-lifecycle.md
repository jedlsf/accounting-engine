# Wave K — Advanced Accounting Lifecycle Completion

**Delivery unit:** one consolidated pull request for Milestones 10–11.  
**Branch:** `feat/wave-k-advanced-accounting-lifecycle`  
**Status:** implementation drafted; local typecheck, tests, build, packed-consumer checks, and qualified accounting review are pending.

## Objective

Extend the bounded specialist accounting domains into source-backed, auditable workflows without transferring accounting policy authority to the SDK. The consuming application and its authorized accounting owner continue to choose and attest policy, accounting treatment, exchange-rate evidence, ownership/control conclusions, classification, accounts, rounding, and reporting mappings.

The SDK validates those decisions, performs exact calculations where inputs are complete, generates balanced but unposted journal proposals, reconciles supplied evidence, and verifies posted journal lineage. It does not post journals or claim standards compliance.

## Design constraints

1. **Caller-owned decisions:** Preserve the exact policy reference/version, effective date, classification, rate quote, rounding mode, account mapping, ownership/method decision, and documented exception supplied by the caller.
2. **Source lineage:** Keep original source provenance on calculated events and proposals; posted journal links must match the exact account, side, currency, amount, date, ledger scope, and source event.
3. **No inferred external facts:** Do not select FX rates, determine control, assess lease options, estimate recoverable amounts, decide consolidation methods, or interpret standards.
4. **Exact amounts:** Use `MajikMoney` and `BigInt` minor-unit arithmetic for accounting amounts. Use QuantiFi for date-sensitive lease present-value calculations.
5. **Proposal-first posting:** Return balanced journal proposals. The application remains responsible for authorization, journal creation, posting, period controls, and durable state.
6. **Historical immutability:** Record versioned or append-only changes rather than mutating previously issued evidence.
7. **Qualified review:** Any conclusion about PFRS/IFRS compliance, statutory disclosures, or policy correctness requires qualified accounting review against current authoritative sources.

## FX — initial recognition, remeasurement, settlement, translation

### Implemented in this PR

- [x] Initial recognition from a caller-selected transaction-date spot quote and recognition policy.
- [x] Balanced recognition journal proposal with caller-selected position and offset accounts.
- [x] Open-item snapshot with outstanding foreign amount, functional carrying amount, last measurement date, and append-only event history.
- [x] Open-item remeasurement that updates the carrying amount used by later settlements.
- [x] Settlement and partial settlement with exact carrying-value allocation, explicit rounding, realized gain/loss classification, and idempotent replay comparison.
- [x] Foreign-operation trial-balance translation from explicitly selected closing, average, or historical quotes.
- [x] A translation-reserve balancing adjustment for the complete supplied translation worksheet; the caller remains responsible for confirming source completeness and the selected translation basis.
- [x] Balanced FX journal proposals and exact posted-journal lineage.
- [x] Explicit source-book and presentation-book scope/policy for foreign-operation translation.

### Review and validation still required

- [ ] Execute initial-recognition, partial-settlement, full-settlement, remeasurement replay, and settlement-after-remeasurement tests.
- [ ] Add independent FX vector checks and test liability/asset gain-loss sides, rounding boundaries, and OCI/P&L classification.
- [ ] Confirm whether the translation worksheet includes every required opening balance, income/expense, equity movement, dividend, and consolidation adjustment before treating its reserve residual as the group's CTA.
- [ ] Obtain qualified PFRS/IAS 21 review of recognition, monetary/non-monetary classification, net-investment treatment, OCI recycling, rate basis, and disclosures.

## Lease — complete subsequent lifecycle

### Implemented in this PR

- [x] Commencement recognition journal proposal from the already measured lease record and caller-selected accounts.
- [x] Effective-interest schedule generation from caller-supplied per-period rate fractions, cash amounts, payment IDs, and provenance.
- [x] Rolling liability schedule with exact interest accretion, cash allocation, and closing carrying amount.
- [x] Straight-line and units-of-production ROU depreciation schedules with exact final-period remainder.
- [x] Modification, reassessment, and index/rate-reset calculation from caller-selected future payments, discount-rate evidence, and a signed ROU adjustment.
- [x] Explicit retention of the caller's separate-lease/no-remeasurement decision.
- [x] Impairment calculation using the caller-supplied recoverable amount.
- [x] Termination derecognition and gain/loss proposal from caller-supplied carrying amounts and consideration.
- [x] Maturity-bucket and carrying-value disclosure snapshot with a caller-maintained assessment.
- [x] Balanced journal proposals and exact posted-journal lineage.

### Review and validation still required

- [ ] Execute lease schedule, zero-rate, zero-depreciation, partial-period, modification, reassessment, impairment, termination, and disclosure tests.
- [ ] Test actual/365, leap-year, irregular-payment, negative-rate boundary, and rounding behavior through QuantiFi.
- [ ] Confirm that source payment allocation and current carrying values agree with the subledger/GL before remeasurement or settlement.
- [ ] Review separate-lease decisions: this API records the required decision and remeasured amount; the caller must create and approve a separate lease record when appropriate.
- [ ] Obtain qualified PFRS 16 / IFRS 16 review of lease term, options, discount rates, modifications, reassessments, impairment, termination, and note disclosures.

## Intercompany and consolidation — nested groups and reporting

### Implemented in this PR

- [x] Deterministic intercompany reconciliation runs for a caller-supplied same-date balance set, retaining unmatched, ambiguous, disputed, pending, and variance exceptions.
- [x] Effective-dated nested ownership tree with a single parent per member, cycle/depth guards, and caller-provided control/method decisions.
- [x] Exact rational direct/indirect ownership multiplication and a bridge into the existing flat consolidation scope contract.
- [x] Append-only ownership changes that retain the complete previous relationship and new decision evidence.
- [x] NCI calculation from an explicitly classified caller-provided attribution base (net assets, profit or loss, or OCI).
- [x] Balanced consolidation elimination proposals, including reciprocal intercompany elimination with explicit confirmation/exception choice.
- [x] Exact posted elimination lineage and reversal proposals that point to the original posted journal lines.
- [x] Consolidated position, profit-or-loss, OCI, changes-in-equity, and cash-flow projections. The statement projector builds from complete per-entity `balanceComponentSets` and posted `eliminationEvidence` through the existing validated consolidation projection path before applying caller-approved account mappings and supplied period/cash-flow source components.
- [x] Explicit statement-of-financial-position and opening-to-closing cash reconciliation results.
- [x] Separate NCI attribution totals for net assets, profit or loss, and OCI.

### Review and validation still required

- [ ] Test nested multi-tier ownership, cycles, multiple parents, ownership changes, effective date boundaries, method propagation, NCI, and rounding.
- [ ] Test unmatched/ambiguous counterparties, confirmations, balance differences, elimination proposals, reversals, and exact journal lineage.
- [ ] Test each statement mapping, missing or duplicate source, balance-sheet mismatch, NCI attribution, and cash-flow mismatch.
- [ ] Reconcile the output to a complete source trial balance and review treatment of goodwill, acquisition/disposal accounting, step acquisitions, foreign operations, intragroup inventory/profit, dividends, and tax effects before using as statutory consolidated statements.
- [ ] Obtain qualified review of PFRS/IFRS 10, 11, 12, IAS 21, IAS 28, IAS 36, IAS 12 and applicable Philippine requirements. The implementation is not a compliance certification.

## Verification protocol

Run locally on the merged Wave J baseline and this PR head:

```powershell
npm run typecheck
npm test
npm run build
npm run check
```

Record exact Node version, command output, failed/skipped tests, and any environment assumptions. Run the packed-package verifier after build. Do not mark a check complete from authored tests alone.

No workflow, hosted CI, CodeQL, or Dependabot configuration changes are part of Wave K.

## Exit criteria

- [ ] Typecheck and all unit/integration tests pass on the final PR head.
- [ ] Build and packed-consumer verification pass.
- [ ] FX, lease, intercompany, and consolidation lifecycle tests execute and pass.
- [ ] Public exports and all domain/API/architecture documentation agree with the implementation.
- [ ] Qualified accounting review is recorded before standards-compliance or production-treatment claims.
- [ ] Remaining scope boundaries, unsupported accounting events, and deployment responsibilities are stated explicitly.

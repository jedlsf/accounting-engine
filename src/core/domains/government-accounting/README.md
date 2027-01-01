# Government Accounting

Government Accounting provides a bounded source-evidence layer for caller-supplied public-budget control balances and posted government accounting effects. The module validates source records, accounting scope, approved policy references and exact posted journal links; it does not operate a budget or treasury system.

## Implemented scope

- Source-linked government accounting effects for appropriation, allotment, obligation, disbursement, adjustment and reversion events.
- Exact entity, book, basis, account, currency, amount, accounting date, source event and posted journal identity matching.
- Approved, effective-dated government-accounting policy binding.
- Immutable MajikMoney snapshots and nested journal/provenance evidence.
- Caller-supplied appropriation, allotment, obligation and disbursement snapshots with same-currency and monotonic control-sequence validation.
- Exact BigInt minor-unit availability calculations returning MajikMoney values.

## Public API

Import from the package's government-accounting subpath or the curated package root.

- GovernmentAccountingEffect, GovernmentAccountingEffectKind
- GovernmentBudgetControlSnapshot, GovernmentBudgetAvailability
- GovernmentAccountingValidationError, GOVERNMENT_ACCOUNTING_LIMITS
- validateGovernmentAccountingEffect(input)
- createGovernmentAccountingEffect(input)
- validateGovernmentBudgetControlSnapshot(input)
- createGovernmentBudgetControlSnapshot(input)
- calculateGovernmentBudgetAvailability(snapshot)

## Source and accounting boundaries

The budget snapshot is a caller-supplied point-in-time fact from an external source. The module validates the stated relationship appropriation >= allotment >= obligation >= disbursement, currency consistency, scope, approved policy and provenance. It does not independently authenticate the source, reconcile every budget transaction, or prove that the source population is complete.

A government accounting effect must match an already-posted journal line in the stated entity/book/basis/account/date context. The caller supplies the effect category and authority reference; this module does not infer budget-state changes from the debit/credit side or generate/post/reverse journals. The policy reference is metadata for an approved and effective accounting policy, not an implementation of public-sector accounting rules.

## Explicit non-goals

This first slice does not implement authoritative government budget-source integrations, appropriation/allotment planning or execution, agency/account-code mappings, budget modifications/reversions workflow, allotment control, obligation tracking, disbursement management, procurement, fund releases, COA Chart of Accounts, IPSAS/Philippine Application Guidance (PAG) treatments, government financial statements, regulator schedules/filing, or professional assurance. Those capabilities require exact source versions, jurisdiction/entity scope, source-owner review, and qualified accounting review.

# Financial Accounting

> Status: Phase 5 merged in [PR #7](https://github.com/jedlsf/accounting-engine/pull/7). This domain provides effective-dated recognition/measurement policy references; it does not implement a standards rules engine.

## Ownership

Financial Accounting owns immutable caller-supplied policy references scoped to a legal entity, ledger book, accounting basis, subject, policy kind, and effective date. It retains the authoritative source, framework references, approval metadata, creation audit, and append-only lifecycle history.

It deliberately does not determine whether a policy is correct, interpret IFRS/PFRS/US GAAP/IPSAS text, calculate recognition or measurement, generate journals, or approve a policy through an external identity provider. A selected framework profile is separate provenance metadata and does not validate the policy content.

## Public API

Import from the package root or the financial-accounting subpath.

- AccountingPolicyReference, AccountingPolicyReferenceInput, and AccountingPolicyReferenceId
- AccountingPolicyKind (recognition or measurement)
- AccountingPolicyStatus (draft, approved, or superseded)
- AccountingPolicyApproval and AccountingPolicyLifecycleEvent
- createAccountingPolicyReference(input)
- approveAccountingPolicyReference(reference, approval)
- supersedeAccountingPolicyReference(reference, approval)
- validateAccountingPolicyReference(reference)
- resolveAccountingPolicyReference(policies, query)

## Effective-date and resolution rules

Effective ranges use inclusive-start/exclusive-end semantics. Resolution requires an exact match on entity, book, accounting basis, subject code, and policy kind, and then checks that the reference is approved and effective on the requested accounting date.

Resolution returns exactly one matching policy. It throws AccountingPolicyResolutionError when no reference matches or when the source collection contains overlapping approved references. There is no inferred default or fallback policy.

Transitions are immutable:
- creation returns version one in draft state;
- approval appends an approval event and advances the version;
- supersession is allowed only from approved state and appends a separate supersession event.

The original snapshots remain unchanged.

## Limits and non-goals

Policy subject is limited to 128 characters, title to 256, description to 2,000, policy source fields are bounded, and up to 50 framework source references may be attached. Decision reasons are limited to 1,000 characters.

This domain is a policy-reference registry, not an accounting treatment engine. It does not implement accrual/deferral amounts, estimates, provisions, impairment, depreciation, lease measurement, FX remeasurement, tax, framework-specific rules, or journal workflows. Consumers supply the accounting judgement and source material.

## Related domains

- Accounting Foundations provides legal entity, book, basis, and period context.
- Journal Accounting owns journal facts, approvals, posting, and reversal.
- Financial Reporting consumes approved policy references as report lineage.
- Framework Support owns metadata-only profile identity, version selection, jurisdiction/date posture, and source-backed attestations. It does not provide framework interpretation or accounting-treatment rules.

## Agent routing

Use Financial Accounting when a workflow needs to store or resolve an approved recognition/measurement policy reference for a specific subject and effective date. Use Financial Reporting when the task is statement mapping, comparative presentation, reconciliation, or disclosure lineage. Never infer policy content or framework compliance from the existence of a policy reference.

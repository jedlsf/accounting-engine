# IndexedDB persistence provider

> Status: First-party IndexedDB repositories are implemented for Journal, General Ledger, Accounting Period, and Phase E/F snapshots. The provider includes checksummed namespace backup and atomic restore using native IndexedDB transactions. Independent-tab conformance and quota/eviction recovery are not yet certified; the provider is not production-readiness certified.

## Import boundary

Use the opt-in package subpath. The package root and generic \`/persistence\` entrypoint do not import browser-specific IndexedDB code.

\`\`\`ts
import { createAccountingStore } from "@thezelijah/accounting-engine";
import {
  IndexedDBAdapter,
  openIndexedDBDatabase,
} from "@thezelijah/accounting-engine/persistence/indexeddb";

const database = await openIndexedDBDatabase("my-accounting-data", {
  onBlocked: () => console.warn("Close older tabs to allow the database upgrade."),
});
const adapter = new IndexedDBAdapter(database, {
  namespace: "tenant-a",
  closeDatabaseOnClose: true,
});
const store = createAccountingStore({ adapter });

await adapter.initialize();
\`\`\`

The adapter receives an opened database connection. The default database name, namespace, and connection lifecycle remain application decisions. Call \`adapter.close()\` only when the adapter owns the connection.

## Database lifecycle and schema

\`openIndexedDBDatabase(name, options?)\` opens the current schema version and creates object stores/indexes during the browser's version-change transaction. The migration ledger records the stable migration ID and SHA-256 definition checksum. An incompatible or modified migration record fails closed.

- \`onBlocked\` reports an upgrade waiting for older open connections.
- Existing connections close themselves on \`versionchange\`, then invoke \`onVersionChange\`.
- Only the schema version shipped by this package release is accepted; automatic cross-version data conversion is not implied.
- IndexedDB is browser/worker storage and may be subject to quota limits, user clearing, or browser eviction. The adapter defaults \`durable\` to false. Setting it true is an application/operator attestation, not a request for or guarantee of browser persistence.

## Repository behavior

The adapter extends \`BaseAdapter\` and provides:

- **Journal:** version-one drafts, immutable workflow snapshots with optimistic versions, bounded deterministic queries, book revisions, atomic posting/reversal commits, in-transaction period authorization checks, and book-scoped idempotent replay/conflict detection.
- **General Ledger:** immutable journal-line postings, idempotent append, bounded indexed activity queries, filter/revision-bound cursors, and atomic full-book projection replacement guarded by source-history and projection revisions.
- **Accounting periods:** versioned controls, close checklists, adjustment authorizations, and recurring journal schedules with optimistic version protection.
- **Phase E/F snapshots:** shared \`BaseSnapshotRepository\` implementations backed by a single IndexedDB readwrite transaction for sequential append, replay/conflict handling, and detached immutable reads.

Journal posting uses one native transaction spanning journal history, heads, batch records, revisions, and the period snapshots read by the policy gate. General Ledger append/rebuild operations likewise keep posting rows, batch identity, and projection revisions in one transaction. No process-local lock substitutes for the browser database transaction.

Queries return at most 500 rows per page (100 by default). Journal and General Ledger scans have explicit scan ceilings; broad queries that exceed those ceilings fail rather than returning a silent partial page. Cursors are bound to repository revisions and canonical filters.

## Serialization and limits

Snapshots use a bounded JSON representation that explicitly encodes \`MajikMoney\` as a currency code and canonical integer minor-unit string. Reads rehydrate through \`MajikMoney.parseFromJSON()\`; no floating-point currency arithmetic or Node-only Buffer dependency is used. A single snapshot is limited to 2 MiB and nesting depth 64.

## Shared provider conformance tests

The shared provider contract is registered from `tests/unit/persistence-provider-conformance.test.ts`. It opens two independent IndexedDB connections to the same fake database and checks cross-connection idempotent posting, exact MajikMoney values, changed-request conflicts, stale ledger cursors, source-history-guarded rebuilds, atomic reversal commits (including the original journal's reversed state), reversal ledger rows, immutable Phase E snapshot replay/conflicts, and period-close policy enforcement.

A separate failure-injection test forces an object-store write to fail after namespace deletion and earlier restore writes have started. It verifies that IndexedDB aborts the transaction and preserves the target namespace's pre-restore records. The shared suite also exercises atomic reversal and rejects a stale General Ledger rebuild after journal history changes between rebuild preparation and projection replacement. These tests use `fake-indexeddb`; they do not replace real-browser/worker multi-tab, quota, eviction, or crash/restart testing. The `crossProcessConcurrency` capability therefore remains false.

## Capabilities and limitations

The provider declares native transaction, schema migration, and checksummed logical namespace backup/restore support. It deliberately leaves \`crossProcessConcurrency\` false until multi-tab conformance evidence is recorded. The \`durable\` capability defaults to false because browser storage can be cleared or evicted.

This provider does not currently guarantee:

- durable browser storage against quota exhaustion, site-data clearing, or browser eviction;
- successful upgrade when another tab keeps an older connection open (the blocked callback surfaces this condition);
- multi-tab race/recovery conformance across supported browsers;
- backup encryption, remote backup retention, or protection against site-data clearing/browser eviction;
- PostgreSQL or hosted-provider integration.

Do not infer Supabase, Firebase, AWS, GCP, or MongoDB support from the provider-neutral adapter contracts. Those integrations remain consumer-owned \`BaseAdapter\` implementations unless separately implemented and conformance-tested.

import type { JournalPostingPort } from "../domains/journal-accounting/interfaces.js";
import type { JournalEntry, JournalEntryId, JournalStatus } from "../domains/journal-accounting/types.js";
import type {
  GeneralLedgerPosting,
  LedgerAccountBalance,
  GeneralLedgerProjectionCommitResult,
  GeneralLedgerProjectionPort,
  GeneralLedgerRebuildResult,
  LedgerPostingId,
  PreparedGeneralLedgerRebuild,
} from "../domains/general-ledger/types.js";
import type {
  AccountingDate,
  AccountingValidationIssue,
} from "../common/types.js";
import type {
  AccountingDimensionAssignment,
  AccountingDimensionDefinition,
  AccountingPeriodId,
  LedgerBookId,
} from "../domains/accounting-foundations/types.js";
import type { AccountDefinition } from "../domains/chart-of-accounts/types.js";
import type { TrialBalance, TrialBalanceQuery } from "../domains/trial-balance/types.js";
import type { AccountingContext } from "../domains/accounting-foundations/types.js";
import type { ReconciliationRun } from "../domains/reconciliation/types.js";
import type { DisclosureAssembly } from "../domains/notes-and-disclosures/types.js";
import type { DisclosureCoverageAssessment } from "../domains/notes-and-disclosures/requirements.js";
import type { AuditEvidenceRegister } from "../domains/audit-support/types.js";
import type { MISReport } from "../domains/mis-reporting/types.js";
import type { ReportArtifact } from "../domains/report-artifacts/types.js";
import type { AccountingPackManifest } from "../domains/jurisdiction-and-packs/types.js";
import type {
  AuthoritySourceRegistry,
  JurisdictionRegistrySnapshot,
  PackApplicabilityAssessment,
  PackApplicabilityRuleSet,
  PackConformanceAssessment,
  PackConformanceSuite,
} from "../domains/jurisdiction-and-packs/wave-f-types.js";
import type {
  AccountingPeriodControl,
  PeriodAdjustmentAuthorization,
  PeriodCloseChecklist,
  RecurringJournalSchedule,
} from "../domains/accounting-periods-and-close/types.js";

/** Opaque cursor and bounded page size shared by accounting repositories. */
export interface AccountingPageRequest {
  /** Maximum number of records to return. Defaults to 100; maximum is 500. */
  readonly limit?: number;
  /** Opaque continuation cursor issued by the same repository and filter. */
  readonly cursor?: string;
}

/** One bounded page of accounting records. */
export interface AccountingPage<T> {
  /** Immutable records in deterministic order. */
  readonly items: readonly T[];
  /** Opaque cursor for the next page, omitted when no more records exist. */
  readonly nextCursor?: string;
}

/** Filters for journal history queries. */
export interface JournalQueryFilter extends AccountingPageRequest {
  /** Ledger book whose journals are queried. */
  readonly bookId: LedgerBookId;
  /** Optional period restriction. */
  readonly accountingPeriodId?: AccountingPeriodId;
  /** Optional current journal status restriction. */
  readonly statuses?: readonly JournalStatus[];
  /** Optional inclusive start date. */
  readonly accountingDateFromInclusive?: AccountingDate;
  /** Optional exclusive end date. */
  readonly accountingDateToExclusive?: AccountingDate;
}

/** Filters for posted General Ledger activity queries. */
export interface GeneralLedgerQueryFilter extends AccountingPageRequest {
  /** Ledger book whose postings are queried. */
  readonly bookId: LedgerBookId;
  /** Optional accounting period restriction. */
  readonly accountingPeriodId?: AccountingPeriodId;
  /** Optional account restriction; omitted means every account. */
  readonly accountIds?: readonly AccountDefinition["id"][];
  /** Optional inclusive start date. */
  readonly accountingDateFromInclusive?: AccountingDate;
  /** Optional exclusive end date. */
  readonly accountingDateToExclusive?: AccountingDate;
  /** Every supplied assignment must be present on a returned posting. */
  readonly dimensionFilters?: readonly AccountingDimensionAssignment[];
}

/** Journal history store with immutable snapshot and atomic posting semantics. */
export interface JournalRepository extends JournalPostingPort {
  /**
   * Persists an initial version-one draft journal.
   * @param journal Immutable draft returned by createJournalEntry.
   */
  createDraft(journal: JournalEntry): Promise<JournalEntry>;
  /**
   * Appends a workflow snapshot only when expectedVersion matches the stored head.
   * Accounting content must remain unchanged; posted/reversed states use commitBatch.
   * @param journal New immutable lifecycle snapshot.
   * @param expectedVersion Version of the stored snapshot being transitioned.
   */
  appendSnapshot(journal: JournalEntry, expectedVersion: number): Promise<JournalEntry>;
  /** Retrieves the current immutable journal snapshot. */
  getJournal(bookId: LedgerBookId, journalId: JournalEntryId): Promise<JournalEntry | undefined>;
  /** Returns bounded pages of the latest snapshot for each journal identifier. */
  queryJournals(filter: JournalQueryFilter): Promise<AccountingPage<JournalEntry>>;
  /** Monotonic book-scoped source-history revision used to protect projection rebuilds. */
  getRevision(bookId: LedgerBookId): Promise<number>;
}

/** Input for replacing one book's rebuildable General Ledger read model. */
export interface ReplaceGeneralLedgerProjectionInput {
  /** Complete projection created from immutable posted journal history. */
  readonly rebuild: PreparedGeneralLedgerRebuild;
  /** Current General Ledger revision read immediately before preparing the replacement. */
  readonly expectedProjectionRevision: number;
}

/** Provider-neutral General Ledger repository. */
export interface GeneralLedgerRepository extends GeneralLedgerProjectionPort {
  /** Retrieves one immutable ledger posting by its composite source identity. */
  getPosting(bookId: LedgerBookId, id: LedgerPostingId): Promise<GeneralLedgerPosting | undefined>;
  /** Returns a bounded, stable page of ledger activity. */
  queryPostings(filter: GeneralLedgerQueryFilter): Promise<AccountingPage<GeneralLedgerPosting>>;
  /** Current book-scoped revision of the derived ledger projection. */
  getProjectionRevision(bookId: LedgerBookId): Promise<number>;
  /**
   * Atomically replaces the derived projection for one book.
   * Implementations must verify sourceHistoryRevision against the current journal
   * repository revision and expectedProjectionRevision against the current ledger
   * revision within the provider's serialization boundary.
   */
  replaceProjection(input: ReplaceGeneralLedgerProjectionInput): Promise<GeneralLedgerRebuildResult>;
}

/** Filters for an exact account-balance query through the Accounting Store. */
export interface GeneralLedgerAccountBalanceQuery extends Omit<
  GeneralLedgerQueryFilter,
  "bookId" | "accountIds" | "limit" | "cursor"
> {
  /** Resolved context supplies the book and functional currency. */
  readonly context: AccountingContext;
  /** One account whose debit/credit position is requested. */
  readonly accountId: AccountDefinition["id"];
}

/** Provider-neutral repository for versioned period controls and close workflows. */
export interface AccountingPeriodRepository {
  /** Persists an initial version-one period control. */
  createControl(control: AccountingPeriodControl): Promise<AccountingPeriodControl>;
  /** Appends the next period-control snapshot with optimistic version protection. */
  appendControl(control: AccountingPeriodControl, expectedVersion: number): Promise<AccountingPeriodControl>;
  /** Reads the current control for one book/period pair; missing means legacy ungoverned. */
  getControl(bookId: LedgerBookId, periodId: AccountingPeriodId): Promise<AccountingPeriodControl | undefined>;
  /** Persists an initial version-one close checklist. */
  createChecklist(checklist: PeriodCloseChecklist): Promise<PeriodCloseChecklist>;
  /** Appends a checklist lifecycle/task snapshot with optimistic version protection. */
  appendChecklist(checklist: PeriodCloseChecklist, expectedVersion: number): Promise<PeriodCloseChecklist>;
  /** Reads a checklist by book, period, and ID. */
  getChecklist(bookId: LedgerBookId, periodId: AccountingPeriodId, checklistId: PeriodCloseChecklist["id"]): Promise<PeriodCloseChecklist | undefined>;
  /** Persists a pending period-adjustment authorization. */
  createAdjustmentAuthorization(authorization: PeriodAdjustmentAuthorization): Promise<PeriodAdjustmentAuthorization>;
  /** Appends an authorization decision snapshot with optimistic version protection. */
  appendAdjustmentAuthorization(authorization: PeriodAdjustmentAuthorization, expectedVersion: number): Promise<PeriodAdjustmentAuthorization>;
  /** Reads an authorization by its stable ID. */
  getAdjustmentAuthorization(bookId: LedgerBookId, periodId: AccountingPeriodId, authorizationId: PeriodAdjustmentAuthorization["id"]): Promise<PeriodAdjustmentAuthorization | undefined>;
  /** Persists a new recurring journal schedule. */
  createRecurringSchedule(schedule: RecurringJournalSchedule): Promise<RecurringJournalSchedule>;
  /** Appends a recurring schedule lifecycle snapshot with optimistic version protection. */
  appendRecurringSchedule(schedule: RecurringJournalSchedule, expectedVersion: number): Promise<RecurringJournalSchedule>;
  /** Reads a recurring schedule by book and schedule ID. */
  getRecurringSchedule(bookId: LedgerBookId, scheduleId: RecurringJournalSchedule["id"]): Promise<RecurringJournalSchedule | undefined>;
}

/** Stable identity/version contract shared by immutable reporting and control snapshots. */
export interface ImmutableReportingSnapshot {
  /** Stable domain identifier. */
  readonly id: string;
  /** Positive immutable version. */
  readonly version: number;
}

/** Append-only repository for one type of immutable reporting snapshot. */
export interface ReportingSnapshotRepository<T extends ImmutableReportingSnapshot> {
  /** Creates the next version or returns an identical existing version on exact replay. */
  create(snapshot: T): Promise<T>;
  /** Reads one exact immutable version. */
  get(id: string, version: number): Promise<T | undefined>;
  /** Reads the highest stored version for an identity. */
  getLatest(id: string): Promise<T | undefined>;
}


/** Persistence boundary for immutable jurisdiction, source and conformance snapshots. */
export interface JurisdictionPackPersistenceAdapter {
  /** Immutable jurisdiction-registry snapshots. */
  readonly jurisdictionRegistries: ReportingSnapshotRepository<JurisdictionRegistrySnapshot>;
  /** Effective-dated accounting-pack manifests. */
  readonly accountingPackManifests: ReportingSnapshotRepository<AccountingPackManifest>;
  /** Authority-source registry snapshots. */
  readonly authoritySourceRegistries: ReportingSnapshotRepository<AuthoritySourceRegistry>;
  /** Reviewed applicability rule sets. */
  readonly applicabilityRuleSets: ReportingSnapshotRepository<PackApplicabilityRuleSet>;
  /** Applicability assessment snapshots. */
  readonly applicabilityAssessments: ReportingSnapshotRepository<PackApplicabilityAssessment>;
  /** Pack conformance suite definitions. */
  readonly conformanceSuites: ReportingSnapshotRepository<PackConformanceSuite>;
  /** Pack conformance assessment snapshots. */
  readonly conformanceAssessments: ReportingSnapshotRepository<PackConformanceAssessment>;
}

/** Provider boundary for Wave E reporting, reconciliation, evidence, and artifact snapshots. */
export interface ReportingPersistenceAdapter {
  /** Unified reconciliation run snapshots. */
  readonly reconciliationRuns: ReportingSnapshotRepository<ReconciliationRun>;
  /** Structured Notes and Disclosures assembly snapshots. */
  readonly disclosureAssemblies: ReportingSnapshotRepository<DisclosureAssembly>;
  /** Explicit requirement-set disclosure coverage assessments. */
  readonly disclosureAssessments: ReportingSnapshotRepository<DisclosureCoverageAssessment>;
  /** Immutable audit evidence register snapshots. */
  readonly auditEvidenceRegisters: ReportingSnapshotRepository<AuditEvidenceRegister>;
  /** Management information report compositions. */
  readonly misReports: ReportingSnapshotRepository<MISReport>;
  /** Immutable manifests for externally rendered report files. */
  readonly reportArtifacts: ReportingSnapshotRepository<ReportArtifact>;
}

/** Safe public identity for one persistence adapter instance. */
export interface PersistenceAdapterDescriptor {
  /** Stable adapter identity. */
  readonly id: string;
  /** Provider identifier such as memory, indexeddb, sqlite, postgresql, supabase, or mongodb. */
  readonly provider: string;
  /** Adapter implementation version. */
  readonly version: string;
  /** Provider namespace/schema/tenant label used by this adapter instance. */
  readonly namespace: string;
}

/** Provider-declared capabilities; declarations are not independent conformance evidence. */
export interface PersistenceAdapterCapabilities {
  /** Whether this adapter stores data beyond the lifetime of its process/runtime. */
  readonly durable: boolean;
  /** Whether one repository operation has an atomic provider commit boundary. */
  readonly atomicTransactions: boolean;
  /** Whether concurrency guarantees apply across independent processes/instances. */
  readonly crossProcessConcurrency: boolean;
  /** Whether provider-specific, versioned schema migrations are implemented. */
  readonly schemaMigrations: boolean;
  /** Whether consistent backup creation and validated restore are implemented. */
  readonly backupRestore: boolean;
}

/** Safe result from an adapter health check. Do not include credentials or raw connection strings. */
export interface PersistenceAdapterHealth {
  /** Provider-reported health posture. */
  readonly status: "healthy" | "degraded" | "unavailable" | "unknown";
  /** UTC timestamp of the check. */
  readonly checkedAt: string;
  /** Safe operator-facing status message. */
  readonly message?: string;
  /** Safe provider metadata only; never include secrets. */
  readonly metadata?: Readonly<Record<string, string>>;
}

/** Result of one provider-specific, ordered migration run. */
export interface PersistenceMigrationResult {
  /** Schema version before migration. */
  readonly previousVersion: number;
  /** Schema version after migration. */
  readonly currentVersion: number;
  /** Ordered migration identifiers applied by this run. */
  readonly appliedMigrations: readonly string[];
}

/** Portable backup envelope returned by a provider adapter. */
export interface PersistenceBackup {
  /** Stable backup format identifier. */
  readonly format: "majikah-accounting-backup";
  /** Backup envelope format version. */
  readonly formatVersion: 1;
  /** Provider that created the backup. */
  readonly sourceProvider: string;
  /** Adapter identity that created the backup. */
  readonly sourceAdapterId: string;
  /** Namespace represented by the backup. */
  readonly namespace: string;
  /** Provider schema version included in the backup. */
  readonly schemaVersion: number;
  /** UTC timestamp when the consistent backup was created. */
  readonly createdAt: string;
  /** SHA-256 checksum of the canonical backup payload. */
  readonly sha256: string;
  /** Provider-neutral payload. The provider validates and interprets its own payload. */
  readonly payload: unknown;
}

/** Optional provider-owned lifecycle operations consumed by BaseAdapter. */
export interface PersistenceAdapterLifecycle {
  /** Opens/initializes provider resources. Implementations should be idempotent. */
  readonly initialize?: () => Promise<void>;
  /** Closes provider resources. Implementations should be safe when called once. */
  readonly close?: () => Promise<void>;
  /** Returns safe health metadata. Never return credentials or raw client objects. */
  readonly healthCheck?: () => Promise<PersistenceAdapterHealth>;
  /** Applies ordered migrations with provider-native locking and transactional semantics. */
  readonly migrate?: () => Promise<PersistenceMigrationResult>;
  /** Creates a consistent backup and computes its checksum. */
  readonly createBackup?: () => Promise<PersistenceBackup>;
  /** Validates and restores a backup using provider-specific recovery guarantees. */
  readonly restoreBackup?: (backup: PersistenceBackup) => Promise<void>;
}

/** Composite provider boundary for the accounting records implemented in this phase. */
export interface AccountingPersistenceAdapter {
  /** Safe adapter identity when provided by a BaseAdapter implementation. */
  readonly descriptor?: PersistenceAdapterDescriptor;
  /** Provider-declared capabilities; these are not a substitute for conformance evidence. */
  readonly capabilities?: PersistenceAdapterCapabilities;
  /** Journal history, snapshot transitions, posting and reversal commits. */
  readonly journals: JournalRepository;
  /** Journal-derived General Ledger projection and account activity. */
  readonly generalLedger: GeneralLedgerRepository;
  /** Versioned period controls, adjustment approvals, close checklists, and schedules. */
  readonly periods: AccountingPeriodRepository;
  /** Optional reporting/control snapshot repositories; the store supplies an isolated in-memory fallback. */
  readonly reporting?: ReportingPersistenceAdapter;
  /** Optional source-backed jurisdiction, pack, applicability, and conformance repositories. */
  readonly jurisdictionPacks?: JurisdictionPackPersistenceAdapter;
  /** Optional provider lifecycle methods implemented by BaseAdapter. */
  initialize?(): Promise<void>;
  /** Optional provider resource cleanup implemented by BaseAdapter. */
  close?(): Promise<void>;
  /** Optional safe provider health check. */
  healthCheck?(): Promise<PersistenceAdapterHealth>;
  /** Optional provider schema migration operation. */
  migrate?(): Promise<PersistenceMigrationResult>;
  /** Optional consistent provider backup operation. */
  createBackup?(): Promise<PersistenceBackup>;
  /** Optional provider backup restore operation. */
  restoreBackup?(backup: PersistenceBackup): Promise<void>;
}

/** Facade returned by createAccountingStore. Every instance owns its adapter reference. */
export interface AccountingStore {
  /** Selected adapter; memory-backed when no adapter was supplied. */
  readonly adapter: AccountingPersistenceAdapter;
  /** Journal repository for create/read/query/append and committed posting workflows. */
  readonly journals: JournalRepository;
  /** General Ledger repository for projected postings and account activity. */
  readonly generalLedger: GeneralLedgerRepository;
  /** Period-control and close-workflow repository. */
  readonly periods: AccountingPeriodRepository;
  /** Reporting/control snapshot repositories; process-local when the provider omits them. */
  readonly reporting: ReportingPersistenceAdapter;
  /** Jurisdiction/pack evidence repositories; process-local when the provider omits them. */
  readonly jurisdictionPacks: JurisdictionPackPersistenceAdapter;
  /** Projects one committed journal batch and atomically appends its ledger rows. */
  projectJournalBatch(result: import("../domains/journal-accounting/types.js").JournalPostingCommitResult): Promise<GeneralLedgerProjectionCommitResult>;
  /** Rebuilds one book's ledger read model from complete stored posted journal history. */
  rebuildGeneralLedger(bookId: LedgerBookId): Promise<GeneralLedgerRebuildResult>;
  /** Queries account activity and calculates exact debit/credit/net balances. */
  getAccountBalance(input: GeneralLedgerAccountBalanceQuery): Promise<LedgerAccountBalance>;
  /** Queries and calculates a Trial Balance from the selected book's ledger history. */
  queryTrialBalance(input: TrialBalanceQuery): Promise<TrialBalance>;
}

/** Optional store configuration. An omitted adapter creates an isolated in-memory adapter. */
export interface AccountingStoreOptions {
  /** Provider implementation; omit to use a fresh in-memory store. */
  readonly adapter?: AccountingPersistenceAdapter;
}

/** Validation findings helper type for repository adapter implementations. */
export type PersistenceValidationIssues = readonly AccountingValidationIssue[];

/** Optional dimension catalogue passed to Trial Balance calculation. */
export type PersistenceDimensionDefinitions = readonly AccountingDimensionDefinition[];

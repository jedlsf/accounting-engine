import type { MajikMoney } from "@thezelijah/majik-money";
import type { DayCountConvention } from "@thezelijah/quanti-fi";
import type { AccountingDate, AccountingIdentifier } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import type { AccountingPolicyReference } from "../financial-accounting/types.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";

/** Caller-classified payment category included in the lease-liability cash-flow set. */
export type LeasePaymentCategory =
  | "fixed"
  | "in-substance-fixed"
  | "index-or-rate-variable"
  | "residual-value-guarantee"
  | "purchase-option"
  | "termination-penalty";

/** Rate basis selected and evidenced by the consuming accounting process. */
export type LeaseDiscountRateMethod = "implicit-rate" | "incremental-borrowing-rate";

/** Evidence for the annual effective discount rate applied at commencement. */
export interface LeaseDiscountRateEvidence {
  /** Caller-selected rate basis; this module does not choose between the methods. */
  readonly method: LeaseDiscountRateMethod;
  /** Annual effective rate as a decimal string, e.g. "0.085". */
  readonly annualEffectiveRate: string;
  /** Explicit year-fraction convention used for dated cash-flow discounting. */
  readonly dayCountConvention: DayCountConvention;
  /** Inclusive date from which this evidence may be used. */
  readonly effectiveFrom: AccountingDate;
  /** Exclusive end of the rate evidence's validity window. */
  readonly effectiveToExclusive?: AccountingDate;
  /** Source record/version, capture actor/time, event and fingerprint. */
  readonly provenance: SubledgerProvenance;
}

/** One future payment selected by the caller for lease-liability measurement. */
export interface LeaseLiabilityPayment {
  /** Stable source-owned payment identifier. */
  readonly id: string;
  /** Contractual due date; strictly after commencement and before termination. Commencement-date payments belong in the prepaid adjustment. */
  readonly paymentDate: AccountingDate;
  /** Positive included payment magnitude in the ledger book's functional currency. */
  readonly amount: MajikMoney;
  /** Caller-supplied payment classification; no inclusion decision is inferred. */
  readonly category: LeasePaymentCategory;
  /** Evidence for the payment amount, classification and source record. */
  readonly provenance: SubledgerProvenance;
}

/** Separately identified caller-valued additions/subtractions to right-of-use asset cost. */
export interface LeaseInitialMeasurementAdjustments {
  /** Lease payments made at or before commencement and not included in future payments. */
  readonly prepaidLeasePayments: MajikMoney;
  /** Incentives received at or before commencement that reduce the right-of-use asset. */
  readonly leaseIncentivesReceived: MajikMoney;
  /** Qualifying initial direct costs determined by the caller. */
  readonly initialDirectCosts: MajikMoney;
  /** Present value of restoration/dismantling obligations supplied by the caller. */
  readonly restorationCostPresentValue: MajikMoney;
}

/** Context and evidence required to calculate initial lease measurement. */
export interface LeaseInitialMeasurementInput {
  /** Stable accounting-side lease identifier. */
  readonly id: string;
  /** Legal entity owning the lease accounting record. */
  readonly entityId: AccountingEntityId;
  /** Ledger book receiving the lease accounting effects. */
  readonly bookId: LedgerBookId;
  /** Accounting basis used to measure and report the lease. */
  readonly accountingBasisId: AccountingBasisId;
  /** Functional currency of the selected ledger book. */
  readonly functionalCurrencyCode: string;
  /** Stable reference to the externally owned contract record. */
  readonly contractReference: string;
  /** Date on which the lease commences for the supplied measurement. */
  readonly commencementDate: AccountingDate;
  /** Exclusive date ending the caller-supplied lease term. */
  readonly terminationDateExclusive: AccountingDate;
  /** Only caller-selected payments included in the lease-liability measurement. */
  readonly payments: readonly LeaseLiabilityPayment[];
  /** Discount-rate method, decimal rate, day-count basis, effective window and source evidence. */
  readonly discountRate: LeaseDiscountRateEvidence;
  /** Caller-valued additions/subtractions used to compose initial right-of-use asset cost. */
  readonly adjustments: LeaseInitialMeasurementAdjustments;
  /** Approved measurement policy for subjectCode "lease-accounting". */
  readonly policy: AccountingPolicyReference;
  /** Source provenance for the captured lease contract/measurement request. */
  readonly provenance: SubledgerProvenance;
}

/** Result from exact-date discounting and caller-valued right-of-use adjustments. */
export interface LeaseInitialMeasurement {
  /** Present value of the selected future lease payments. */
  readonly leaseLiabilityInitialAmount: MajikMoney;
  /** Liability plus prepaid/direct/restoration amounts less incentives. */
  readonly rightOfUseAssetInitialAmount: MajikMoney;
  /** Calculation method used by the shared QuantiFi time-value API. */
  readonly discountingMethod: "quanti-fi-xnpv";
  /** Number of dated payments included in the liability calculation. */
  readonly paymentCount: number;
}

/** Account assignments required to validate initial and subsequent lease postings. */
export interface LeaseAccountConfiguration {
  /** Balance-sheet account for the right-of-use asset. */
  readonly rightOfUseAsset: AccountingIdentifier<"account">;
  /** Lease-liability control account. */
  readonly leaseLiability: AccountingIdentifier<"account">;
  /** Cash/bank account credited for lease payments. */
  readonly cash: AccountingIdentifier<"account">;
  /** Interest expense (or credit balance) account. */
  readonly interestExpense: AccountingIdentifier<"account">;
  /** Right-of-use depreciation expense account. */
  readonly depreciationExpense: AccountingIdentifier<"account">;
  /** Contra-asset accumulated depreciation account. */
  readonly accumulatedDepreciation: AccountingIdentifier<"account">;
}

/** Caller-valued allocation of one lease payment into principal, interest and depreciation. */
export interface LeaseScheduleLineInput {
  /** Stable identifier for the accounting schedule line. */
  readonly id: string;
  /** Date on which this schedule line is accounted for. */
  readonly accountingDate: AccountingDate;
  /** Every selected lease-liability payment must be represented exactly once. */
  readonly paymentIds: readonly string[];
  /** Total cash payment for the selected payment IDs. */
  readonly cashPayment: MajikMoney;
  /** Liability principal reduction allocated to this line. */
  readonly principalReduction: MajikMoney;
  /** Signed interest amount; a negative amount is a credit to interest expense. */
  readonly interestExpense: MajikMoney;
  /** Caller-valued right-of-use depreciation for this line. */
  readonly rightOfUseDepreciation: MajikMoney;
}

/** Immutable subsequent-recognition schedule line. */
export interface LeaseScheduleLine extends LeaseScheduleLineInput {
  /** True only after the corresponding posted journal links have been validated. */
  readonly recognized: boolean;
  /** Exact posted journal-link evidence accepted for this line. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

/** Immutable lease accounting snapshot with measured commencement balances. */
export interface LeaseAccountingRecord extends LeaseInitialMeasurementInput {
  /** Recomputed commencement amounts retained with the immutable record. */
  readonly initialMeasurement: LeaseInitialMeasurement;
  /** Account mapping used for validating recognition journal links. */
  readonly accounts: LeaseAccountConfiguration;
  /** Caller-valued subsequent schedule and its recognition evidence. */
  readonly schedule: readonly LeaseScheduleLine[];
  /** Monotonically increasing immutable snapshot version. */
  readonly version: number;
}

/** Input to create a measured lease record with a complete caller-valued schedule. */
export type LeaseAccountingRecordInput = LeaseInitialMeasurementInput & {
  /** Account mapping used by subsequent recognition validation. */
  readonly accounts: LeaseAccountConfiguration;
  /** Complete schedule allocating all selected payments and liability principal. */
  readonly schedule: readonly LeaseScheduleLineInput[];
};

/** One posted journal event used to recognize a lease schedule line. */
export interface LeaseScheduleRecognitionEvent {
  /** Stable source-event identifier shared by every linked journal line. */
  readonly eventId: string;
  /** Schedule line being recognized. */
  readonly scheduleLineId: string;
  /** Posted journal evidence for each non-zero effect in the schedule line. */
  readonly journalLinks: readonly SubledgerJournalLink[];
}

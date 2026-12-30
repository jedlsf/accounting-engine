import { MajikMoney } from "@thezelijah/majik-money";
import { cloneAndFreeze } from "../common/immutable.js";
import { isNonEmptyString, isValidAccountingDate } from "../common/validation.js";
import { parseAccountingDate } from "../common/dates.js";
import type { AccountingCurrencyCode, AccountingIdentifier, AccountingValidationIssue } from "../common/types.js";
import type { AccountingBasisId, AccountingEntityId, LedgerBookId } from "../accounting-foundations/types.js";
import { cloneSubledgerMoney, validateProvenance } from "../subledger-accounting/factory.js";
import type { SubledgerJournalLink, SubledgerProvenance } from "../subledger-accounting/types.js";
import { createEffectiveDatedAccountingPolicy, resolveAccountingPolicySelection, SpecializedAccountingValidationError } from "./index.js";
import type { EffectiveDatedAccountingPolicyReference } from "./index.js";

const invalid = (path: string, message: string): AccountingValidationIssue => ({ code: "invalid-value", path, message });
const validInteger = (value: string): boolean => /^(?:0|-?[1-9]\d*)$/.test(value);
const cloneMoney = (value: MajikMoney): MajikMoney => cloneSubledgerMoney(value);
const assertPolicy = (policy: EffectiveDatedAccountingPolicyReference, date: string, scopeCode: string): void => {
  resolveAccountingPolicySelection({ policy, accountingDate: date, jurisdictionCode: policy.jurisdictionCode, scopeCode });
};

/** Explicit rational FX quote, expressed as target minor units per source minor unit. */
export interface WaveDExchangeRateQuote {
  readonly id: string; readonly sourceCurrencyCode: AccountingCurrencyCode; readonly targetCurrencyCode: AccountingCurrencyCode;
  readonly rateDate: string; readonly kind: "spot" | "closing" | "average" | "historical" | "contractual";
  readonly targetMinorNumerator: string; readonly sourceMinorDenominator: string;
  readonly policy: EffectiveDatedAccountingPolicyReference; readonly provenance: SubledgerProvenance;
}
/** Caller-selected rounding for an FX conversion. */
export type WaveDExchangeRounding = "half-up" | "down" | "up";
/** Immutable conversion result with exact rounding evidence. */
export interface WaveDForeignCurrencyConversion {
  readonly sourceAmount: MajikMoney; readonly targetAmount: MajikMoney; readonly quote: WaveDExchangeRateQuote;
  readonly roundingMode: WaveDExchangeRounding; readonly roundingRemainderNumerator: string;
}
/** Monetary position retained in foreign and functional currency. */
export interface WaveDForeignCurrencyPosition {
  readonly id: string; readonly foreignAmount: MajikMoney; readonly functionalCarryingAmount: MajikMoney;
  readonly measurementDate: string; readonly itemSide: "asset" | "liability"; readonly sourceReference: SubledgerProvenance;
}
/** Explicit remeasurement difference and P&L/OCI classification. */
export interface WaveDForeignCurrencyRemeasurement {
  readonly position: WaveDForeignCurrencyPosition; readonly newTranslatedAmount: MajikMoney; readonly differenceAmount: MajikMoney;
  readonly outcome: "gain" | "loss" | "no-difference"; readonly recognitionClassification: "profit-or-loss" | "other-comprehensive-income";
  readonly quote: WaveDExchangeRateQuote; readonly asOfDate: string; readonly provenance: SubledgerProvenance;
}

/** Creates a source-backed FX quote with an exact rational convention. */
export function createWaveDExchangeRateQuote(input: WaveDExchangeRateQuote): WaveDExchangeRateQuote {
  if (!isNonEmptyString(input.id, 256) || input.sourceCurrencyCode === input.targetCurrencyCode ||
      !isValidAccountingDate(input.rateDate) || !/^[1-9]\d*$/.test(input.targetMinorNumerator) ||
      !/^[1-9]\d*$/.test(input.sourceMinorDenominator) || input.targetMinorNumerator.length > 80 ||
      input.sourceMinorDenominator.length > 80) throw new SpecializedAccountingValidationError([invalid("quote", "FX quote identity, currencies, date and positive rational rate are required.")]);
  validateProvenance(input.provenance, "provenance", []);
  assertPolicy(input.policy, input.rateDate, "foreign-currency-accounting");
  return cloneAndFreeze(input);
}

/** Converts an amount using exact BigInt arithmetic and caller-selected rounding. */
export function convertWaveDForeignCurrencyAmount(amount: MajikMoney, quote: WaveDExchangeRateQuote, mode: WaveDExchangeRounding): WaveDForeignCurrencyConversion {
  if (!(amount instanceof MajikMoney) || amount.toMinorBigInt() <= 0n || amount.currency.code !== quote.sourceCurrencyCode) {
    throw new SpecializedAccountingValidationError([invalid("amount", "Positive source amount must match FX quote currency.")]);
  }
  if (!["half-up", "down", "up"].includes(mode)) throw new SpecializedAccountingValidationError([invalid("roundingMode", "Unsupported rounding mode.")]);
  const numerator = amount.toMinorBigInt() * BigInt(quote.targetMinorNumerator);
  const denominator = BigInt(quote.sourceMinorDenominator);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const roundUp = mode === "up" ? remainder !== 0n : mode === "half-up" ? remainder * 2n >= denominator : false;
  const rounded = roundUp ? quotient + 1n : quotient;
  const target = MajikMoney.fromMinor(rounded.toString(), quote.targetCurrencyCode);
  Object.freeze(target);
  return Object.freeze({ sourceAmount: cloneMoney(amount), targetAmount: target, quote: cloneAndFreeze(quote), roundingMode: mode, roundingRemainderNumerator: (numerator - rounded * denominator).toString() });
}

/** Calculates an exchange difference from supplied translation inputs; it never selects a rate. */
export function calculateWaveDForeignCurrencyRemeasurement(position: WaveDForeignCurrencyPosition, conversion: WaveDForeignCurrencyConversion,
  classification: WaveDForeignCurrencyRemeasurement["recognitionClassification"], asOfDate: string, provenance: SubledgerProvenance): WaveDForeignCurrencyRemeasurement {
  if (conversion.sourceAmount.currency.code !== position.foreignAmount.currency.code ||
      conversion.sourceAmount.toMinorBigInt() !== position.foreignAmount.toMinorBigInt() ||
      conversion.targetAmount.currency.code !== position.functionalCarryingAmount.currency.code ||
      !isValidAccountingDate(asOfDate) || asOfDate < position.measurementDate) {
    throw new SpecializedAccountingValidationError([invalid("remeasurement", "Conversion must match the position amount/currencies and valid as-of date.")]);
  }
  validateProvenance(provenance, "provenance", []);
  const delta = conversion.targetAmount.toMinorBigInt() - position.functionalCarryingAmount.toMinorBigInt();
  const absolute = delta < 0n ? -delta : delta;
  const isGain = position.itemSide === "asset" ? delta > 0n : delta < 0n;
  const amount = MajikMoney.fromMinor(absolute.toString(), position.functionalCarryingAmount.currency.code);
  Object.freeze(amount);
  return Object.freeze({ position: Object.freeze({...position,foreignAmount:cloneMoney(position.foreignAmount),functionalCarryingAmount:cloneMoney(position.functionalCarryingAmount),sourceReference:cloneAndFreeze(position.sourceReference)}), newTranslatedAmount: cloneMoney(conversion.targetAmount), differenceAmount: amount,
    outcome: delta === 0n ? "no-difference" : isGain ? "gain" : "loss", recognitionClassification: classification,
    quote: cloneAndFreeze(conversion.quote), asOfDate, provenance: cloneAndFreeze(provenance) });
}

/** Caller-valued lease schedule line. */
export interface WaveDLeaseScheduleLine {
  readonly id: string; readonly accountingDate: string; readonly cashPayment: MajikMoney; readonly principalReduction: MajikMoney;
  readonly interestExpense: MajikMoney; readonly rightOfUseDepreciation: MajikMoney; readonly recognized: boolean;
  readonly journalLinks: readonly SubledgerJournalLink[];
}
/** Accounting-side lease snapshot. */
export interface WaveDLeaseRecord {
  readonly id: string; readonly entityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly contractReference: string; readonly commencementDate: string; readonly terminationDateExclusive: string;
  readonly rightOfUseAssetInitialAmount: MajikMoney; readonly leaseLiabilityInitialAmount: MajikMoney;
  readonly accounts: { readonly leaseLiability: AccountingIdentifier<"account">; readonly cash: AccountingIdentifier<"account">;
    readonly interestExpense: AccountingIdentifier<"account">; readonly depreciationExpense: AccountingIdentifier<"account">;
    readonly accumulatedDepreciation: AccountingIdentifier<"account">; };
  readonly policy: EffectiveDatedAccountingPolicyReference; readonly schedule: readonly WaveDLeaseScheduleLine[];
  readonly provenance: SubledgerProvenance; readonly version: number;
}

/** Creates a validated lease record from caller-valued terms and schedule. */
export function createWaveDLeaseRecord(input: Omit<WaveDLeaseRecord, "version" | "schedule"> & { readonly schedule: readonly Omit<WaveDLeaseScheduleLine, "recognized" | "journalLinks">[] }): WaveDLeaseRecord {
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.contractReference, 256) ||
      !isValidAccountingDate(input.commencementDate) || !isValidAccountingDate(input.terminationDateExclusive) ||
      input.terminationDateExclusive <= input.commencementDate || !input.schedule.length || input.schedule.length > 1200 ||
      !(input.rightOfUseAssetInitialAmount instanceof MajikMoney) || !(input.leaseLiabilityInitialAmount instanceof MajikMoney) ||
      input.rightOfUseAssetInitialAmount.toMinorBigInt() <= 0n || input.leaseLiabilityInitialAmount.toMinorBigInt() <= 0n ||
      input.rightOfUseAssetInitialAmount.currency.code !== input.leaseLiabilityInitialAmount.currency.code) {
    throw new SpecializedAccountingValidationError([invalid("lease", "Lease identity, term, initial amounts and bounded schedule are required.")]);
  }
  assertPolicy(input.policy, input.commencementDate, "lease-accounting");
  validateProvenance(input.provenance, "provenance", []);
  const currency = input.leaseLiabilityInitialAmount.currency.code;
  const ids = new Set<string>();
  let prior = "";
  const schedule: WaveDLeaseScheduleLine[] = input.schedule.map((line, i) => {
    if (!isNonEmptyString(line.id, 256) || ids.has(line.id) || !isValidAccountingDate(line.accountingDate) ||
        line.accountingDate < input.commencementDate || line.accountingDate >= input.terminationDateExclusive ||
        (prior !== "" && line.accountingDate < prior)) throw new SpecializedAccountingValidationError([invalid(`schedule[${i}]`, "Lease line ID/date is invalid or unordered.")]);
    ids.add(line.id); prior = line.accountingDate;
    const amounts = [line.cashPayment, line.principalReduction, line.interestExpense, line.rightOfUseDepreciation];
    if (amounts.some(m => !(m instanceof MajikMoney) || m.currency.code !== currency || m.toMinorBigInt() < 0n) ||
        line.cashPayment.toMinorBigInt() !== line.principalReduction.toMinorBigInt() + line.interestExpense.toMinorBigInt()) {
      throw new SpecializedAccountingValidationError([invalid(`schedule[${i}].amounts`, "Lease values must be non-negative same-currency amounts and cash must equal principal plus interest.")]);
    }
    return Object.freeze({ ...line, cashPayment: cloneMoney(line.cashPayment), principalReduction: cloneMoney(line.principalReduction),
      interestExpense: cloneMoney(line.interestExpense), rightOfUseDepreciation: cloneMoney(line.rightOfUseDepreciation), recognized: false, journalLinks: Object.freeze([]) });
  });
  return Object.freeze({ ...input, rightOfUseAssetInitialAmount: cloneMoney(input.rightOfUseAssetInitialAmount),
    leaseLiabilityInitialAmount: cloneMoney(input.leaseLiabilityInitialAmount), accounts: Object.freeze({ ...input.accounts }),
    policy: cloneAndFreeze(input.policy), schedule: Object.freeze(schedule), provenance: cloneAndFreeze(input.provenance), version: 1 });
}

/** Records a lease schedule line only with matching posted journal links for every non-zero effect. */
export function recordWaveDLeaseRecognition(record: WaveDLeaseRecord, event: { readonly eventId: string; readonly scheduleLineId: string; readonly journalLinks: readonly SubledgerJournalLink[] }): WaveDLeaseRecord {
  const index = record.schedule.findIndex(x => x.id === event.scheduleLineId);
  const line = record.schedule[index];
  if (!line || line.recognized) throw new SpecializedAccountingValidationError([invalid("scheduleLineId", "Lease line is missing or already recognized.")]);
  const expected = [
    [record.accounts.leaseLiability, "debit", line.principalReduction],
    [record.accounts.cash, "credit", line.cashPayment],
    [record.accounts.interestExpense, "debit", line.interestExpense],
    [record.accounts.depreciationExpense, "debit", line.rightOfUseDepreciation],
    [record.accounts.accumulatedDepreciation, "credit", line.rightOfUseDepreciation],
  ] as const;
  const links = event.journalLinks.filter(l => l.domain === "lease-accounting" && l.entityId === record.entityId && l.bookId === record.bookId &&
    l.accountingBasisId === record.accountingBasisId && l.provenance.eventId === event.eventId);
  const required = expected.filter(([, , amount]) => amount.toMinorBigInt() > 0n);
  if (links.length !== required.length || links.length !== event.journalLinks.length ||
      required.some(([accountId, side, amount]) => !links.some(l => l.accountId === accountId && l.side === side &&
        l.amount.currency.code === amount.currency.code && l.amount.toMinorBigInt() === amount.toMinorBigInt()))) {
    throw new SpecializedAccountingValidationError([invalid("journalLinks", "Lease recognition links do not match expected posted account/side/amounts.")]);
  }
  const schedule = record.schedule.map((x, i) => i === index ? Object.freeze({ ...x, recognized: true, journalLinks: Object.freeze(links.map(cloneWaveDJournalLink)) }) : x);
  return Object.freeze({ ...record, schedule: Object.freeze(schedule), version: record.version + 1 });
}

/** Intercompany balance side. */
export type WaveDIntercompanyKind = "receivable" | "payable";
/** Immutable source-side reciprocal balance. */
export interface WaveDIntercompanyBalance { readonly id: string; readonly transactionReference: string; readonly entityId: AccountingEntityId;
  readonly counterpartyEntityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly kind: WaveDIntercompanyKind; readonly amount: MajikMoney; readonly accountingDate: string; readonly sourceReference: SubledgerProvenance; }
/** Reciprocal matching result. */
export interface WaveDIntercompanyMatch { readonly status: "matched" | "out-of-balance" | "context-mismatch" | "currency-mismatch"; readonly varianceMinorUnits?: string; readonly left: WaveDIntercompanyBalance; readonly right: WaveDIntercompanyBalance; }
/** Creates a source-side intercompany balance. */
export function createWaveDIntercompanyBalance(input: WaveDIntercompanyBalance): WaveDIntercompanyBalance {
  if (!isNonEmptyString(input.id, 256) || !isNonEmptyString(input.transactionReference, 256) || input.entityId === input.counterpartyEntityId ||
      !isValidAccountingDate(input.accountingDate) || !(input.amount instanceof MajikMoney) || input.amount.toMinorBigInt() <= 0n) {
    throw new SpecializedAccountingValidationError([invalid("balance", "Intercompany ID, reciprocal entities, date and positive amount are required.")]);
  }
  validateProvenance(input.sourceReference, "sourceReference", []);
  return cloneAndFreeze({ ...input, amount: cloneMoney(input.amount) });
}
/** Matches only reciprocal parties, transaction ID, opposite balance direction and same currency. */
export function matchWaveDIntercompanyBalances(left: WaveDIntercompanyBalance, right: WaveDIntercompanyBalance): WaveDIntercompanyMatch {
  const base = { left: Object.freeze({...left,amount:cloneMoney(left.amount),sourceReference:cloneAndFreeze(left.sourceReference)}), right: Object.freeze({...right,amount:cloneMoney(right.amount),sourceReference:cloneAndFreeze(right.sourceReference)}) };
  if (left.entityId !== right.counterpartyEntityId || right.entityId !== left.counterpartyEntityId ||
      left.transactionReference !== right.transactionReference || left.kind === right.kind) return Object.freeze({ ...base, status: "context-mismatch" });
  if (left.amount.currency.code !== right.amount.currency.code) return Object.freeze({ ...base, status: "currency-mismatch" });
  const variance = right.amount.toMinorBigInt() - left.amount.toMinorBigInt();
  return Object.freeze({ ...base, status: variance === 0n ? "matched" : "out-of-balance", varianceMinorUnits: variance.toString() });
}

/** Fund restriction kind. */
export type WaveDFundRestriction = "unrestricted" | "donor-restricted" | "statutory-restricted" | "board-designated";
/** Immutable fund definition. */
export interface WaveDFund { readonly id: string; readonly entityId: AccountingEntityId; readonly bookId: LedgerBookId; readonly accountingBasisId: AccountingBasisId;
  readonly controlAccountId: AccountingIdentifier<"account">; readonly restriction: WaveDFundRestriction; readonly openingBalance: MajikMoney;
  readonly restrictionReference?: string; readonly policy: EffectiveDatedAccountingPolicyReference; readonly provenance: SubledgerProvenance; }
/** Creates a fund definition with source and policy metadata. */
export function createWaveDFund(input: WaveDFund): WaveDFund {
  if (!isNonEmptyString(input.id, 256) || !(input.openingBalance instanceof MajikMoney) || input.openingBalance.toMinorBigInt() < 0n ||
      (input.restriction !== "unrestricted" && !isNonEmptyString(input.restrictionReference ?? "", 512))) throw new SpecializedAccountingValidationError([invalid("fund", "Fund ID, non-negative opening balance and restriction source are required.")]);
  assertPolicy(input.policy, input.policy.effectiveFrom, "fund-accounting");
  validateProvenance(input.provenance, "provenance", []);
  return Object.freeze({ ...input, openingBalance: cloneMoney(input.openingBalance), policy:cloneAndFreeze(input.policy),provenance:cloneAndFreeze(input.provenance) });
}
/** Exact fund closing balance from source-backed posted movements. */
export function calculateWaveDFundBalance(fund: WaveDFund, movements: readonly { readonly id: string; readonly kind: "contribution" | "transfer-in" | "transfer-out" | "funded-expense" | "restriction-release"; readonly amount: MajikMoney; readonly accountingDate: string; readonly journalLink: SubledgerJournalLink; readonly sourceReference: SubledgerProvenance }[], asOfDate: string): { readonly closingBalanceMinorUnits: string; readonly increasesMinorUnits: string; readonly decreasesMinorUnits: string } {
  if (!isValidAccountingDate(asOfDate) || movements.length > 100000) throw new SpecializedAccountingValidationError([invalid("movements", "Fund movement date/count is invalid.")]);
  let up = 0n, down = 0n;
  const ids = new Set<string>();
  for (const [i,m] of movements.entries()) {
    if (m.accountingDate > asOfDate) continue;
    if (!isNonEmptyString(m.id,256) || ids.has(m.id) || !(m.amount instanceof MajikMoney) || m.amount.toMinorBigInt() <= 0n || m.amount.currency.code !== fund.openingBalance.currency.code) throw new SpecializedAccountingValidationError([invalid(`movements[${i}]`, "Fund movement ID/amount/currency is invalid.")]);
    ids.add(m.id);
    const l=m.journalLink;
    if(l.domain!=="fund-accounting"||l.entityId!==fund.entityId||l.bookId!==fund.bookId||l.accountingBasisId!==fund.accountingBasisId||l.accountId!==fund.controlAccountId||l.amount.toMinorBigInt()!==m.amount.toMinorBigInt()||l.amount.currency.code!==m.amount.currency.code||l.provenance.eventId!==m.sourceReference.eventId)throw new SpecializedAccountingValidationError([invalid(`movements[${i}].journalLink`,"Fund movement requires an exact posted journal context/source link.")]);
    if(m.kind==="contribution"||m.kind==="transfer-in")up+=m.amount.toMinorBigInt();else down+=m.amount.toMinorBigInt();
  }
  const closing=fund.openingBalance.toMinorBigInt()+up-down;
  if(closing<0n)throw new SpecializedAccountingValidationError([invalid("closingBalance","Fund balance cannot fall below zero.")]);
  return Object.freeze({closingBalanceMinorUnits:closing.toString(),increasesMinorUnits:up.toString(),decreasesMinorUnits:down.toString()});
}

/** Framework profile metadata-only status. */
export type WaveDSpecializedFrameworkDateModel = "single-date" | "source-specific-dates" | "publication-and-filing-dependent" | "standard-specific";
/** Specialized framework profile source record. */
export interface WaveDSpecializedFrameworkProfile { readonly id: string; readonly authority: string; readonly title: string; readonly jurisdictionCode: string; readonly effectiveDateModel: WaveDSpecializedFrameworkDateModel; readonly issuedOn?: string; readonly sourceReferences: readonly string[]; readonly limitations: readonly string[]; readonly implementationStatus: "metadata-only"; }
/** Regulatory overlay source record, separate from framework profiles. */
export interface WaveDRegulatoryOverlayProfile { readonly id: string; readonly authority: string; readonly title: string; readonly jurisdictionCode: string; readonly kind: "prudential-reporting" | "statutory-filing" | "recordkeeping" | "electronic-invoicing" | "sector-reportorial"; readonly issuedOn?: string; readonly publishedOn?: string; readonly sourceAsOfDate?: string; readonly effectiveFrom?: string; readonly earlyApplicationFrom?: string; readonly complianceDeadline?: string; readonly commencementDate?: string; readonly sourceReferences: readonly string[]; readonly limitations: readonly string[]; readonly implementationStatus: "metadata-only"; }
/** Source review date for Wave D catalogues. */
export const WAVE_D_SOURCE_REVIEW_DATE = parseAccountingDate("2026-12-30");
/** Metadata-only specialized framework catalogue. */
export const WAVE_D_SPECIALIZED_FRAMEWORKS: readonly WaveDSpecializedFrameworkProfile[] = Object.freeze([
 {id:"PH-COOP-PFRF-2022-25",authority:"CDA",title:"Amended Philippine Financial Reporting Framework for Cooperatives",jurisdictionCode:"PH",issuedOn:"2022-09-05",effectiveDateModel:"publication-and-filing-dependent",sourceReferences:["https://cda.gov.ph/wp-content/uploads/2022/09/MC-2022-25-NPO..pdf"],limitations:["Effectivity depends on Official Gazette publication and ONAR filing.","Cooperative banks, insurance cooperatives and electric cooperatives are excluded and use PFRS.","No cooperative framework rules are implemented."],implementationStatus:"metadata-only"},
 {id:"PH-IPSAS-PAG-COA-2021-004",authority:"COA",title:"IPSAS with Philippine Application Guidance (COA Circular 2021-004)",jurisdictionCode:"PH",issuedOn:"2021-07-21",effectiveDateModel:"source-specific-dates",sourceReferences:["https://www.coa.gov.ph/wpfd_file/coa-circular-no-2021-004-july-21-2021/"],limitations:["Renaming/PAG source only; not a full government accounting implementation."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-IPSAS-HANDBOOK-2026",authority:"IPSASB",title:"2026 Handbook of IPSASB Pronouncements",jurisdictionCode:"GLOBAL",issuedOn:"2026-08-17",effectiveDateModel:"standard-specific",sourceReferences:["https://www.ipsasb.org/publications/2026-handbook-international-public-sector-accounting-standards-board-pronouncements"],limitations:["Handbook issue date is not each standard's effective date.","Not a local adoption."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-US-GAAP-ASC",authority:"FASB",title:"Accounting Standards Codification",jurisdictionCode:"US",effectiveDateModel:"standard-specific",sourceReferences:["https://fasb.org/Page/PageContent?PageId=%2Fstaticpages%2Fstandards.html"],limitations:["No topic, transition or disclosure rules implemented."],implementationStatus:"metadata-only"},
 {id:"GLOBAL-IFRS-ISSUED-STANDARDS",authority:"IASB",title:"IFRS Standards issued by IASB",jurisdictionCode:"GLOBAL",effectiveDateModel:"standard-specific",sourceReferences:["https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/","https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/","https://www.ifrs.org/issued-standards/list-of-standards/ifrs-17-insurance-contracts/"],limitations:["Standards and local adoptions have individual effective dates and scope.","No compliance rules implemented."],implementationStatus:"metadata-only"}
]);
/** Exact-ID framework lookup. */
export function findWaveDSpecializedFramework(id:string):WaveDSpecializedFrameworkProfile|undefined{return WAVE_D_SPECIALIZED_FRAMEWORKS.find(x=>x.id===id);}
/** Metadata-only Philippine regulatory source overlays. */
export const WAVE_D_REGULATORY_OVERLAYS:readonly WaveDRegulatoryOverlayProfile[]=Object.freeze([
 {id:"PH-IC-CL-2025-04-PFRS17-AFS",authority:"Insurance Commission",title:"IC CL 2025-04 PFRS 17 AFS/reportorial requirements",jurisdictionCode:"PH",kind:"sector-reportorial",issuedOn:"2025-03-10",effectiveFrom:"2027-01-01",earlyApplicationFrom:"2025-01-01",sourceReferences:["https://www.insurance.gov.ph/wp-content/uploads/2025/03/IC-Circular-Letter-No.-2025-04_Application-of-Philippine-Financial-Reporting-Standard-17-Insurance-Contracts-in-the-AFS-and-Preparation-of-IC-Reportorial-Requirements.pdf"],limitations:["IC CL 2025-05 separately addresses HMO reporting.","No actuarial/PFRS17 schedule rules implemented."],implementationStatus:"metadata-only"},
 {id:"PH-BSP-CL-2026-002-FRP-MOA",authority:"BSP",title:"CL-2026-002 Bank FRP Manual of Accounts",jurisdictionCode:"PH",kind:"prudential-reporting",issuedOn:"2026-01-23",sourceAsOfDate:"2025-12-31",sourceReferences:["https://www.bsp.gov.ph/Regulations/Issuances/2026/CL-2026-002.pdf","https://www.bsp.gov.ph/Regulations/FRPReportFormatsAndSchedules/FRP_MoA.pdf"],limitations:["2025-12-31 is source-as-of date, not universal effective-from date.","No FRP report generation."],implementationStatus:"metadata-only"},
 {id:"PH-SEC-MC-2026-22",authority:"SEC",title:"MC 22, Series 2026 PFRS/PIC adoptions",jurisdictionCode:"PH",kind:"statutory-filing",issuedOn:"2026-07-15",publishedOn:"2026-07-23",sourceReferences:["https://www.sec.gov.ph/wp-content/uploads/2026/07/2026MC_SEC-MC-No.-22-S.-of-2026-Adoption-of-PFRSs-and-PIC-QAs.pdf"],limitations:["Pronouncement effective dates and issuer scope differ.","No SEC filing checks implemented."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMO-2021-09",authority:"BIR",title:"RMO 9-2021 computerized accounting system records",jurisdictionCode:"PH",kind:"recordkeeping",issuedOn:"2021-01-26",sourceReferences:["https://bir-cdn.bir.gov.ph/local/pdf/RMO%20No.%209-2021.pdf"],limitations:["Recordkeeping is not a financial reporting framework.","No BIR registration."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMC-65-2025",authority:"BIR",title:"RMC 65-2025 Books of Accounts",jurisdictionCode:"PH",kind:"recordkeeping",issuedOn:"2025-07-02",sourceReferences:["https://www.bir.gov.ph/2025-Revenue-Memorandum-Circulars"],limitations:["Taxpayer applicability and registration rules need current review."],implementationStatus:"metadata-only"},
 {id:"PH-BIR-RMC-123-2026",authority:"BIR",title:"RMC 123-2026 e-invoice deadline extension",jurisdictionCode:"PH",kind:"electronic-invoicing",issuedOn:"2026-12-18",complianceDeadline:"2027-04-30",commencementDate:"2027-05-01",sourceReferences:["https://bir-cdn.bir.gov.ph/BIR/pdf/RMC%20No.%20123-2026-redacted.pdf"],limitations:["Only for taxpayers within the cited rules and exceptions.","No e-invoice issue or BIR registration."],implementationStatus:"metadata-only"}
]);
/** Exact-ID regulatory overlay lookup. */
export function findWaveDRegulatoryOverlay(id:string):WaveDRegulatoryOverlayProfile|undefined{return WAVE_D_REGULATORY_OVERLAYS.find(x=>x.id===id);}

/** Output report artifact manifest. */
export interface WaveDReportingArtifactManifest {readonly id:string;readonly kind:"financial-statement"|"management-report"|"regulatory-schedule"|"books-of-accounts-export"|"reconciliation"|"other";readonly artifactSystem:string;readonly artifactReference:string;readonly mediaType:string;readonly contentFingerprint:string;readonly jurisdictionCode:string;readonly periodStartDateInclusive:string;readonly periodEndDateExclusive:string;readonly asOfDate:string;readonly generatedAt:string;readonly frameworkProfileId?:string;readonly regulatoryOverlayId?:string;readonly policyReferences:readonly string[];readonly sourceReferences:readonly SubledgerProvenance[];readonly status:"prepared"|"reviewed-by-consumer"|"submitted-by-consumer";readonly evidenceReference?:string;readonly limitations:readonly string[];}
/** Creates an immutable report artifact evidence manifest; status is consumer-owned, not regulator acceptance. */
export function createWaveDReportingArtifactManifest(input:WaveDReportingArtifactManifest):WaveDReportingArtifactManifest {
 if(!isNonEmptyString(input.id,256)||!isNonEmptyString(input.artifactSystem,128)||!isNonEmptyString(input.artifactReference,512)||!isNonEmptyString(input.mediaType,128)||!isNonEmptyString(input.contentFingerprint,256)||
 !isValidAccountingDate(input.periodStartDateInclusive)||!isValidAccountingDate(input.periodEndDateExclusive)||!isValidAccountingDate(input.asOfDate)||input.periodStartDateInclusive>=input.periodEndDateExclusive||input.asOfDate<input.periodStartDateInclusive||input.asOfDate>=input.periodEndDateExclusive||
 !input.limitations.length||input.sourceReferences.length>100000||(input.status!=="prepared"&&!isNonEmptyString(input.evidenceReference??"",512)))throw new SpecializedAccountingValidationError([invalid("manifest","Artifact identifiers, fingerprint, valid period, sources, limitations and external status evidence are required.")]);
 for(const [i,s]of input.sourceReferences.entries())validateProvenance(s,`sourceReferences[${i}]`,[]);
 return cloneAndFreeze(input);
}

/** Posted tax journal snapshot; the tax assessment itself remains an external source result. */
export function recordWaveDTaxAssessment(assessment:WaveDTaxAssessment,event:{readonly eventId:string;readonly journalLinks:readonly SubledgerJournalLink[]},recordedAt:string):{readonly assessment:WaveDTaxAssessment;readonly journalLinks:readonly SubledgerJournalLink[];readonly recordedAt:string}{
 if(!isNonEmptyString(event.eventId,256)||!isValidAccountingDate(recordedAt)||recordedAt<assessment.accountingDate||!event.journalLinks.length||event.journalLinks.length>50)throw new SpecializedAccountingValidationError([invalid("taxPosting","Tax posting event/date/journal list is invalid.")]);
 for(const [i,l]of event.journalLinks.entries())if(l.domain!=="tax-accounting"||l.entityId!==assessment.entityId||l.bookId!==assessment.bookId||l.accountingBasisId!==assessment.accountingBasisId||l.amount.currency.code!==assessment.taxExpense.currency.code||l.provenance.eventId!==event.eventId)throw new SpecializedAccountingValidationError([invalid(`journalLinks[${i}]`,"Tax posted journal context/currency/event differs from assessment.")]);
 return Object.freeze({assessment:cloneAndFreeze(assessment),journalLinks:Object.freeze(event.journalLinks.map(x=>cloneAndFreeze(x))),recordedAt});
}

/** Source-linked government accounting effect. */
export interface WaveDGovernmentAccountingEffect {readonly id:string;readonly transactionReference:string;readonly entityId:AccountingEntityId;readonly bookId:LedgerBookId;readonly accountingBasisId:AccountingBasisId;readonly kind:"appropriation"|"allotment"|"obligation"|"disbursement"|"adjustment"|"reversion";readonly amount:MajikMoney;readonly accountingDate:string;readonly authorityReference:string;readonly accountId:AccountingIdentifier<"account">;readonly journalLink:SubledgerJournalLink;readonly sourceReference:SubledgerProvenance;}
/** Validates a government transaction against the journal line that posted its accounting effect. */
export function createWaveDGovernmentAccountingEffect(x:WaveDGovernmentAccountingEffect):WaveDGovernmentAccountingEffect{
 const l=x.journalLink;if(!isNonEmptyString(x.id,256)||!isNonEmptyString(x.transactionReference,256)||!isNonEmptyString(x.authorityReference,512)||!isValidAccountingDate(x.accountingDate)||!(x.amount instanceof MajikMoney)||x.amount.toMinorBigInt()<=0n||l.domain!=="government-accounting"||l.entityId!==x.entityId||l.bookId!==x.bookId||l.accountingBasisId!==x.accountingBasisId||l.accountId!==x.accountId||l.amount.currency.code!==x.amount.currency.code||l.amount.toMinorBigInt()!==x.amount.toMinorBigInt()||l.provenance.eventId!==x.sourceReference.eventId)throw new SpecializedAccountingValidationError([invalid("governmentEffect","Government effect must match authority, source and posted journal context.")]);
 validateProvenance(x.sourceReference,"sourceReference",[]);return cloneAndFreeze({...x,amount:cloneMoney(x.amount)});
}

/** Groups caller-valued specialist measurements by sector, fact type and currency. */
export function summarizeWaveDSpecializedIndustryMeasurements(items:readonly WaveDSpecializedIndustryMeasurement[]):readonly {readonly sector:WaveDSpecializedIndustryMeasurement["sector"];readonly factKind:WaveDSpecializedIndustryMeasurement["factKind"];readonly currencyCode:string;readonly totalMinorUnits:string;readonly sources:readonly WaveDSpecializedIndustryMeasurement[]}[]{
 if(items.length>100000)throw new SpecializedAccountingValidationError([invalid("items","Specialist measurement count exceeds the supported limit.")]);
 const map=new Map<string,{first:WaveDSpecializedIndustryMeasurement;total:bigint;sources:WaveDSpecializedIndustryMeasurement[]}>(),ids=new Set<string>();
 for(const item of items){if(ids.has(item.id))throw new SpecializedAccountingValidationError([invalid("id","Duplicate industry measurement ID.")]);ids.add(item.id);const k=[item.sector,item.factKind,item.measuredAmount.currency.code].join("|");let g=map.get(k);if(!g){g={first:item,total:0n,sources:[]};map.set(k,g);}g.total+=item.measuredAmount.toMinorBigInt();g.sources.push(cloneAndFreeze(item));}
 return Object.freeze([...map.values()].map(g=>Object.freeze({sector:g.first.sector,factKind:g.first.factKind,currencyCode:g.first.measuredAmount.currency.code,totalMinorUnits:g.total.toString(),sources:Object.freeze(g.sources)})));
}

/** Metadata-only framework sources included in the Wave D catalogue. */
export const WAVE_D_SOURCE_REGISTER = Object.freeze({
 reviewDate: WAVE_D_SOURCE_REVIEW_DATE,
 frameworkIds: Object.freeze(WAVE_D_SPECIALIZED_FRAMEWORKS.map(x=>x.id)),
 overlayIds: Object.freeze(WAVE_D_REGULATORY_OVERLAYS.map(x=>x.id)),
});

function cloneWaveDJournalLink(link:SubledgerJournalLink):SubledgerJournalLink{return Object.freeze({...link,amount:cloneMoney(link.amount),journal:Object.freeze({...link.journal}),provenance:cloneAndFreeze(link.provenance),postedBy:Object.freeze({...link.postedBy})});}

import { describe,expect,it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
 createAccountingIdentifier,createEffectiveDatedAccountingPolicy,resolveAccountingPolicySelection,
 createForeignCurrencyExchangeRateQuote,convertForeignCurrencyAmount,calculateForeignCurrencyRemeasurement,
 createIntercompanyBalanceSnapshot,matchIntercompanyBalances,createConsolidationScope,projectConsolidatedBalances,
 createFundDefinition,calculateFundBalance,createGovernmentBudgetControlSnapshot,calculateGovernmentBudgetAvailability,
 findSpecializedFrameworkProfile,findRegulatoryOverlayProfile,createReportingArtifactManifest,
 createSubledgerProvenance,parseAccountingDate,parseAccountingInstant
} from "../../src/index.js";
import type { AccountingSubledgerDomain,GeneralLedgerPosting,SubledgerJournalLink } from "../../src/index.js";
import { phase3Fixture } from "./phase3-fixtures.js";

function source(id:string){
 return createSubledgerProvenance({source:{system:"specialized-accounting-tests",type:"source",identifier:id,version:"1"},recordId:id,recordVersion:1,eventId:id,sourceFingerprint:"fingerprint:"+id,capturedAt:parseAccountingInstant("2026-12-30T10:15:30+08:00"),capturedBy:{id:"specialized-accounting-test",kind:"user"}});
}
function policy(id:string,scopeCode:string){
 return createEffectiveDatedAccountingPolicy({id:"policy:"+id,version:1,code:id.toUpperCase(),title:"Specialized accounting test policy",authority:"Test Authority",authorityKind:"standard-setter",jurisdictionCode:"PH",scopeCode,effectiveFrom:parseAccountingDate("2020-01-01"),effectiveToExclusive:parseAccountingDate("2030-01-01"),sourceReviewedOn:parseAccountingDate("2026-12-30"),sourceReferences:["https://example.org/"+id],implementationStatus:"contract-foundation",limitations:["Caller-supplied policy metadata only."],provenance:source("policy:"+id)});
}
function link(context:ReturnType<typeof phase3Fixture>["context"],domain:AccountingSubledgerDomain,accountId:GeneralLedgerPosting["accountId"],side:"debit"|"credit",minor:string,eventId:string):SubledgerJournalLink{
 const journalId=createAccountingIdentifier("journal","journal:"+eventId),journalLineId=createAccountingIdentifier("journal-line","line:"+eventId);
 return {domain,bookId:context.ledgerBook.id,entityId:context.entity.id,accountingBasisId:context.accountingBasis.id,accountId,side,amount:MajikMoney.fromMinor(minor,"PHP"),currencyCode:"PHP",accountingDate:context.accountingDate,journal:{journalId,journalLineId,postingBatchId:createAccountingIdentifier("posting-batch","batch:"+eventId)},provenance:source(eventId),journalRequestFingerprint:"journal:"+eventId,postedAt:parseAccountingInstant("2026-12-30T13:00:00+08:00"),postedBy:{id:"posting-service",kind:"service"}};
}

describe("Specialized accounting foundations",()=>{
 it("resolves an exact effective policy and rejects an out-of-window date",()=>{
  const p=policy("effective","foreign-currency-accounting");
  expect(resolveAccountingPolicySelection({policy:p,accountingDate:parseAccountingDate("2026-12-30"),jurisdictionCode:"PH",scopeCode:"foreign-currency-accounting"}).policy.version).toBe(1);
  expect(()=>resolveAccountingPolicySelection({policy:p,accountingDate:parseAccountingDate("2030-01-01"),jurisdictionCode:"PH",scopeCode:"foreign-currency-accounting"})).toThrow();
 });
 it("converts FX amounts using rational minor units and explicit rounding",()=>{
  const quote=createForeignCurrencyExchangeRateQuote({id:"fx:1",sourceCurrencyCode:"PHP",targetCurrencyCode:"USD",rateDate:parseAccountingDate("2026-12-30"),kind:"spot",targetMinorNumerator:"1",sourceMinorDenominator:"2",policy:policy("fx","foreign-currency-accounting"),provenance:source("fx:1")});
  const amount=MajikMoney.fromMinor("10001","PHP"),converted=convertForeignCurrencyAmount(amount,quote,"half-up");
  expect(converted.targetAmount.toMinorBigInt()).toBe(5001n);
  const result=calculateForeignCurrencyRemeasurement({id:"position:1",foreignAmount:amount,functionalCarryingAmount:MajikMoney.fromMinor("4900","USD"),measurementDate:parseAccountingDate("2026-01-01"),itemSide:"asset",sourceReference:source("position:1")},converted,"profit-or-loss",parseAccountingDate("2026-12-30"),source("remeasurement:1"));
  expect(result.outcome).toBe("gain");expect(result.differenceAmount.toMinorBigInt()).toBe(101n);
 });
 it("matches reciprocal intercompany balances without auto-netting differences",()=>{
  const {context,chart}=phase3Fixture(),account=chart.accounts.find(x=>x.code==="1010");if(!account)throw new Error("Fixture account missing.");
  const sub=createAccountingIdentifier("entity","entity:subsidiary"),subBook=createAccountingIdentifier("book","book:subsidiary");
  const make=(id:string,entityId:typeof context.entity.id|typeof sub,counterpartyEntityId:typeof context.entity.id|typeof sub,kind:"receivable"|"payable",minor:string)=>createIntercompanyBalanceSnapshot({id,transactionReference:"IC-1",entityId,counterpartyEntityId,bookId:entityId===context.entity.id?context.ledgerBook.id:subBook,accountingBasisId:context.accountingBasis.id,intercompanyAccountId:account.id,kind,amount:MajikMoney.fromMinor(minor,"PHP"),accountingDate:context.accountingDate,dueDate:context.accountingDate,sourceReference:source(id)});
  const left=make("left",context.entity.id,sub,"receivable","10000"),right=make("right",sub,context.entity.id,"payable","10000");
  expect(matchIntercompanyBalances(left,right).status).toBe("matched");
  expect(matchIntercompanyBalances(left,make("right-2",sub,context.entity.id,"payable","9000")).varianceMinorUnits).toBe("-1000");
 });
 it("projects group balances only with pre-applied scope method and posted elimination evidence",()=>{
  const {context,chart}=phase3Fixture(),account=chart.accounts.find(x=>x.code==="1010");if(!account)throw new Error("Fixture account missing.");
  const subsidiary=createAccountingIdentifier("entity","entity:subsidiary"),subsidiaryBook=createAccountingIdentifier("book","book:subsidiary");
  const groupPolicy=policy("consolidation","consolidation-accounting");
  const scope=createConsolidationScope({id:"group:2026",parentEntityId:context.entity.id,consolidationBookId:context.ledgerBook.id,consolidationBasisId:context.accountingBasis.id,reportingCurrencyCode:"PHP",periodStartDateInclusive:context.accountingPeriod.startDateInclusive,periodEndDateExclusive:context.accountingPeriod.endDateExclusive,asOfDate:context.accountingDate,entities:[{entityId:context.entity.id,bookId:context.ledgerBook.id,accountingBasisId:context.accountingBasis.id,method:"full",ownershipPercentageBasisPoints:10000,effectiveFrom:parseAccountingDate("2026-01-01"),sourceReference:source("parent")},{entityId:subsidiary,bookId:subsidiaryBook,accountingBasisId:context.accountingBasis.id,method:"full",ownershipPercentageBasisPoints:10000,effectiveFrom:parseAccountingDate("2026-01-01"),sourceReference:source("subsidiary")}],policy:groupPolicy,provenance:source("group")});
  const component={id:"component:cash",entityId:subsidiary,sourceBookId:subsidiaryBook,sourceBasisId:context.accountingBasis.id,sourceAccountId:account.id,consolidationAccountId:account.id,sourceCurrencyCode:"PHP" as const,sourceBalanceMinorUnits:"10000",reportingCurrencyCode:"PHP" as const,translatedBalanceMinorUnits:"10000",scopeMethodApplied:true,accountingDate:context.accountingDate,sourceReference:source("component")};
  const elimination={id:"elim:1",consolidationAccountId:account.id,signedAmountMinorUnits:"-2000",sourceEntityIds:[context.entity.id,subsidiary],sourceReference:source("elim"),journalLink:link(context,"consolidation-accounting",account.id,"credit","2000","elim")};
  const [row]=projectConsolidatedBalances(scope,[component],[elimination]);expect(row?.consolidatedBalanceMinorUnits).toBe("8000");expect(row?.eliminationSources).toHaveLength(1);
 });
 it("calculates fund and government budget balances and exposes date-aware source catalogues",()=>{
  const {context,chart}=phase3Fixture(),account=chart.accounts.find(x=>x.code==="1010");if(!account)throw new Error("Fixture account missing.");
  const fund=createFundDefinition({id:"fund:1",entityId:context.entity.id,bookId:context.ledgerBook.id,accountingBasisId:context.accountingBasis.id,controlAccountId:account.id,restriction:"donor-restricted",openingBalance:MajikMoney.fromMinor("10000","PHP"),restrictionReference:"grant:1",policy:policy("fund","fund-accounting"),provenance:source("fund:1")});
  const movement={id:"fund-in:1",kind:"contribution" as const,amount:MajikMoney.fromMinor("2500","PHP"),accountingDate:context.accountingDate,journalLink:link(context,"fund-accounting",account.id,"debit","2500","fund-in:1"),sourceReference:source("fund-in:1")};
  expect(calculateFundBalance(fund,[movement],context.accountingDate).closingBalanceMinorUnits).toBe("12500");
  const budget=createGovernmentBudgetControlSnapshot({id:"budget:1",agencyReference:"AGENCY",entityId:context.entity.id,bookId:context.ledgerBook.id,accountingBasisId:context.accountingBasis.id,authorityReference:"GAA-2026",appropriation:MajikMoney.fromMinor("10000","PHP"),allotment:MajikMoney.fromMinor("8000","PHP"),obligation:MajikMoney.fromMinor("6000","PHP"),disbursement:MajikMoney.fromMinor("3000","PHP"),asOfDate:context.accountingDate,policy:policy("government","government-accounting"),sourceReference:source("budget:1")});
  expect(calculateGovernmentBudgetAvailability(budget).unobligatedAllotmentMinorUnits).toBe("2000");
  expect(findSpecializedFrameworkProfile("PH-COOP-PFRF-2022-25")?.effectiveDateModel).toBe("publication-and-filing-dependent");
  expect(findRegulatoryOverlayProfile("PH-IC-CL-2025-04-PFRS17-AFS")?.effectiveFrom).toBe("2027-01-01");
  const manifest=createReportingArtifactManifest({id:"manifest:1",kind:"regulatory-schedule",artifactSystem:"test",artifactReference:"report:1",mediaType:"application/pdf",contentFingerprint:"sha256:report",jurisdictionCode:"PH",periodStartDateInclusive:context.accountingPeriod.startDateInclusive,periodEndDateExclusive:context.accountingPeriod.endDateExclusive,asOfDate:context.accountingDate,generatedAt:"2026-12-30T15:00:00+08:00",regulatoryOverlayId:"PH-IC-CL-2025-04-PFRS17-AFS",policyReferences:["policy:1"],sourceReferences:[source("report:source")],status:"prepared",limitations:["Not submitted or approved by a regulator."]});
  expect(manifest.status).toBe("prepared");
 });
});

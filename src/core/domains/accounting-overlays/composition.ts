import { cloneAndFreeze } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingValidationIssue } from "../common/types.js";
import { createAccountingFrameworkProfile } from "../framework-support/factory.js";
import type { AccountingFrameworkProfile } from "../framework-support/types.js";
import { createJurisdictionRegistry, resolveJurisdictionPath, createAccountingPackManifest } from "../jurisdiction-and-packs/factory.js";
import { createAuthoritySourceRegistry } from "../jurisdiction-and-packs/authority-sources.js";
import { createPackApplicabilityRuleSet } from "../jurisdiction-and-packs/applicability.js";
import { createPackConformanceSuite } from "../jurisdiction-and-packs/conformance.js";
import type { AuthoritySourceVersionReference, PackApplicabilityRuleSet, PackConformanceSuite } from "../jurisdiction-and-packs/wave-f-types.js";
import type { AccountingPackManifest, JurisdictionDefinition, JurisdictionRelationship } from "../jurisdiction-and-packs/types.js";
import { AccountingOverlayValidationError } from "./errors.js";
import { createAccountingOverlayDefinition } from "./factory.js";
import type { AccountingOverlayCompositionQuery, AccountingOverlayCompositionSnapshot, AccountingOverlayContribution, AccountingOverlayDefinition, AccountingOverlayPackBlueprint, AccountingOverlayReference } from "./types.js";

/** Resolves exact parent versions and returns a validated, immutable overlay composition. */
export function composeAccountingOverlays(available:readonly AccountingOverlayDefinition[],query:AccountingOverlayCompositionQuery):AccountingOverlayCompositionSnapshot {
  const issues:AccountingValidationIssue[]=[];
  if (!Array.isArray(query.overlayReferences) || query.overlayReferences.length===0) issues.push({code:"required",path:"overlayReferences",message:"Select at least one exact overlay version."});
  if (!isValidAccountingDate(query.reportingPeriodStartDate)) issues.push({code:"invalid-format",path:"reportingPeriodStartDate",message:"Start date is invalid."});
  if (!isValidAccountingDate(query.reportingPeriodEndDateExclusive) || query.reportingPeriodEndDateExclusive<=query.reportingPeriodStartDate) issues.push({code:"inconsistent",path:"reportingPeriodEndDateExclusive",message:"End date must follow the start date."});
  if (query.countryCode!==undefined && !/^[A-Z]{2}$/.test(query.countryCode)) issues.push({code:"invalid-format",path:"countryCode",message:"Country code must be ISO alpha-2."});
  if (issues.length) throw new AccountingOverlayValidationError(issues);

  const byVersion=new Map<string,AccountingOverlayDefinition>();
  available.forEach((input,index)=>{
    const overlay=createAccountingOverlayDefinition(input),key=overlayKey(overlay.id,overlay.version);
    if (byVersion.has(key)) issues.push({code:"duplicate",path:"available["+index+"]",message:"Overlay ID/version must be unique."});
    byVersion.set(key,overlay);
  });
  if (issues.length) throw new AccountingOverlayValidationError(issues);

  const resolved:AccountingOverlayDefinition[]=[],visiting=new Set<string>(),visited=new Set<string>(),versions=new Map<string,number>();
  const visit=(ref:AccountingOverlayReference,path:string):void=>{
    const key=overlayKey(ref.id,ref.version);
    if (visited.has(key)) return;
    if (visiting.has(key)) { issues.push({code:"circular-reference",path,message:"Overlay graph contains a cycle."}); return; }
    const item=byVersion.get(key);
    if (!item) { issues.push({code:"missing-reference",path,message:"Exact overlay dependency missing: "+key}); return; }
    const prior=versions.get(item.id);
    if (prior!==undefined && prior!==item.version) { issues.push({code:"inconsistent",path,message:"Two versions of one overlay cannot be composed."}); return; }
    versions.set(item.id,item.version);
    visiting.add(key);
    item.extends.forEach((parent,index)=>visit(parent,path+".extends["+index+"]"));
    visiting.delete(key); visited.add(key); resolved.push(item);
  };
  const selected=new Set<string>();
  query.overlayReferences.forEach((ref,index)=>{
    const key=overlayKey(ref.id,ref.version);
    if (selected.has(key)) issues.push({code:"duplicate",path:"overlayReferences["+index+"]",message:"Overlay selected more than once."});
    selected.add(key); visit(ref,"overlayReferences["+index+"]");
  });
  if (issues.length) throw new AccountingOverlayValidationError(issues);

  resolved.forEach((item,index)=>{
    if (item.effectiveFrom!==undefined && query.reportingPeriodStartDate<item.effectiveFrom) issues.push({code:"out-of-range",path:"overlays["+index+"].effectiveFrom",message:"Reporting period starts before overlay effective date."});
    if (item.effectiveToExclusive!==undefined && query.reportingPeriodEndDateExclusive>item.effectiveToExclusive) issues.push({code:"out-of-range",path:"overlays["+index+"].effectiveToExclusive",message:"Reporting period ends after overlay effective window."});
  });
  const countries=[...new Set(resolved.map(item=>item.countryCode).filter((code):code is string=>code!==undefined && code!=="GLOBAL"))];
  if (countries.length>1) issues.push({code:"inconsistent",path:"overlays.countryCode",message:"Composition spans multiple country scopes."});
  if (query.countryCode!==undefined && countries.some(code=>code!==query.countryCode)) issues.push({code:"inconsistent",path:"countryCode",message:"Selected overlays do not match requested country."});
  if (issues.length) throw new AccountingOverlayValidationError(issues);

  const contributions:readonly AccountingOverlayContribution[]=resolved.map(item=>item.contribution);
  const jurisdictions=contributions.flatMap(item=>[...(item.jurisdictionDefinitions??[])]);
  const relationships=contributions.flatMap(item=>[...(item.jurisdictionRelationships??[])]);
  const profiles=contributions.flatMap(item=>[...(item.frameworkProfiles??[])]);
  const registries=contributions.flatMap(item=>[...(item.authoritySourceRegistries??[])]);
  const authorityRefs=contributions.flatMap(item=>[...(item.authoritySourceReferences??[])]);
  const manifests=contributions.flatMap(item=>[...(item.packManifests??[])]);
  const blueprints=contributions.flatMap(item=>[...(item.packBlueprints??[])]);
  const ruleSets=contributions.flatMap(item=>[...(item.applicabilityRuleSets??[])]);
  const suites=contributions.flatMap(item=>[...(item.conformanceSuites??[])]);
  const jurisdictionRegistry=jurisdictions.length ? createJurisdictionRegistry({jurisdictions,relationships}) : undefined;
  if (resolved.some(item=>item.targetJurisdiction!==undefined)) {
    if (!jurisdictionRegistry) issues.push({code:"missing-reference",path:"targetJurisdiction",message:"Territory/subnational overlay requires a jurisdiction registry contribution."});
    else resolved.forEach((item,index)=>{
      if (!item.targetJurisdiction) return;
      const ancestry=resolveJurisdictionPath(jurisdictionRegistry,{jurisdictionId:item.targetJurisdiction.id,version:item.targetJurisdiction.version,asOfDate:query.reportingPeriodStartDate});
      if (ancestry.some(node=>node.effectiveFrom>query.reportingPeriodStartDate || (node.effectiveToExclusive!==undefined && query.reportingPeriodEndDateExclusive>node.effectiveToExclusive))) issues.push({code:"out-of-range",path:"overlays["+index+"].targetJurisdiction",message:"Target ancestry must cover the complete reporting period."});
    });
  }

  const validProfiles=profiles.map(createAccountingFrameworkProfile);
  const validRegistries=registries.map(createAuthoritySourceRegistry);
  const validManifests=manifests.map(createAccountingPackManifest);
  const validRules=ruleSets.map(createPackApplicabilityRuleSet);
  const validSuites=suites.map(createPackConformanceSuite);
  assertUnique(validProfiles,"frameworkProfiles");
  assertUnique(validRegistries,"authoritySourceRegistries");
  assertUnique(validManifests,"packManifests");
  assertUnique(validRules,"applicabilityRuleSets");
  assertUnique(validSuites,"conformanceSuites");

  const sourceMap=new Map<string,AuthoritySourceVersionReference>();
  validRegistries.forEach((registry,index)=>registry.records.forEach((record,recordIndex)=>{
    const ref={id:record.id,version:record.version},key=sourceKey(ref);
    if (sourceMap.has(key)) issues.push({code:"duplicate",path:"authoritySourceRegistries["+index+"].records["+recordIndex+"]",message:"Source ID/version duplicated across composed registries."});
    else sourceMap.set(key,ref);
  }));
  const references=[...authorityRefs,...blueprints.flatMap(pack=>[...pack.sourceRecords]),...validRules.flatMap(rule=>[...rule.authoritySources]),...validSuites.flatMap(suite=>[...suite.authoritySources])];
  references.forEach((ref,index)=>{if (!sourceMap.has(sourceKey(ref))) issues.push({code:"missing-reference",path:"authoritySourceReferences["+index+"]",message:"Exact authority source version is absent from the composition."});});
  assertUniqueBlueprints(blueprints,issues);
  if (issues.length) throw new AccountingOverlayValidationError(issues);

  const snapshot:AccountingOverlayCompositionSnapshot={
    selectedOverlayReferences:[...query.overlayReferences],
    resolvedOverlayReferences:resolved.map(item=>({id:item.id,version:item.version})),
    ...(query.countryCode===undefined?(countries[0]===undefined?{}:{countryCode:countries[0]}):{countryCode:query.countryCode}),
    reportingPeriodStartDate:query.reportingPeriodStartDate,
    reportingPeriodEndDateExclusive:query.reportingPeriodEndDateExclusive,
    ...(jurisdictionRegistry===undefined?{}:{jurisdictionRegistry}),
    frameworkProfiles:validProfiles,
    authoritySourceRegistries:validRegistries,
    authoritySourceReferences:[...sourceMap.values()],
    packManifests:validManifests,
    packBlueprints:blueprints,
    applicabilityRuleSets:validRules,
    conformanceSuites:validSuites,
    limitations:resolved.flatMap(item=>[...item.limitations]),
  };
  return cloneAndFreeze(snapshot);
}
function assertUnique(values:readonly {readonly id:string;readonly version:number}[],path:string):void {
  const seen=new Map<string,number>();
  values.forEach((item,index)=>{
    const previous=seen.get(item.id);
    if (previous!==undefined) throw new AccountingOverlayValidationError([{code:"duplicate",path:path+"["+index+"]",message:previous===item.version?"Duplicate component ID/version.":"Cannot compose multiple versions of one component identity."}]);
    seen.set(item.id,item.version);
  });
}
function assertUniqueBlueprints(values:readonly AccountingOverlayPackBlueprint[],issues:AccountingValidationIssue[]):void {
  const seen=new Set<string>();
  values.forEach((item,index)=>{const key=item.code+"@"+item.packVersion;if(seen.has(key))issues.push({code:"duplicate",path:"packBlueprints["+index+"]",message:"Pack blueprint code/version is duplicated."});seen.add(key);});
}
function overlayKey(id:string,version:number):string{return id+"@"+version;}
function sourceKey(ref:{readonly id:string;readonly version:number}):string{return ref.id+"@"+ref.version;}

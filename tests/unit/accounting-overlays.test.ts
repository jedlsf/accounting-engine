import { describe, expect, it } from "vitest";
import { createAccountingIdentifier } from "../../src/core/common/identifiers.js";
import { parseAccountingDate } from "../../src/core/common/dates.js";
import { ACCOUNTING_OVERLAY_CATALOG, PHILIPPINES_BSP_OVERLAY, PHILIPPINES_PFRS_OVERLAY } from "../../src/core/domains/accounting-overlays/catalog.js";
import { composeAccountingOverlays } from "../../src/core/domains/accounting-overlays/composition.js";
import { createAccountingOverlayDefinition } from "../../src/core/domains/accounting-overlays/factory.js";
import { AccountingOverlayValidationError } from "../../src/core/domains/accounting-overlays/errors.js";
import type { AccountingOverlayDefinition, AccountingOverlayReference } from "../../src/core/domains/accounting-overlays/types.js";

function makeOverlay(code:string,parents:readonly AccountingOverlayReference[]=[],window?:{readonly from?:string;readonly to?:string}):AccountingOverlayDefinition {
  return createAccountingOverlayDefinition({
    id:createAccountingIdentifier("accounting-overlay","accounting-overlay:"+code),
    code,name:code,kind:code==="ROOT"?"base":"jurisdiction",version:1,
    ...(code==="ROOT"?{}:{countryCode:"US"}),
    extends:parents,
    ...(window?.from===undefined?{}:{effectiveFrom:parseAccountingDate(window.from)}),
    ...(window?.to===undefined?{}:{effectiveToExclusive:parseAccountingDate(window.to)}),
    sourceReferences:[],limitations:[],contribution:{},
  });
}
const ref=(overlay:AccountingOverlayDefinition):AccountingOverlayReference=>({id:overlay.id,version:overlay.version});
const period={reportingPeriodStartDate:parseAccountingDate("2027-01-01"),reportingPeriodEndDateExclusive:parseAccountingDate("2028-01-01")};

describe("accounting overlays",()=>{
  it("resolves exact dependencies in deterministic parent-first order",()=>{
    const root=makeOverlay("ROOT"),country=makeOverlay("US", [ref(root)]),child=makeOverlay("US-REG", [ref(country)]);
    const result=composeAccountingOverlays([root,country,child],{...period,countryCode:"US",overlayReferences:[ref(child)]});
    expect(result.resolvedOverlayReferences).toEqual([ref(root),ref(country),ref(child)]);
  });
  it("does not substitute a different version for a missing parent version",()=>{
    const root=makeOverlay("ROOT"),v2=createAccountingOverlayDefinition({...root,version:2}),child=makeOverlay("US-CHILD",[{id:root.id,version:1}]);
    expect(()=>composeAccountingOverlays([v2,child],{...period,overlayReferences:[ref(child)]})).toThrow(AccountingOverlayValidationError);
  });
  it.each(["authority","regulatory","recordkeeping"] as const)("requires authorityCode for %s overlays",kind=>{
    expect(()=>createAccountingOverlayDefinition({
      id:createAccountingIdentifier("accounting-overlay","accounting-overlay:"+kind),
      code:"OVERLAY-AUTHORITY",name:"Authority overlay",kind,version:1,
      extends:[],sourceReferences:[],limitations:[],contribution:{},
    })).toThrow(AccountingOverlayValidationError);
  });
  it("rejects circular dependencies",()=>{
    const aId=createAccountingIdentifier("accounting-overlay","accounting-overlay:OVERLAY-A");
    const bId=createAccountingIdentifier("accounting-overlay","accounting-overlay:OVERLAY-B");
    const a=createAccountingOverlayDefinition({id:aId,code:"OVERLAY-A",name:"A",kind:"jurisdiction",countryCode:"US",version:1,extends:[{id:bId,version:1}],sourceReferences:[],limitations:[],contribution:{}});
    const b=createAccountingOverlayDefinition({id:bId,code:"OVERLAY-B",name:"B",kind:"jurisdiction",countryCode:"US",version:1,extends:[{id:aId,version:1}],sourceReferences:[],limitations:[],contribution:{}});
    expect(()=>composeAccountingOverlays([a,b],{...period,overlayReferences:[ref(a)]})).toThrow(AccountingOverlayValidationError);
  });
  it("requires the reporting period to fit the overlay window",()=>{
    const root=makeOverlay("ROOT"),country=makeOverlay("US",[ref(root)],{from:"2027-01-01",to:"2027-07-01"});
    expect(()=>composeAccountingOverlays([root,country],{...period,overlayReferences:[ref(country)]})).toThrow(AccountingOverlayValidationError);
  });
  it("composes PH PFRS and BSP without implicitly selecting SEC",()=>{
    const result=composeAccountingOverlays(ACCOUNTING_OVERLAY_CATALOG,{...period,countryCode:"PH",overlayReferences:[ref(PHILIPPINES_PFRS_OVERLAY),ref(PHILIPPINES_BSP_OVERLAY)]});
    expect(result.frameworkProfiles.some(profile=>profile.code==="PH-PFRS-AS")).toBe(true);
    expect(result.packBlueprints.some(pack=>pack.code==="PH-BSP-BANK-FRP")).toBe(true);
    expect(result.packBlueprints.some(pack=>pack.code.startsWith("PH-SEC"))).toBe(false);
    expect(result.authoritySourceRegistries).toHaveLength(1);
    expect(result.authoritySourceRegistries[0]?.records.every(record=>record.currentness==="revalidation-required")).toBe(true);
  });
});

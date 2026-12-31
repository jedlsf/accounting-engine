import { createAccountingIdentifier } from "../common/identifiers.js";
import { ACCOUNTING_FRAMEWORK_PROFILE_CATALOG } from "../framework-support/catalog.js";
import { PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS, PHILIPPINES_AUTHORITY_SOURCE_REGISTRY } from "../jurisdiction-and-packs/philippines-catalog.js";
import type { AuthoritySourceVersionReference, PhilippineAccountingPackBlueprint } from "../jurisdiction-and-packs/wave-f-types.js";
import { BaseAccountingOverlay, BaseAuthorityOverlay, BaseCountryOverlay, BaseFrameworkOverlay, BaseRecordkeepingOverlay, BaseRegulatoryOverlay } from "./base-overlay.js";
import type { AccountingOverlayDefinition } from "./types.js";

function id(code:string):AccountingOverlayDefinition["id"] { return createAccountingIdentifier("accounting-overlay","accounting-overlay:"+code); }
function ref(item:AccountingOverlayDefinition) { return Object.freeze({id:item.id,version:item.version}); }
function sources(codes:readonly string[]) {
  return Object.freeze(PHILIPPINES_AUTHORITY_SOURCE_REGISTRY.records.filter(record=>codes.includes(record.authorityCode)).map(record=>Object.freeze({system:"accounting-engine-authority-source-registry",type:"authority-source-record",identifier:record.id,version:String(record.version)})));
}
function sourceVersions(codes:readonly string[]):readonly AuthoritySourceVersionReference[] {
  return Object.freeze(PHILIPPINES_AUTHORITY_SOURCE_REGISTRY.records.filter(record=>codes.includes(record.authorityCode)).map(record=>Object.freeze({id:record.id,version:record.version})));
}
function blueprints(prefix:string):readonly PhilippineAccountingPackBlueprint[] {
  return Object.freeze(PHILIPPINES_ACCOUNTING_PACK_BLUEPRINTS.filter(pack=>pack.code.startsWith(prefix)));
}
class SharedRoot extends BaseAccountingOverlay {
  public constructor() { super({id:id("GLOBAL-BASE"),code:"GLOBAL-BASE",name:"Shared Accounting Overlay Base",kind:"base",version:1,extends:[],sourceReferences:[],limitations:["Shared contract only; no default jurisdiction or accounting framework is imposed."],contribution:{}}); }
}
class GlobalIFRS extends BaseFrameworkOverlay {
  public constructor() { super({id:id("GLOBAL-IFRS-AS"),code:"GLOBAL-IFRS-AS",name:"Global IFRS Accounting Standards Reference",countryCode:"GLOBAL",version:1,extends:[ref(GLOBAL_ACCOUNTING_OVERLAY)],sourceReferences:[],limitations:["International metadata is not an automatic local adoption or applicability decision."],contribution:{frameworkProfiles:ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.filter(profile=>profile.jurisdictionCode==="GLOBAL")}}); }
}
class PhilippinesCountry extends BaseCountryOverlay {
  public constructor() { super({id:id("PH-COUNTRY"),code:"PH-COUNTRY",name:"Philippines Country Overlay",version:1,extends:[ref(GLOBAL_ACCOUNTING_OVERLAY)],sourceReferences:[],limitations:["Country identity/source discovery only; frameworks and authority layers are independently selectable."],contribution:{authoritySourceRegistries:[PHILIPPINES_AUTHORITY_SOURCE_REGISTRY]}}, "PH"); }
}
class PhilippinesPFRS extends BaseFrameworkOverlay {
  public constructor() { super({id:id("PH-PFRS"),code:"PH-PFRS",name:"Philippine PFRS Framework Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["FSRSC"]),limitations:["Profiles remain metadata-only; standard adoption dates and entity eligibility require source-backed review.","No accounting treatments, transition adjustments or disclosure completeness are implemented."],contribution:{frameworkProfiles:ACCOUNTING_FRAMEWORK_PROFILE_CATALOG.filter(profile=>profile.jurisdictionCode==="PH"),authoritySourceReferences:sourceVersions(["FSRSC"]),packBlueprints:blueprints("PH-PFRS")}}); }
}
class PhilippinesSEC extends BaseRegulatoryOverlay {
  public constructor(){super({id:id("PH-SEC"),code:"PH-SEC",name:"Philippines Securities and Exchange Commission Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["SEC"]),limitations:["Filing deadlines, amendments, entity scope and forms require period-specific review; no filing integration or audit opinion is implied."],contribution:{authoritySourceReferences:sourceVersions(["SEC"]),packBlueprints:blueprints("PH-SEC")}},"SEC");}
}
class PhilippinesBSP extends BaseRegulatoryOverlay {
  public constructor(){super({id:id("PH-BSP"),code:"PH-BSP",name:"Philippines Bangko Sentral ng Pilipinas Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["BSP"]),limitations:["Prudential reporting is separate from framework selection; institution class and schedule applicability require review."],contribution:{authoritySourceReferences:sourceVersions(["BSP"]),packBlueprints:blueprints("PH-BSP")}},"BSP");}
}
class PhilippinesIC extends BaseRegulatoryOverlay {
  public constructor(){super({id:id("PH-IC"),code:"PH-IC",name:"Philippines Insurance Commission Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["IC"]),limitations:["Insurer/reinsurer and HMO scope remain distinct; date conflicts require signed-instrument review."],contribution:{authoritySourceReferences:sourceVersions(["IC"]),packBlueprints:blueprints("PH-IC")}},"IC");}
}
class PhilippinesCDA extends BaseAuthorityOverlay {
  public constructor(){super({id:id("PH-CDA"),code:"PH-CDA",name:"Philippines Cooperative Development Authority Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["CDA"]),limitations:["Cooperative frameworks and charts remain distinct from corporate PFRS; entity class/exclusions require current review."],contribution:{authoritySourceReferences:sourceVersions(["CDA"]),packBlueprints:blueprints("PH-CDA")}},"CDA");}
}
class PhilippinesCOA extends BaseAuthorityOverlay {
  public constructor(){super({id:id("PH-COA"),code:"PH-COA",name:"Philippines Commission on Audit and Public-Sector Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["COA"]),limitations:["IPSAS/PAG, NGA and LGU requirements are distinct; entity classification/current guidance require qualified review."],contribution:{authoritySourceReferences:sourceVersions(["COA"]),packBlueprints:blueprints("PH-COA")}},"COA");}
}
class PhilippinesBIR extends BaseRecordkeepingOverlay {
  public constructor(){super({id:id("PH-BIR"),code:"PH-BIR",name:"Philippines Bureau of Internal Revenue Recordkeeping Overlay",countryCode:"PH",version:1,extends:[ref(PHILIPPINES_COUNTRY_OVERLAY)],sourceReferences:sources(["BIR"]),limitations:["Recordkeeping is separate from framework selection; tax computation, invoice issuance, returns and filing remain outside this module."],contribution:{authoritySourceReferences:sourceVersions(["BIR"]),packBlueprints:blueprints("PH-BIR")}},"BIR");}
}
/** Shared root overlay; it contributes no country-specific legal requirements. */
export const GLOBAL_ACCOUNTING_OVERLAY=new SharedRoot().build();
/** International IFRS reference overlay, not a local adoption decision. */
export const GLOBAL_IFRS_FRAMEWORK_OVERLAY=new GlobalIFRS().build();
/** Philippines country base and bundled authority-source registry. */
export const PHILIPPINES_COUNTRY_OVERLAY=new PhilippinesCountry().build();
/** Philippine PFRS framework-profile contribution. */
export const PHILIPPINES_PFRS_OVERLAY=new PhilippinesPFRS().build();
/** SEC-specific Philippine reporting and filing metadata. */
export const PHILIPPINES_SEC_OVERLAY=new PhilippinesSEC().build();
/** BSP-specific Philippine prudential reporting metadata. */
export const PHILIPPINES_BSP_OVERLAY=new PhilippinesBSP().build();
/** Insurance Commission-specific insurer and HMO metadata. */
export const PHILIPPINES_INSURANCE_COMMISSION_OVERLAY=new PhilippinesIC().build();
/** CDA-specific cooperative accounting and reporting metadata. */
export const PHILIPPINES_CDA_OVERLAY=new PhilippinesCDA().build();
/** COA and Philippine public-sector accounting/reporting metadata. */
export const PHILIPPINES_COA_OVERLAY=new PhilippinesCOA().build();
/** BIR statutory and tax recordkeeping metadata. */
export const PHILIPPINES_BIR_OVERLAY=new PhilippinesBIR().build();
/** Independently selectable country and authority overlays for the Philippines. */
export const PHILIPPINES_OVERLAY_CATALOG:readonly AccountingOverlayDefinition[]=Object.freeze([PHILIPPINES_COUNTRY_OVERLAY,PHILIPPINES_PFRS_OVERLAY,PHILIPPINES_SEC_OVERLAY,PHILIPPINES_BSP_OVERLAY,PHILIPPINES_INSURANCE_COMMISSION_OVERLAY,PHILIPPINES_CDA_OVERLAY,PHILIPPINES_COA_OVERLAY,PHILIPPINES_BIR_OVERLAY]);
/** Bundled global root, international reference and Philippines overlay graph. */
export const ACCOUNTING_OVERLAY_CATALOG:readonly AccountingOverlayDefinition[]=Object.freeze([GLOBAL_ACCOUNTING_OVERLAY,GLOBAL_IFRS_FRAMEWORK_OVERLAY,...PHILIPPINES_OVERLAY_CATALOG]);

import type { JurisdictionParentReference } from "../jurisdiction-and-packs/types.js";
import { createAccountingOverlayDefinition } from "./factory.js";
import type { AccountingOverlayDefinition, AccountingOverlayDefinitionInput } from "./types.js";

/** Provider-neutral abstract root for every country, territory and regulatory overlay. */
export abstract class BaseAccountingOverlay {
  protected constructor(private readonly definition: AccountingOverlayDefinitionInput) {}
  public build(): AccountingOverlayDefinition { return createAccountingOverlayDefinition(this.definition); }
}
export abstract class BaseJurisdictionOverlay extends BaseAccountingOverlay {
  protected constructor(input: Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode">,countryCode:string) {
    super({...input,kind:"jurisdiction",countryCode});
  }
}
export abstract class BaseCountryOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode">,countryCode:string) {
    if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Country overlay requires ISO alpha-2.");
    super(input,countryCode);
  }
}
export abstract class BaseSubnationalOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode"|"targetJurisdiction">,countryCode:string,targetJurisdiction:JurisdictionParentReference) {
    super({...input,targetJurisdiction},countryCode);
  }
}
export abstract class BaseTerritoryOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode"|"targetJurisdiction">,countryCode:string,targetJurisdiction:JurisdictionParentReference) {
    super({...input,targetJurisdiction},countryCode);
  }
}
export abstract class BaseFrameworkOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"framework"}); }
}
export abstract class BaseAuthorityOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"authority",authorityCode}); }
}
export abstract class BaseRegulatoryOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"regulatory",authorityCode}); }
}
export abstract class BaseRecordkeepingOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"recordkeeping",authorityCode}); }
}
export abstract class BaseIndustryOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"industry"}); }
}
export abstract class BaseReportingExportOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"reporting-export"}); }
}

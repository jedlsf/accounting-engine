import type { JurisdictionParentReference } from "../jurisdiction-and-packs/types.js";
import { createAccountingOverlayDefinition } from "./factory.js";
import type { AccountingOverlayDefinition, AccountingOverlayDefinitionInput } from "./types.js";

/** Provider-neutral abstract root for every country, territory and regulatory overlay. */
/** Shared abstract root used by all accounting jurisdiction and requirement overlays. */
export abstract class BaseAccountingOverlay {
  protected constructor(private readonly definition: AccountingOverlayDefinitionInput) {}
  /** Validates and returns a detached immutable definition. */
  public build(): AccountingOverlayDefinition { return createAccountingOverlayDefinition(this.definition); }
}
/** Base for an overlay scoped to a sovereign country or one of its jurisdictions. */
export abstract class BaseJurisdictionOverlay extends BaseAccountingOverlay {
  protected constructor(input: Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode">,countryCode:string) {
    super({...input,kind:"jurisdiction",countryCode});
  }
}
/** Base for a country overlay identified by ISO 3166-1 alpha-2. */
export abstract class BaseCountryOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode">,countryCode:string) {
    if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Country overlay requires ISO alpha-2.");
    super(input,countryCode);
  }
}
/** Base for a subnational overlay targeting an exact jurisdiction registry version. */
export abstract class BaseSubnationalOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode"|"targetJurisdiction">,countryCode:string,targetJurisdiction:JurisdictionParentReference) {
    super({...input,targetJurisdiction},countryCode);
  }
}
/** Base for a dependent-territory overlay targeting an exact jurisdiction version. */
export abstract class BaseTerritoryOverlay extends BaseJurisdictionOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"countryCode"|"targetJurisdiction">,countryCode:string,targetJurisdiction:JurisdictionParentReference) {
    super({...input,targetJurisdiction},countryCode);
  }
}
/** Base for framework profiles and domestic adoption contributions. */
export abstract class BaseFrameworkOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"framework"}); }
}
/** Base for authority-issued standards and public-sector requirements. */
export abstract class BaseAuthorityOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"authority",authorityCode}); }
}
/** Base for prudential and regulator-specific requirements. */
export abstract class BaseRegulatoryOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"regulatory",authorityCode}); }
}
/** Base for statutory and tax recordkeeping requirements. */
export abstract class BaseRecordkeepingOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind"|"authorityCode">,authorityCode:string) { super({...input,kind:"recordkeeping",authorityCode}); }
}
/** Base for industry-specific accounting and reporting extensions. */
export abstract class BaseIndustryOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"industry"}); }
}
/** Base for jurisdiction-specific report formats and export obligations. */
export abstract class BaseReportingExportOverlay extends BaseAccountingOverlay {
  protected constructor(input:Omit<AccountingOverlayDefinitionInput,"kind">) { super({...input,kind:"reporting-export"}); }
}

import { createDisclosureAssembly } from "../../domains/notes-and-disclosures/factory.js";
import { assessDisclosureCoverage } from "../../domains/notes-and-disclosures/requirements.js";
import type { DisclosureAssembly, DisclosureAssemblyInput } from "../../domains/notes-and-disclosures/types.js";
import type {
  DisclosureCoverageAssessment,
  DisclosureCoverageAssessmentInput,
} from "../../domains/notes-and-disclosures/requirements.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Disclosure assembly and explicit requirement-set coverage facade. */
export class AccountingEngineDisclosuresService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Creates and persists a source-linked disclosure assembly for one exact projection column. */
  public createAssembly(input: DisclosureAssemblyInput): Promise<DisclosureAssembly> {
    return runAccountingEngineOperation(this.context, "disclosures.createAssembly", async () => {
      const assembly = createDisclosureAssembly(input);
      return this.context.store.reporting.disclosureAssemblies.create(assembly);
    });
  }

  /** Assesses only the exact caller-supplied requirement set and persists the assessment. */
  public assessCoverage(input: DisclosureCoverageAssessmentInput): Promise<DisclosureCoverageAssessment> {
    return runAccountingEngineOperation(this.context, "disclosures.assessCoverage", async () => {
      const assessment = assessDisclosureCoverage(input);
      return this.context.store.reporting.disclosureAssessments.create(assessment);
    });
  }

  /** Reads one exact immutable disclosure-assembly version. */
  public getAssembly(id: DisclosureAssembly["id"], version: number): Promise<DisclosureAssembly> {
    return runAccountingEngineOperation(this.context, "disclosures.getAssembly", async () => {
      const assembly = await this.context.store.reporting.disclosureAssemblies.get(id, version);
      if (assembly === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact disclosure-assembly version was not found.", id);
      }
      return assembly;
    });
  }

  /** Reads the latest stored disclosure-assembly version for one identity. */
  public getLatestAssembly(id: DisclosureAssembly["id"]): Promise<DisclosureAssembly> {
    return runAccountingEngineOperation(this.context, "disclosures.getLatestAssembly", async () => {
      const assembly = await this.context.store.reporting.disclosureAssemblies.getLatest(id);
      if (assembly === undefined) {
        throw new AccountingEngineServiceError("not-found", "The disclosure assembly was not found.", id);
      }
      return assembly;
    });
  }

  /** Reads one exact immutable coverage-assessment version. */
  public getAssessment(
    id: DisclosureCoverageAssessment["id"],
    version: number,
  ): Promise<DisclosureCoverageAssessment> {
    return runAccountingEngineOperation(this.context, "disclosures.getAssessment", async () => {
      const assessment = await this.context.store.reporting.disclosureAssessments.get(id, version);
      if (assessment === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact disclosure-assessment version was not found.", id);
      }
      return assessment;
    });
  }

  /** Reads the latest stored disclosure coverage assessment for one identity. */
  public getLatestAssessment(id: DisclosureCoverageAssessment["id"]): Promise<DisclosureCoverageAssessment> {
    return runAccountingEngineOperation(this.context, "disclosures.getLatestAssessment", async () => {
      const assessment = await this.context.store.reporting.disclosureAssessments.getLatest(id);
      if (assessment === undefined) {
        throw new AccountingEngineServiceError("not-found", "The disclosure assessment was not found.", id);
      }
      return assessment;
    });
  }
}

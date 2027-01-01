import { createAuditEvidenceRegister } from "../../domains/audit-support/factory.js";
import type {
  AuditEvidenceRegister,
  AuditEvidenceRegisterInput,
} from "../../domains/audit-support/types.js";
import { AccountingEngineServiceError } from "./errors.js";
import { runAccountingEngineOperation, type AccountingEngineServiceContext } from "./shared.js";

/** Immutable audit evidence register facade; it makes no audit assurance judgment. */
export class AccountingEngineAuditService {
  private readonly context: AccountingEngineServiceContext;

  /** Creates the facade over an initialized AccountingStore. */
  public constructor(context: AccountingEngineServiceContext) {
    this.context = context;
  }

  /** Validates and persists an immutable caller-maintained audit evidence register. */
  public createRegister(input: AuditEvidenceRegisterInput): Promise<AuditEvidenceRegister> {
    return runAccountingEngineOperation(this.context, "audit.createRegister", async () => {
      const register = createAuditEvidenceRegister(input);
      return this.context.store.reporting.auditEvidenceRegisters.create(register);
    });
  }

  /** Reads one exact immutable evidence-register version. */
  public getRegister(id: AuditEvidenceRegister["id"], version: number): Promise<AuditEvidenceRegister> {
    return runAccountingEngineOperation(this.context, "audit.getRegister", async () => {
      const register = await this.context.store.reporting.auditEvidenceRegisters.get(id, version);
      if (register === undefined) {
        throw new AccountingEngineServiceError("not-found", "The exact audit-evidence register version was not found.", id);
      }
      return register;
    });
  }

  /** Reads the latest stored evidence-register version for one identity. */
  public getLatestRegister(id: AuditEvidenceRegister["id"]): Promise<AuditEvidenceRegister> {
    return runAccountingEngineOperation(this.context, "audit.getLatestRegister", async () => {
      const register = await this.context.store.reporting.auditEvidenceRegisters.getLatest(id);
      if (register === undefined) {
        throw new AccountingEngineServiceError("not-found", "The audit-evidence register was not found.", id);
      }
      return register;
    });
  }
}

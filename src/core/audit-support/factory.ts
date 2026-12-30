import { cloneAndFreeze } from "../common/immutable.js";
import { AuditSupportValidationError } from "./errors.js";
import type {
  AuditEvidenceRegister,
  AuditEvidenceRegisterInput,
  AuditEvidenceRegisterSummary,
} from "./types.js";
import { validateAuditEvidenceRegisterInput } from "./validation.js";

/**
 * Creates a detached immutable snapshot of audit evidence and external references.
 *
 * This factory does not validate audit evidence authenticity, assess control
 * effectiveness, determine accounting treatment, or certify an audit opinion.
 *
 * @param input Complete scoped evidence register and creation provenance.
 * @returns Immutable register with deterministic evidence counts and no assurance claim.
 * @throws AuditSupportValidationError When inputs, source references, or cross-references are invalid.
 */
export function createAuditEvidenceRegister(
  input: AuditEvidenceRegisterInput,
): AuditEvidenceRegister {
  const issues = validateAuditEvidenceRegisterInput(input);
  if (issues.length > 0) throw new AuditSupportValidationError(issues);

  const requests = cloneAndFreeze(input.requests);
  const schedules = cloneAndFreeze(input.schedules);
  const workingPapers = cloneAndFreeze(input.workingPapers);
  const findings = cloneAndFreeze(input.findings);
  const proposedAdjustments = cloneAndFreeze(input.proposedAdjustments);
  const responses = cloneAndFreeze(input.responses);
  const opinionEvidence = cloneAndFreeze(input.opinionEvidence);
  const summary: AuditEvidenceRegisterSummary = Object.freeze({
    requestCount: requests.length,
    scheduleCount: schedules.length,
    workingPaperCount: workingPapers.length,
    findingCount: findings.length,
    proposedAdjustmentCount: proposedAdjustments.length,
    responseCount: responses.length,
    opinionEvidenceCount: opinionEvidence.length,
  });

  return Object.freeze({
    id: input.id,
    version: input.version,
    entityId: input.entityId,
    period: cloneAndFreeze(input.period),
    reportReference: cloneAndFreeze(input.reportReference),
    requests,
    schedules,
    workingPapers,
    findings,
    proposedAdjustments,
    responses,
    opinionEvidence,
    summary,
    assuranceAssessment: "not-assessed",
    audit: cloneAndFreeze(input.audit),
  });
}

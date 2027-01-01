import { cloneAndFreeze } from "../common/immutable.js";
import { ReportArtifactValidationError } from "./errors.js";
import type { ReportArtifact, ReportArtifactInput } from "./types.js";
import { validateReportArtifactInput } from "./validation.js";

/** Creates a detached immutable manifest for an externally stored report file. */
export function createReportArtifact(input: ReportArtifactInput): ReportArtifact {
  const issues = validateReportArtifactInput(input);
  if (issues.length > 0) throw new ReportArtifactValidationError(issues);
  return cloneAndFreeze(input);
}

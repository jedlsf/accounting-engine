import type {
  AccountingActorReference,
  AccountingAuditMetadata,
  AccountingSourceReference,
} from "../common/audit.js";
import { cloneAndFreeze } from "../common/immutable.js";
import { isAccountingIdentifier } from "../common/identifiers.js";
import {
  isNonEmptyString,
  isPositiveSafeInteger,
  isValidAccountingDate,
} from "../common/validation.js";
import type { AccountingDate, AccountingIdentifier, AccountingValidationIssue } from "../common/types.js";
import { JurisdictionPackValidationError } from "./errors.js";
import { createAuthoritySourceRegistry, findAuthoritySource } from "./authority-sources.js";
import type {
  AuthoritySourceRecord,
  AuthoritySourceRegistry,
  AuthoritySourceVersionReference,
} from "./wave-f-types.js";

/** Stable identity for one append-only source-governance review event. */
export type AuthoritySourceReviewId = AccountingIdentifier<"authority-source-review">;

/** Explicit conclusion recorded by a source owner or qualified reviewer. */
export type AuthoritySourceReviewDisposition =
  | "confirmed-current"
  | "amended"
  | "superseded"
  | "historical"
  | "revalidation-required";

/** Input for recording a new, immutable authority-source review event. */
export interface AuthoritySourceReviewInput {
  /** Stable review-event identity. */
  readonly id: AuthoritySourceReviewId;
  /** Positive review-event version. */
  readonly version: number;
  /** Exact source record version being reviewed. */
  readonly subject: AuthoritySourceVersionReference;
  /** Review conclusion; this is supplied by the reviewer, never inferred by the SDK. */
  readonly disposition: AuthoritySourceReviewDisposition;
  /** Date on which the source review was completed. */
  readonly reviewedAt: AccountingDate;
  /** Person or organization that performed the review. */
  readonly reviewer: AccountingActorReference;
  /** Level of review actually performed. */
  readonly reviewLevel: "source-reviewed" | "professional-review-recorded";
  /** Qualification evidence for professional review. */
  readonly qualificationReference?: AccountingSourceReference;
  /** Evidence of the source check or review conclusion. */
  readonly evidence: AccountingSourceReference;
  /** Exact successor or amending instrument, when the disposition requires one. */
  readonly successor?: AuthoritySourceVersionReference;
  /** Review findings and limitations; these do not change the source's legal meaning. */
  readonly findings: readonly string[];
  /** Audit metadata for the review event and resulting registry snapshot. */
  readonly audit: AccountingAuditMetadata;
}

/** Immutable review event retained alongside the resulting source record version. */
export interface AuthoritySourceReview {
  /** Stable review-event identity. */
  readonly id: AuthoritySourceReviewId;
  /** Positive review-event version. */
  readonly version: number;
  /** Exact source record version reviewed. */
  readonly subject: AuthoritySourceVersionReference;
  /** Exact new source record version produced by this review. */
  readonly resultingSource: AuthoritySourceVersionReference;
  /** Explicit reviewer conclusion. */
  readonly disposition: AuthoritySourceReviewDisposition;
  /** Review level that was actually recorded. */
  readonly reviewLevel: "source-reviewed" | "professional-review-recorded";
  /** Reviewer identity. */
  readonly reviewer: AccountingActorReference;
  /** Review date. */
  readonly reviewedAt: AccountingDate;
  /** Qualification evidence when professional review was recorded. */
  readonly qualificationReference?: AccountingSourceReference;
  /** Evidence supporting the recorded review. */
  readonly evidence: AccountingSourceReference;
  /** Exact successor or amending instrument, when supplied. */
  readonly successor?: AuthoritySourceVersionReference;
  /** Review findings and limitations. */
  readonly findings: readonly string[];
  /** Event provenance. */
  readonly audit: AccountingAuditMetadata;
}

/** Result of an append-only review, including the new registry snapshot. */
export interface AuthoritySourceReviewResult {
  /** The new registry snapshot; all prior source versions remain present. */
  readonly registry: AuthoritySourceRegistry;
  /** The immutable review event to persist with the new snapshot. */
  readonly review: AuthoritySourceReview;
  /** The new immutable source record version. */
  readonly reviewedRecord: AuthoritySourceRecord;
}

/** Resource bounds for the source-governance review contract. */
export const AUTHORITY_SOURCE_REVIEW_LIMITS = Object.freeze({
  /** Maximum findings retained by one review event. */
  maxFindings: 100,
  /** Maximum length of one finding. */
  maxFindingLength: 2_000,
});

/** Validates an authority-source review against one exact registry snapshot. */
export function validateAuthoritySourceReviewInput(
  input: AuthoritySourceReviewInput,
  registry: AuthoritySourceRegistry,
): readonly AccountingValidationIssue[] {
  const issues: AccountingValidationIssue[] = [];
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return Object.freeze([issue("required", "input", "Authority-source review input must be an object.")]);
  }
  if (!isAccountingIdentifier(input.id)) add(issues, "invalid-format", "id", "Review identifier is malformed.");
  if (!isPositiveSafeInteger(input.version)) add(issues, "out-of-range", "version", "Review version must be positive.");
  if (!isAccountingIdentifier(input.subject?.id) || !isPositiveSafeInteger(input.subject?.version)) {
    add(issues, "invalid-format", "subject", "Review subject must identify an exact source ID/version.");
  }
  if (!["confirmed-current", "amended", "superseded", "historical", "revalidation-required"].includes(input.disposition)) {
    add(issues, "unsupported-value", "disposition", "Review disposition is unsupported.");
  }
  if (!isValidAccountingDate(input.reviewedAt)) add(issues, "invalid-format", "reviewedAt", "Review date is invalid.");
  validateActor(input.reviewer, "reviewer", issues);
  if (!["source-reviewed", "professional-review-recorded"].includes(input.reviewLevel)) {
    add(issues, "unsupported-value", "reviewLevel", "Review level is unsupported.");
  }
  if (input.reviewLevel === "professional-review-recorded" && !isValidSourceReference(input.qualificationReference)) {
    add(issues, "required", "qualificationReference", "Professional review requires qualification evidence.");
  }
  if (!isValidSourceReference(input.evidence)) add(issues, "required", "evidence", "Review evidence reference is required.");
  if (input.disposition === "confirmed-current" && input.reviewLevel !== "professional-review-recorded") {
    add(issues, "inconsistent", "reviewLevel", "A source can be marked reviewed-current only after separately recorded professional review.");
  }
  if ((input.disposition === "amended" || input.disposition === "superseded") && input.successor === undefined) {
    add(issues, "required", "successor", "An amended or superseded source requires an exact successor/amending source version.");
  }
  if (input.successor !== undefined &&
      (!isAccountingIdentifier(input.successor.id) || !isPositiveSafeInteger(input.successor.version))) {
    add(issues, "invalid-format", "successor", "Successor must identify an exact source ID/version.");
  }
  if (!Array.isArray(input.findings) || input.findings.length > AUTHORITY_SOURCE_REVIEW_LIMITS.maxFindings) {
    add(issues, "resource-limit", "findings", "Review findings must be an array of at most 100 entries.");
  } else {
    input.findings.forEach((finding, index) => {
      if (!isNonEmptyString(finding, AUTHORITY_SOURCE_REVIEW_LIMITS.maxFindingLength)) {
        add(issues, "invalid-value", `findings[${index}]`, "Review finding must be non-empty and bounded.");
      }
    });
  }

  let validatedRegistry: AuthoritySourceRegistry | undefined;
  try {
    validatedRegistry = createAuthoritySourceRegistry(registry);
  } catch {
    add(issues, "invalid-value", "registry", "A valid authority-source registry snapshot is required.");
  }
  if (validatedRegistry !== undefined) {
    const subject = findAuthoritySource(validatedRegistry, input.subject);
    if (subject === undefined) {
      add(issues, "missing-reference", "subject", "Reviewed source ID/version is not present in the supplied registry.");
    } else if (isValidAccountingDate(input.reviewedAt) && input.reviewedAt < subject.sourceReviewedAt) {
      add(issues, "inconsistent", "reviewedAt", "A source review cannot be dated before the prior source review.");
    }
    if (input.successor !== undefined) {
      if (input.successor.id === input.subject.id && input.successor.version === input.subject.version) {
        add(issues, "circular-reference", "successor", "A source cannot be its own successor.");
      } else if (findAuthoritySource(validatedRegistry, input.successor) === undefined) {
        add(issues, "missing-reference", "successor", "Successor ID/version must already exist in the supplied registry snapshot.");
      }
    }
  }
  validateAuditShape(input.audit, "audit", issues);
  return Object.freeze(issues.map((finding) => Object.freeze({ ...finding })));
}

/**
 * Records a source-governance review as a new source version and registry snapshot.
 *
 * Existing source records are retained unchanged. The caller must persist the returned
 * registry and review event together. This function validates supplied evidence but
 * cannot authenticate the issuing authority, reviewer, qualifications, or source URL.
 * A confirmed-current conclusion is impossible without a professional-review record.
 *
 * @param input Review conclusion, evidence, reviewer and audit metadata.
 * @param registry Exact registry snapshot containing the reviewed source and any successor.
 * @returns A new registry snapshot, review event and source record version.
 * @throws {JurisdictionPackValidationError} When the review or source lineage is invalid.
 */
export function createAuthoritySourceReview(
  input: AuthoritySourceReviewInput,
  registry: AuthoritySourceRegistry,
): AuthoritySourceReviewResult {
  const issues = validateAuthoritySourceReviewInput(input, registry);
  if (issues.length > 0) throw new JurisdictionPackValidationError(issues);
  const snapshot = createAuthoritySourceRegistry(registry);
  const prior = findAuthoritySource(snapshot, input.subject);
  if (prior === undefined) {
    throw new JurisdictionPackValidationError([issue("missing-reference", "subject", "Reviewed source does not exist.")]);
  }

  const currentnessByDisposition: Readonly<Record<AuthoritySourceReviewDisposition, AuthoritySourceRecord["currentness"]>> = {
    "confirmed-current": "reviewed-current",
    amended: "amended",
    superseded: "superseded",
    historical: "historical",
    "revalidation-required": "revalidation-required",
  };
  const { professionalReviewEvidence: priorProfessionalEvidence, ...priorWithoutProfessionalEvidence } = prior;
  void priorProfessionalEvidence;
  const relationship = input.successor === undefined
    ? []
    : [{
        kind: input.disposition === "superseded" ? "supersedes" as const : "amends" as const,
        target: input.successor,
      }];
  const reviewedRecord: AuthoritySourceRecord = {
    ...priorWithoutProfessionalEvidence,
    version: prior.version + 1,
    currentness: currentnessByDisposition[input.disposition],
    reviewLevel: input.reviewLevel,
    sourceReviewedAt: input.reviewedAt,
    reviewedBy: cloneAndFreeze(input.reviewer),
    ...(input.reviewLevel === "professional-review-recorded"
      ? { professionalReviewEvidence: cloneAndFreeze(input.evidence) }
      : {}),
    relationships: Object.freeze([...prior.relationships, ...relationship]),
    limitations: Object.freeze([...prior.limitations, ...input.findings]),
    audit: cloneAndFreeze(input.audit),
  };
  const nextRegistry = createAuthoritySourceRegistry({
    ...snapshot,
    version: snapshot.version + 1,
    reviewedAt: input.reviewedAt,
    records: Object.freeze([...snapshot.records, reviewedRecord]),
    audit: cloneAndFreeze(input.audit),
  });
  const review: AuthoritySourceReview = cloneAndFreeze({
    id: input.id,
    version: input.version,
    subject: input.subject,
    resultingSource: { id: reviewedRecord.id, version: reviewedRecord.version },
    disposition: input.disposition,
    reviewLevel: input.reviewLevel,
    reviewer: input.reviewer,
    reviewedAt: input.reviewedAt,
    ...(input.qualificationReference === undefined ? {} : { qualificationReference: input.qualificationReference }),
    evidence: input.evidence,
    ...(input.successor === undefined ? {} : { successor: input.successor }),
    findings: input.findings,
    audit: input.audit,
  });
  return Object.freeze({ registry: nextRegistry, review, reviewedRecord });
}

function validateActor(value: AccountingActorReference, path: string, issues: AccountingValidationIssue[]): void {
  if (value === null || typeof value !== "object" || !isNonEmptyString(value.id, 128) ||
      !["user", "system", "service", "integration"].includes(value.kind)) {
    add(issues, "invalid-value", path, "A valid reviewer actor reference is required.");
  }
}

function validateAuditShape(value: AccountingAuditMetadata, path: string, issues: AccountingValidationIssue[]): void {
  if (value === null || typeof value !== "object" || !isNonEmptyString(value.createdAt, 64) ||
      value.createdBy === undefined || !isValidSourceReference(value.source)) {
    add(issues, "invalid-value", path, "Valid audit metadata is required.");
    return;
  }
  validateActor(value.createdBy, path + ".createdBy", issues);
}

function isValidSourceReference(value: AccountingSourceReference | undefined): boolean {
  if (value === undefined || value === null || typeof value !== "object") return false;
  return isNonEmptyString(value.system, 128) &&
    isNonEmptyString(value.type, 128) &&
    isNonEmptyString(value.identifier, 256) &&
    (value.version === undefined || isNonEmptyString(value.version, 128));
}

function issue(
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): AccountingValidationIssue {
  return { code, path, message };
}

function add(
  issues: AccountingValidationIssue[],
  code: AccountingValidationIssue["code"],
  path: string,
  message: string,
): void {
  issues.push(issue(code, path, message));
}

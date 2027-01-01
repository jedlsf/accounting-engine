import { cloneAndFreeze } from "../common/immutable.js";
import { isValidAccountingDate } from "../common/validation.js";
import type { AccountingDate } from "../common/types.js";
import type { SubledgerProvenance } from "../subledger-accounting/types.js";
import { matchIntercompanyBalances, validateIntercompanyBalanceSnapshot } from "./factory.js";
import type {
  IntercompanyBalanceMatch,
  IntercompanyBalanceSnapshot,
  IntercompanyReconciliationException,
} from "./types.js";
import { IntercompanyAccountingValidationError } from "./errors.js";

/** One pair of reciprocal entity balances compared in a reconciliation run. */
export interface IntercompanyReconciliationPair {
  readonly id: string;
  readonly leftBalanceId: string;
  readonly rightBalanceId: string;
  readonly match: IntercompanyBalanceMatch;
  readonly acceptedByCaller: boolean;
  readonly decisionReference?: string;
}

/** Exception that prevents a balance from silently disappearing from reconciliation. */
export interface IntercompanyReconciliationRunException {
  readonly code:
    | "counterparty-not-found"
    | "ambiguous-counterparty"
    | "duplicate-balance"
    | "balance-invalid"
    | "counterparty-mismatch"
    | "confirmation-pending"
    | "confirmation-disputed"
    | "confirmation-mismatch";
  readonly message: string;
  readonly balanceIds: readonly string[];
  readonly entityIds: readonly string[];
}

/** Immutable, date-pinned complete batch reconciliation of intercompany balances. */
export interface IntercompanyReconciliationRun {
  readonly id: string;
  readonly asOfDate: AccountingDate;
  readonly sourceBalanceCount: number;
  readonly pairedBalanceCount: number;
  readonly pairs: readonly IntercompanyReconciliationPair[];
  readonly exceptions: readonly IntercompanyReconciliationRunException[];
  readonly sourceReferences: readonly SubledgerProvenance[];
  readonly completed: boolean;
  readonly version: number;
}

/** Run a deterministic, no-auto-correction reconciliation over a complete caller-supplied balance set. */
export function reconcileIntercompanyBalances(input: {
  readonly id: string;
  readonly asOfDate: AccountingDate;
  readonly balances: readonly IntercompanyBalanceSnapshot[];
}): IntercompanyReconciliationRun {
  if (!input.id || input.id.length > 256 || !isValidAccountingDate(input.asOfDate) ||
      !Array.isArray(input.balances) || input.balances.length === 0 || input.balances.length > 100_000) {
    throw new IntercompanyAccountingValidationError([{ code: "resource-limit", path: "balances", message: "A bounded run ID, valid cut-off and non-empty balance set of at most 100,000 are required." }]);
  }
  const exceptions: IntercompanyReconciliationRunException[] = [];
  const seenIds = new Set<string>();
  const duplicateIds = new Set<string>();
  const valid: IntercompanyBalanceSnapshot[] = [];
  for (const [index, balance] of input.balances.entries()) {
    if (!balance || balance.asOfDate !== input.asOfDate) {
      throw new IntercompanyAccountingValidationError([{ code: "inconsistent", path: "balances[" + index + "].asOfDate", message: "Every intercompany balance in a run must use the exact same cut-off date." }]);
    }
    if (seenIds.has(balance.id)) duplicateIds.add(balance.id);
    seenIds.add(balance.id);
    const issues = validateIntercompanyBalanceSnapshot(balance);
    if (issues.length > 0) {
      exceptions.push({
        code: "balance-invalid",
        message: issues.map((issue) => issue.message).join("; "),
        balanceIds: [balance.id],
        entityIds: [balance.entityId, balance.counterpartyEntityId],
      });
    } else {
      valid.push(balance);
    }
  }
  for (const id of duplicateIds) {
    exceptions.push({
      code: "duplicate-balance",
      message: "The same balance snapshot ID occurs more than once in the reconciliation input.",
      balanceIds: [id],
      entityIds: input.balances.filter((balance) => balance.id === id).map((balance) => balance.entityId),
    });
  }
  const candidates = valid.filter((balance) => !duplicateIds.has(balance.id));
  const consumed = new Set<string>();
  const pairs: IntercompanyReconciliationPair[] = [];
  const sorted = [...candidates].sort((left, right) =>
    left.transactionReference.localeCompare(right.transactionReference) ||
    left.entityId.localeCompare(right.entityId) ||
    left.id.localeCompare(right.id)
  );
  for (const left of sorted) {
    if (consumed.has(left.id)) continue;
    const reciprocal = sorted.filter((right) =>
      right.id !== left.id &&
      !consumed.has(right.id) &&
      right.entityId === left.counterpartyEntityId &&
      right.counterpartyEntityId === left.entityId &&
      right.transactionReference === left.transactionReference &&
      right.kind !== left.kind
    );
    if (reciprocal.length === 0) {
      exceptions.push({
        code: "counterparty-not-found",
        message: "No reciprocal receivable/payable snapshot was supplied for this transaction and cut-off.",
        balanceIds: [left.id],
        entityIds: [left.entityId, left.counterpartyEntityId],
      });
      consumed.add(left.id);
      continue;
    }
    if (reciprocal.length > 1) {
      exceptions.push({
        code: "ambiguous-counterparty",
        message: "More than one reciprocal snapshot matches the entity pair and transaction reference; source records require caller disambiguation.",
        balanceIds: [left.id, ...reciprocal.map((item) => item.id)],
        entityIds: [left.entityId, left.counterpartyEntityId],
      });
      consumed.add(left.id);
      for (const candidate of reciprocal) consumed.add(candidate.id);
      continue;
    }
    const right = reciprocal[0];
    if (right === undefined) {
      throw new IntercompanyAccountingValidationError([{ code: "inconsistent", path: "balances", message: "Reciprocal partner lookup was inconsistent with the candidate count." }]);
    }
    consumed.add(left.id);
    consumed.add(right.id);
    const match = matchIntercompanyBalances(left, right);
    const ids = [left.id, right.id].sort();
    pairs.push(cloneAndFreeze({
      id: ids.join(":"),
      leftBalanceId: left.id,
      rightBalanceId: right.id,
      match,
      acceptedByCaller: false,
    }));
  }
  const allPairedIds = new Set(pairs.flatMap((pair) => [pair.leftBalanceId, pair.rightBalanceId]));
  const pairedBalanceCount = allPairedIds.size;
  const sourceReferences = candidates.map((balance) => balance.sourceReference);
  const completed = exceptions.length === 0 &&
    pairs.length > 0 &&
    pairs.every((pair) => pair.match.status === "matched" && pair.match.confirmationStatus === "confirmed");
  return cloneAndFreeze({
    id: input.id,
    asOfDate: input.asOfDate,
    sourceBalanceCount: input.balances.length,
    pairedBalanceCount,
    pairs,
    exceptions: [
      ...exceptions,
      ...pairs.flatMap((pair) => pair.match.exceptions.map((exception: IntercompanyReconciliationException) => ({
        code: pair.match.status !== "matched"
          ? "counterparty-mismatch" as const
          : pair.match.confirmationStatus === "pending"
            ? "confirmation-pending" as const
            : pair.match.confirmationStatus === "disputed"
              ? "confirmation-disputed" as const
              : pair.match.confirmationStatus === "mismatch"
                ? "confirmation-mismatch" as const
                : "counterparty-mismatch" as const,
        message: exception.message,
        balanceIds: [pair.leftBalanceId, pair.rightBalanceId],
        entityIds: [pair.match.left.entityId, pair.match.right.entityId],
      }))),
    ],
    sourceReferences,
    completed,
    version: 1,
  });
}

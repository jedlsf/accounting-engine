import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { JournalTransitionError } from "./errors.js";
import type {
  AccountingAuditMetadata,
  AccountingActorReference,
  AccountingSourceReference,
} from "../common/audit.js";
import type { JournalEntry, JournalLifecycleEvent } from "./types.js";

/** Clones and freezes audit data without retaining caller-owned nested objects. */
function freezeAudit(audit: AccountingAuditMetadata): AccountingAuditMetadata {
  const actor: AccountingActorReference = Object.freeze({ ...audit.createdBy });
  const source: AccountingSourceReference = Object.freeze({ ...audit.source });
  return Object.freeze({
    ...audit,
    createdBy: actor,
    source,
  });
}

/**
 * Recreates an amount using MajikMoney's registered currency definition and
 * freezes the new instance. This preserves the class API and avoids flattening
 * a monetary object through a generic JSON clone.
 */
function cloneFrozenMoney(amount: MajikMoney): MajikMoney {
  const registeredCurrency = CURRENCIES[amount.currency.code];
  if (registeredCurrency === undefined) {
    throw new Error("Cannot snapshot a MajikMoney amount with an unregistered currency.");
  }
  const currency = Object.freeze({ ...registeredCurrency });
  const clone = new MajikMoney(amount.toMinorString(), currency);
  Object.freeze(clone);
  return clone;
}

/** Creates a detached, recursively frozen journal snapshot while preserving MajikMoney instances. */
export function freezeJournalEntry(entry: JournalEntry): JournalEntry {
  const lines = Object.freeze(entry.lines.map((line) => {
    const dimensions = line.dimensions === undefined
      ? undefined
      : Object.freeze(line.dimensions.map((assignment) => Object.freeze({ ...assignment })));
    return Object.freeze({
      ...line,
      amount: cloneFrozenMoney(line.amount),
      ...(dimensions === undefined ? {} : { dimensions }),
    });
  }));

  const lifecycleEvents: readonly JournalLifecycleEvent[] = Object.freeze(
    entry.lifecycleEvents.map((event) => Object.freeze({
      ...event,
      actor: Object.freeze({ ...event.actor }),
    })),
  );

  const sourceTransactionReference = entry.sourceTransactionReference === undefined
    ? undefined
    : Object.freeze({ ...entry.sourceTransactionReference });

  const posting = entry.posting === undefined
    ? undefined
    : Object.freeze({
        ...entry.posting,
        postedBy: Object.freeze({ ...entry.posting.postedBy }),
      });

  return Object.freeze({
    ...entry,
    lines,
    lifecycleEvents,
    audit: freezeAudit(entry.audit),
    ...(sourceTransactionReference === undefined ? {} : { sourceTransactionReference }),
    ...(posting === undefined ? {} : { posting }),
  });
}

/** Returns a new immutable journal lifecycle snapshot without mutating the prior version. */
export function transitionJournalSnapshot(
  entry: JournalEntry,
  event: JournalLifecycleEvent,
  changes: Partial<Pick<JournalEntry, "reversedByJournalId" | "posting">> = {},
): JournalEntry {
  if (!Number.isSafeInteger(entry.version) || entry.version >= Number.MAX_SAFE_INTEGER) {
    throw new JournalTransitionError(
      "Journal version cannot be incremented beyond the safe integer range.",
      { journalId: entry.id, version: entry.version },
    );
  }
  return freezeJournalEntry({
    ...entry,
    ...changes,
    status: event.toStatus,
    version: entry.version + 1,
    lifecycleEvents: [...entry.lifecycleEvents, event],
  });
}

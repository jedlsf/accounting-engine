import type { JournalValidationContext } from "../../domains/journal-accounting/types.js";
import type { AccountingStore } from "../../persistence/types.js";

/** Internal callbacks shared by first-party client service namespaces. */
export interface AccountingEngineServiceContext {
  /** Initialized provider-neutral store. */
  readonly store: AccountingStore;
  /** Begins an operation and returns an idempotent completion release callback. */
  readonly beginOperation: () => () => void;
  /** Returns the active immutable workspace or throws when none is selected. */
  readonly requireWorkspace: () => JournalValidationContext;
  /** Emits a completed service operation. */
  readonly operationCompleted: (operation: string) => void;
  /** Emits a failed service operation. */
  readonly operationFailed: (operation: string, error: unknown) => void;
}

/** Runs a service operation with lifecycle enforcement and typed event reporting. */
export async function runAccountingEngineOperation<TResult>(
  context: AccountingEngineServiceContext,
  operation: string,
  callback: () => Promise<TResult>,
): Promise<TResult> {
  let release: (() => void) | undefined;
  try {
    release = context.beginOperation();
    const result = await callback();
    context.operationCompleted(operation);
    return result;
  } catch (error: unknown) {
    context.operationFailed(operation, error);
    throw error;
  } finally {
    release?.();
  }
}

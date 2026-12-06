import { parsePlan, serializePlan } from './planFormat';
import type { Plan, PlanStore } from './planStore';

/** Key under which the plan is kept in the browser storage. */
export const PLAN_STORAGE_KEY = 'tourplaner.plan';

/** Keeps the plan in the browser, so it survives closing the tool. */
export interface PlanStorage {
  /** Returns the stored plan, or `undefined` if none is stored or it cannot be read. */
  load(): Plan | undefined;
  /**
   * Stores the plan of the store after each of its changes. `onKept` is told after each attempt
   * whether the plan could be stored.
   */
  keep(store: PlanStore, onKept?: (kept: boolean) => void): void;
}

/**
 * Creates a plan storage on the given browser storage. The storage is fetched on each use, because
 * already accessing it can fail; without a usable storage the plan is simply not kept.
 */
export function createPlanStorage(storage: () => Storage): PlanStorage {
  return {
    load: () => {
      try {
        const text = storage().getItem(PLAN_STORAGE_KEY);
        return text === null ? undefined : parsePlan(text);
      } catch {
        return undefined;
      }
    },
    keep: (store, onKept) => {
      store.subscribe((plan) => {
        try {
          storage().setItem(PLAN_STORAGE_KEY, serializePlan(plan));
          onKept?.(true);
        } catch {
          // Blocked or full storage: the tour stays usable, it is just not kept.
          onKept?.(false);
        }
      });
    },
  };
}

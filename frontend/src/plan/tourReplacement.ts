import { waypointsInOrder, type Plan } from './plan';

/** The rider's answer when asked whether to replace the current tour. */
export type ReplaceAnswer = 'export' | 'replace' | 'cancel';

/** What replacing the tour needs from its surroundings. */
export type ReplaceSteps = {
  /** Returns the current plan. */
  current(): Plan;
  /** Asks the rider whether to replace the current tour, exporting it first if they like. */
  confirmReplace(): Promise<ReplaceAnswer>;
  /** Saves the current tour as a file, as "Export tour" does. */
  exportCurrent(): void;
  /** Makes the plan the current one. */
  replace(plan: Plan): void;
};

/**
 * Makes the plan the current one, after asking the rider if the current tour holds any waypoint;
 * the rider may export the current tour first or cancel.
 */
export async function replaceTour(plan: Plan, steps: ReplaceSteps): Promise<void> {
  const answer = waypointsInOrder(steps.current()).length === 0 ? 'replace' : await steps.confirmReplace();
  if (answer === 'cancel') {
    return;
  }
  if (answer === 'export') {
    steps.exportCurrent();
  }
  steps.replace(plan);
}

import { waypointsInOrder, type Plan } from './plan';
import { readPlan } from './planFormat';

/** Message for a file that is not a tour file or is damaged. */
export const UNREADABLE_MESSAGE = "This file can't be read as a tour.";
/** Message for a tour file written by a newer version of the tool. */
export const TOO_NEW_MESSAGE = 'This tour was saved by a newer version of TourPlaner.';

/** The rider's answer when asked whether to replace the current tour. */
export type ReplaceAnswer = 'export' | 'replace' | 'cancel';

/** What an import needs from its surroundings. */
export type ImportSteps = {
  /** Returns the current plan. */
  current(): Plan;
  /** Asks the rider whether to replace the current tour, exporting it first if they like. */
  confirmReplace(): Promise<ReplaceAnswer>;
  /** Tells the rider why the file cannot be imported. */
  reject(message: string): Promise<void>;
  /** Saves the current tour as a file, as "Export tour" does. */
  exportCurrent(): void;
  /** Makes the plan the current one. */
  replace(plan: Plan): void;
};

/**
 * Imports the tour file's text: an unreadable or too-new file is rejected right away; a readable one
 * replaces the current tour, after asking the rider if that tour holds any waypoint.
 */
export async function importTour(text: string, steps: ImportSteps): Promise<void> {
  const reading = readPlan(text);
  if (reading.kind !== 'plan') {
    await steps.reject(reading.kind === 'too-new' ? TOO_NEW_MESSAGE : UNREADABLE_MESSAGE);
    return;
  }
  const answer = waypointsInOrder(steps.current()).length === 0 ? 'replace' : await steps.confirmReplace();
  if (answer === 'cancel') {
    return;
  }
  if (answer === 'export') {
    steps.exportCurrent();
  }
  steps.replace(reading.plan);
}

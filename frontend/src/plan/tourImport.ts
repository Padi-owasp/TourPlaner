import { readPlan } from './planFormat';
import { replaceTour, type ReplaceSteps } from './tourReplacement';

export type { ReplaceAnswer } from './tourReplacement';

/** Message for a file that is not a tour file or is damaged. */
export const UNREADABLE_MESSAGE = "This file can't be read as a tour.";
/** Message for a tour file written by a newer version of the tool. */
export const TOO_NEW_MESSAGE = 'This tour was saved by a newer version of TourPlaner.';

/** What an import needs from its surroundings: the steps of replacing the tour, and a way to reject the file. */
export type ImportSteps = ReplaceSteps & {
  /** Tells the rider why the file cannot be imported. */
  reject(message: string): Promise<void>;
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
  await replaceTour(reading.plan, steps);
}

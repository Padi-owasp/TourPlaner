import type { Plan } from './plan';
import { nameFor, type Waypoint } from './waypoint';

/** Ending of the file a tour is exported to. */
export const TOUR_FILE_EXTENSION = '.TourPlaner';

/** Characters not allowed in file names on common systems, and control characters. */
const FORBIDDEN_CHARACTERS = /[/\\:*?"<>|\u0000-\u001f\u007f]/g;

/**
 * Returns the name of the file a tour is exported to: `<start>-<destination>_<YYYY-MM-DD>.TourPlaner`,
 * the date taken in local time. Ends that are not set, or whose name holds nothing usable for a file
 * name, are left out; without any end the name starts with `tour`.
 */
export function exportFileName(plan: Plan, date: Date): string {
  const ends = [plan.start, plan.destination]
    .filter((end) => end !== undefined)
    .map(fileNamePart)
    .filter((part) => part !== '');
  return `${ends.join('-') || 'tour'}_${localDate(date)}${TOUR_FILE_EXTENSION}`;
}

function fileNamePart(waypoint: Waypoint): string {
  const name = waypoint.nameSource === 'pending' ? nameFor(null, waypoint.position) : waypoint.name;
  return name.replace(/^\s*near /, '').replace(FORBIDDEN_CHARACTERS, '').trim();
}

function localDate(date: Date): string {
  const twoDigits = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

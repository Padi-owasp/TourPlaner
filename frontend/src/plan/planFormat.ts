import { withEnds, type Plan } from './plan';
import { nameFor, type NameSource, type Position, type Waypoint } from './waypoint';

/** Version of the plan format written by this tool; documents of a newer version are not read. */
export const PLAN_FORMAT_VERSION = 1;

const NAME_SOURCES: readonly NameSource[] = ['search', 'lookup', 'rider', 'pending'];

/** Returns the plan as a versioned JSON document. */
export function serializePlan(plan: Plan): string {
  return JSON.stringify({ version: PLAN_FORMAT_VERSION, plan });
}

/**
 * Reads a plan from a versioned JSON document. Returns `undefined` for text that is not such a
 * document, has an invalid part or a newer version. A waypoint whose name was still being looked up
 * is named after its coordinates.
 */
export function parsePlan(text: string): Plan | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(document) || !isSupportedVersion(document.version) || !isRecord(document.plan)) {
    return undefined;
  }
  const { start, stops, destination } = document.plan;
  const ends = [start, destination].filter((end) => end !== undefined);
  if (!Array.isArray(stops) || ![...ends, ...stops].every(isWaypoint)) {
    return undefined;
  }
  const loaded = (waypoint: unknown) => (waypoint === undefined ? undefined : named(waypoint as Waypoint));
  return withEnds({ stops: stops.map((stop) => named(stop as Waypoint)) }, loaded(start), loaded(destination));
}

/** Returns the waypoint, named after its coordinates if its name lookup had not finished. */
function named(waypoint: Waypoint): Waypoint {
  return waypoint.nameSource === 'pending'
    ? { ...waypoint, name: nameFor(null, waypoint.position), nameSource: 'lookup' }
    : waypoint;
}

function isSupportedVersion(version: unknown): boolean {
  return Number.isInteger(version) && (version as number) >= 1 && (version as number) <= PLAN_FORMAT_VERSION;
}

function isWaypoint(value: unknown): value is Waypoint {
  return (
    isRecord(value) &&
    isFilledString(value.id) &&
    isFilledString(value.name) &&
    isPosition(value.position) &&
    NAME_SOURCES.includes(value.nameSource as NameSource) &&
    (value.place === undefined || isRecord(value.place))
  );
}

/** Whether the value is a position the map can show: any finite longitude, a latitude between the poles. */
function isPosition(value: unknown): value is Position {
  return (
    isRecord(value) &&
    Number.isFinite(value.longitude) &&
    Number.isFinite(value.latitude) &&
    Math.abs(value.latitude as number) <= 90
  );
}

function isFilledString(value: unknown): boolean {
  return typeof value === 'string' && value !== '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

import { withEnds, type Plan } from './plan';
import { nameFor, type NameSource, type Position, type Waypoint } from './waypoint';

/** Version of the plan format written by this tool; documents of a newer version are not read. */
export const PLAN_FORMAT_VERSION = 1;

const NAME_SOURCES: readonly NameSource[] = ['search', 'lookup', 'rider', 'pending'];

/** Returns the plan as a versioned JSON document. */
export function serializePlan(plan: Plan): string {
  return JSON.stringify({ version: PLAN_FORMAT_VERSION, plan });
}

/** The outcome of reading a plan document: the plan, or why it cannot be read. */
export type PlanReading = { kind: 'plan'; plan: Plan } | { kind: 'unreadable' } | { kind: 'too-new' };

const UNREADABLE: PlanReading = { kind: 'unreadable' };

/**
 * Reads a plan from a versioned JSON document. A document of a newer version is `too-new`, whatever
 * its plan holds; text that is not such a document, has an invalid part or waypoints sharing an id is
 * `unreadable`. A waypoint whose name was still being looked up is named after its coordinates.
 */
export function readPlan(text: string): PlanReading {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return UNREADABLE;
  }
  if (!isRecord(document) || !Number.isInteger(document.version) || (document.version as number) < 1) {
    return UNREADABLE;
  }
  if ((document.version as number) > PLAN_FORMAT_VERSION) {
    return { kind: 'too-new' };
  }
  if (!isRecord(document.plan)) {
    return UNREADABLE;
  }
  const { start, stops, destination } = document.plan;
  const ends = [start, destination].filter((end) => end !== undefined);
  if (!Array.isArray(stops) || ![...ends, ...stops].every(isWaypoint) || !haveDistinctIds([...ends, ...stops])) {
    return UNREADABLE;
  }
  const loaded = (waypoint: unknown) => (waypoint === undefined ? undefined : named(waypoint as Waypoint));
  return {
    kind: 'plan',
    plan: withEnds({ stops: stops.map((stop) => named(stop as Waypoint)) }, loaded(start), loaded(destination)),
  };
}

/** Reads a plan from a versioned JSON document; `undefined` if it cannot be read (see {@link readPlan}). */
export function parsePlan(text: string): Plan | undefined {
  const reading = readPlan(text);
  return reading.kind === 'plan' ? reading.plan : undefined;
}

/** Returns the waypoint, named after its coordinates if its name lookup had not finished. */
function named(waypoint: Waypoint): Waypoint {
  return waypoint.nameSource === 'pending'
    ? { ...waypoint, name: nameFor(null, waypoint.position), nameSource: 'lookup' }
    : waypoint;
}

function haveDistinctIds(waypoints: Waypoint[]): boolean {
  return new Set(waypoints.map((waypoint) => waypoint.id)).size === waypoints.length;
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

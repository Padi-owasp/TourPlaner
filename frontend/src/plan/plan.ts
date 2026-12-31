import type { LngLat, Section } from './section';
import type { Waypoint } from './waypoint';

/** The role of a waypoint at one end of the tour. */
export type EndRole = 'start' | 'destination';

/** The route sections chosen between two waypoints that follow each other in the tour; ids in tour order. */
export type Leg = Readonly<{ from: string; to: string; sections: readonly Section[] }>;

/** Points to the section at `index` of the leg from `from` to `to`. */
export type SectionRef = Readonly<{ from: string; to: string; index: number }>;

/**
 * A calculated way that fills a gap of the tour, from the end of what comes before to the start of what
 * comes next; at least two points.
 */
export type GapFill = readonly LngLat[];

/**
 * Immutable snapshot of the tour plan: the ends, absent while not set, the stops in tour order, and
 * the legs with chosen sections and the fills of gaps (each absent while there are none).
 */
export type Plan = Readonly<{
  start?: Waypoint;
  stops: readonly Waypoint[];
  destination?: Waypoint;
  legs?: readonly Leg[];
  fills?: readonly GapFill[];
}>;

/** Returns the sections chosen for the leg from `from` to `to`; empty if there are none. */
export function sectionsOf(plan: Plan, from: string, to: string): readonly Section[] {
  return plan.legs?.find((leg) => leg.from === from && leg.to === to)?.sections ?? [];
}

/** Returns all set waypoints in tour order: start, stops, destination. */
export function waypointsInOrder(plan: Plan): Waypoint[] {
  return [plan.start, ...plan.stops, plan.destination].filter((waypoint) => waypoint !== undefined);
}

/** Returns the waypoint with the id, if the plan holds it. */
export function findWaypoint(plan: Plan, id: string): Waypoint | undefined {
  return waypointsInOrder(plan).find((waypoint) => waypoint.id === id);
}

/** Returns the plan with the ends, leaving out those that are not set. */
export function withEnds(plan: Plan, start: Waypoint | undefined, destination: Waypoint | undefined): Plan {
  const { start: _start, destination: _destination, ...rest } = plan;
  return { ...(start && { start }), ...rest, ...(destination && { destination }) };
}

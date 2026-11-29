import type { Waypoint } from './waypoint';

/** The role of a waypoint at one end of the tour. */
export type EndRole = 'start' | 'destination';

/** Immutable snapshot of the tour plan: the ends, absent while not set, and the stops in tour order. */
export type Plan = Readonly<{ start?: Waypoint; stops: readonly Waypoint[]; destination?: Waypoint }>;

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

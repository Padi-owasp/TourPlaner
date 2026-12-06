import { findWaypoint, waypointsInOrder, withEnds, type Plan } from './plan';
import type { Waypoint } from './waypoint';

/**
 * Moves the waypoint in front of the waypoint at `gap` in tour order (`gap` equal to the number of
 * waypoints moves it to the end). The roles follow the new order: the first waypoint is the start and
 * the last the destination, as far as the plan has them; empty ends stay empty. Returns the same plan
 * if the id is unknown or the waypoint stays where it is.
 */
export function moveWaypoint(plan: Plan, id: string, gap: number): Plan {
  const order = waypointsInOrder(plan);
  const from = order.findIndex((waypoint) => waypoint.id === id);
  if (from < 0 || gap === from || gap === from + 1) {
    return plan;
  }
  const moved = order.toSpliced(from, 1).toSpliced(gap > from ? gap - 1 : gap, 0, order[from]!);
  return distributed(plan, moved);
}

/**
 * Removes the waypoint. A removed start is replaced by the first stop, a removed destination by the
 * last stop; without stops the end stays empty. Returns the same plan if the id is unknown.
 */
export function withoutWaypoint(plan: Plan, id: string): Plan {
  if (!findWaypoint(plan, id)) {
    return plan;
  }
  const stops = plan.stops.filter((stop) => stop.id !== id);
  if (plan.start?.id === id) {
    return withEnds({ ...plan, stops: stops.slice(1) }, stops[0], plan.destination);
  }
  if (plan.destination?.id === id) {
    return withEnds({ ...plan, stops: stops.slice(0, -1) }, plan.start, stops.at(-1));
  }
  return { ...plan, stops };
}

/** Puts the waypoints in order into the plan's slots: the ends the plan has, the rest as stops. */
function distributed(plan: Plan, order: Waypoint[]): Plan {
  const start = plan.start && order.shift();
  const destination = plan.destination && order.pop();
  return withEnds({ ...plan, stops: order }, start, destination);
}

/**
 * Turns the tour around: the waypoints in reverse order take the plan's slots, so set ends stay set
 * and empty ends stay empty. Legs are untouched. Returns the same plan with fewer than two waypoints.
 */
export function reversedTour(plan: Plan): Plan {
  const order = waypointsInOrder(plan);
  return order.length < 2 ? plan : distributed(plan, order.reverse());
}

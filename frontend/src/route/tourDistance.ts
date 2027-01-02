import { sectionsOf, waypointsInOrder, type Plan } from '../plan/plan';
import type { LngLat } from '../plan/section';
import { fillOf, stretchesOf, type Gap } from './gaps';
import { TOUCH_M } from './meetingPoint';
import { metres } from './segmentGrid';

/** Metres ridden on each kind of line: official routes, calculated ways, and straight lines over gaps without a way. */
export type Distance = Readonly<{ official: number; calculated: number; unrouted: number }>;

/** The distance of the leg from waypoint `from` to waypoint `to`. */
export type LegDistance = Distance & Readonly<{ from: string; to: string }>;

/** Returns the distances of the legs in tour order; empty with fewer than two waypoints. */
export function legDistances(plan: Plan): LegDistance[] {
  const order = waypointsInOrder(plan);
  const stretches = stretchesOf(plan);
  return order.slice(1).map(({ id: to }, index) => {
    const from = order[index]!.id;
    const sections = sectionsOf(plan, from, to).map(({ line }) => ofKind({ official: lineLength(line) }));
    const between = stretches
      .filter((stretch) => stretch.from === from && stretch.to === to)
      .map((stretch) => stretchDistance(plan, stretch));
    return { from, to, ...sumOf([...sections, ...between]) };
  });
}

/** Adds up the distances per kind. */
export function sumOf(distances: readonly Distance[]): Distance {
  return distances.reduce(
    (sum, { official, calculated, unrouted }) => ({
      official: sum.official + official,
      calculated: sum.calculated + calculated,
      unrouted: sum.unrouted + unrouted,
    }),
    ofKind({}),
  );
}

/** Returns the metres of all kinds together. */
export function lengthOf({ official, calculated, unrouted }: Distance): number {
  return official + calculated + unrouted;
}

/** A stretch too short to be a gap belongs to the official route it joins. */
function stretchDistance(plan: Plan, stretch: Gap): Distance {
  const straight = metres(stretch.start, stretch.end);
  if (straight <= TOUCH_M) {
    return ofKind({ official: straight });
  }
  const fill = fillOf(plan, stretch);
  return fill ? ofKind({ calculated: lineLength(fill) }) : ofKind({ unrouted: straight });
}

function ofKind(distance: Partial<Distance>): Distance {
  return { official: 0, calculated: 0, unrouted: 0, ...distance };
}

function lineLength(line: readonly LngLat[]): number {
  return line.slice(1).reduce((sum, point, index) => sum + metres(line[index]!, point), 0);
}

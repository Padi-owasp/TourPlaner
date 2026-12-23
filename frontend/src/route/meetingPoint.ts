import type { LngLat } from '../plan/section';
import { CONNECT_TOLERANCE_M, type RoutePoint } from './routeNetwork';
import { metres, onSegment } from './segmentGrid';

/** Straight-line distance in metres an end may move to meet a neighbour or a waypoint. */
export const REACH_M = 200;

/** Points closer than this many metres touch. */
export const TOUCH_M = CONNECT_TOLERANCE_M;

/** Distance in metres between the points an end can move to along a segment. */
const STEP_M = 5;

/**
 * Greatest distance in metres of points chosen to touch. The margin to `TOUCH_M` covers rounding and
 * ends that stay because they would hardly move, so that chosen ends still touch once they are stored.
 */
const JOIN_M = TOUCH_M - 2;

/** Differences in metres up to this one are a tie. */
const TIE_M = 0.1;

/** `REACH_M` in degrees of latitude, a little generous: a quick filter before measuring exactly. */
const REACH_DEGREES = REACH_M / 110_000;

/** A point an end can move to; `along` orders the points in metres, jumping where the route leaves the reach. */
type Candidate = RoutePoint & Readonly<{ along: number }>;

type Pair = Readonly<{ p: Candidate; q: Candidate }>;

/** The lines of a route's connected part, by their index in the route, and an end of a section on them. */
export type RouteEnd = Readonly<{ lines: ReadonlyMap<number, readonly LngLat[]>; end: RoutePoint }>;

/**
 * Returns where the end `a` of one section and the end `b` of the next one meet: of all places within reach
 * where the routes touch, the one needing the least movement, and there the points closest to each other.
 */
export function meetingPoint(a: RouteEnd, b: RouteEnd): readonly [RoutePoint, RoutePoint] | undefined {
  const others = candidates(b);
  const pairs = candidates(a).flatMap((p) =>
    others.filter((q) => metres(p.at, q.at) <= JOIN_M).map((q): Pair => ({ p, q })),
  );
  const moveA = ({ p }: Pair): number => metres(p.at, a.end.at);
  const movement = (pair: Pair): number => moveA(pair) + metres(pair.q.at, b.end.at);
  const closest = places(pairs).map((place) => least(place, ({ p, q }) => metres(p.at, q.at), movement, moveA, alongA)!);
  const best = least(closest, movement, moveA, alongA);
  return best && [best.p, best.q];
}

/** Returns the point within reach of the end where its route touches `target`, the nearest one to it. */
export function touchPoint(from: RouteEnd, target: LngLat): RoutePoint | undefined {
  const touching = candidates(from).filter(({ at }) => metres(at, target) <= JOIN_M);
  return least(
    touching,
    ({ at }) => metres(at, target),
    ({ at }) => metres(at, from.end.at),
  );
}

const alongA = ({ p }: Pair): number => p.along;

/**
 * Lists the points of the lines within reach of the end: the end itself and points at fixed steps from
 * each vertex, so that the same points are found again after the end has moved.
 */
function candidates({ lines, end }: RouteEnd): Candidate[] {
  const found: Candidate[] = [];
  let along = 0;
  for (const [line, points] of lines) {
    along += REACH_M;
    for (let segment = 0; segment < points.length - 1; segment += 1) {
      const [a, b] = [points[segment], points[segment + 1]];
      if (onSegment(end.at, a, b).squared > REACH_DEGREES ** 2) {
        along += REACH_M;
        continue;
      }
      const length = metres(a, b);
      const add = (fraction: number): void => {
        const at: LngLat = [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
        if (metres(at, end.at) <= REACH_M) found.push({ line, segment, fraction, at, along: along + fraction * length });
      };
      for (let step = 0; step < length; step += STEP_M) add(step / length);
      if (segment === points.length - 2) add(1);
      if (line === end.line && segment === end.segment) found.push({ ...end, along: along + end.fraction * length });
      along += length;
    }
  }
  return found;
}

/** Groups the pairs into meeting places: pairs following each other along both routes belong together. */
function places(pairs: readonly Pair[]): Pair[][] {
  const near = (x: Candidate, y: Candidate): boolean => Math.abs(x.along - y.along) <= STEP_M + TIE_M;
  const found: Pair[][] = [];
  let rest = [...pairs];
  while (rest.length > 0) {
    const place = [rest.pop()!];
    // The place grows while it is walked through.
    for (const { p, q } of place) {
      const joins = (pair: Pair): boolean => near(p, pair.p) && near(q, pair.q);
      place.push(...rest.filter(joins));
      rest = rest.filter((pair) => !joins(pair));
    }
    found.push(place);
  }
  return found;
}

/** Returns the item with the least first measure; the next measures decide ties. */
function least<T>(items: readonly T[], ...measures: ((item: T) => number)[]): T | undefined {
  let left = items;
  for (const measure of measures) {
    const values = left.map(measure);
    const limit = values.reduce((a, b) => Math.min(a, b), Infinity) + TIE_M;
    left = left.filter((_, i) => values[i] <= limit);
  }
  return left[0];
}

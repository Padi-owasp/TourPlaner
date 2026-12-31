import type { LngLat } from '../plan/section';
import { CONNECT_TOLERANCE_M, type RoutePoint } from './routeNetwork';
import { between, metres, onSegment } from './segmentGrid';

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

/** An end of a section that may move along its route. */
export type RouteEnd = Readonly<{
  /** The lines of the route's connected part, by their index in the route. */
  lines: ReadonlyMap<number, readonly LngLat[]>;
  /** Where the end is now. */
  end: RoutePoint;
  /** Creates the check whether the end may move to a point; made only when there is a point to check. */
  allowed(): (to: RoutePoint) => boolean;
}>;

/**
 * Returns where the end `a` of one section and the end `b` of the next one meet: of all places within reach
 * where the routes touch and both ends may move to, the one needing the least movement, and there the points closest to each other.
 */
export function meetingPoint(a: RouteEnd, b: RouteEnd): readonly [RoutePoint, RoutePoint] | undefined {
  const others = candidates(b);
  const touching = candidates(a).flatMap((p) =>
    others.filter((q) => metres(p.at, q.at) <= JOIN_M).map((q): Pair => ({ p, q })),
  );
  if (touching.length === 0) return undefined;
  const [allowedA, allowedB] = [a.allowed(), b.allowed()];
  const pairs = touching.filter(({ p, q }) => allowedA(p) && allowedB(q));
  const moveA = ({ p }: Pair): number => metres(p.at, a.end.at);
  const movement = (pair: Pair): number => moveA(pair) + metres(pair.q.at, b.end.at);
  const closest = places(pairs).map((place) => least(place, ({ p, q }) => metres(p.at, q.at), movement, moveA, alongA)!);
  const best = least(closest, movement, moveA, alongA);
  return best && [best.p, best.q];
}

/** Returns the point within reach the end may move to where its route touches `target`, the nearest one to it. */
export function touchPoint(from: RouteEnd, target: LngLat): RoutePoint | undefined {
  const touching = candidates(from).filter(({ at }) => metres(at, target) <= JOIN_M);
  if (touching.length === 0) return undefined;
  return least(
    touching.filter(from.allowed()),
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
      const add = (share: number): void => {
        const at = between(a, b, share);
        if (metres(at, end.at) > REACH_M) return;
        // Measured like the fraction of a snapped point.
        const fraction = length === 0 ? 0 : Math.min(1, metres(a, at) / length);
        found.push({ line, segment, fraction, at, along: along + fraction * length });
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

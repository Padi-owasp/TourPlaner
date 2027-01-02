import { sectionsOf, waypointsInOrder, type GapFill, type Plan } from '../plan/plan';
import type { LngLat } from '../plan/section';
import type { Position } from '../plan/waypoint';
import { TOUCH_M } from './meetingPoint';
import { rounded } from './routeSection';
import { metres } from './segmentGrid';

/** A stretch of the leg from waypoint `from` to waypoint `to` that no section covers. */
export type Gap = Readonly<{ from: string; to: string; start: LngLat; end: LngLat }>;

/** Identifies a gap or a line by its ends and direction. */
export function gapKey(line: readonly LngLat[]): string {
  return `${line[0]!.join(',')}>${line.at(-1)!.join(',')}`;
}

/** Returns the gaps of all legs in tour order: the uncovered stretches longer than `TOUCH_M`. */
export function gapsOf(plan: Plan): Gap[] {
  return stretchesOf(plan).filter((stretch) => metres(stretch.start, stretch.end) > TOUCH_M);
}

/** Returns the fill stored for the gap, if there is one. */
export function fillOf(plan: Plan, gap: Gap): GapFill | undefined {
  const key = gapKey([gap.start, gap.end]);
  return plan.fills?.find((fill) => gapKey(fill) === key);
}

/** Returns straight lines over the uncovered stretches too short to be a gap. */
export function joinsOf(plan: Plan): LngLat[][] {
  return stretchesOf(plan)
    .filter(({ start, end }) => {
      const length = metres(start, end);
      return length > 0 && length <= TOUCH_M;
    })
    .map(({ start, end }) => [start, end]);
}

/** Returns what lies between consecutive waypoints and sections, however short, in tour order. */
export function stretchesOf(plan: Plan): Gap[] {
  const order = waypointsInOrder(plan);
  return order.slice(1).flatMap((next, index) => {
    const previous = order[index]!;
    const lines = sectionsOf(plan, previous.id, next.id).map((section) => section.line);
    const starts = [toLngLat(previous.position), ...lines.map((line) => rounded(line.at(-1)!))];
    const ends = [...lines.map((line) => rounded(line[0]!)), toLngLat(next.position)];
    return starts.map((start, i) => ({ from: previous.id, to: next.id, start, end: ends[i]! }));
  });
}

function toLngLat({ longitude, latitude }: Position): LngLat {
  return rounded([longitude, latitude]);
}

import type { LngLat, Section } from '../plan/section';
import type { Position } from '../plan/waypoint';
import { TOUCH_M, meetingPoint, touchPoint, type RouteEnd } from './meetingPoint';
import type { RouteData } from './routeData';
import { createRouteNetwork, type RouteNetwork, type RoutePoint } from './routeNetwork';
import { sectionOn } from './routeSection';
import { metres } from './segmentGrid';

/** An end moving less than this many metres stays where it is. */
const MIN_MOVE_M = 1;

/** Shortest length of a section in metres. */
const MIN_SECTION_M = 1;

/** Tolerance in metres when comparing lengths of ways along a route. */
const SAME_WAY_M = 1;

/** Most rounds a leg is fitted in; moving one end can free the way for another one. */
const MAX_ROUNDS = 5;

/** The networks of the routes in use, as building one takes long for a long route. */
const networks = new WeakMap<RouteData, RouteNetwork>();

/** A section on the network of its loaded route: its ends, and the lines of the route's part it lies on. */
type Track = Readonly<{
  route: RouteData;
  network: RouteNetwork;
  start: RoutePoint;
  end: RoutePoint;
  lines: RouteEnd['lines'];
}>;

/** Where the ends of a section should move to. */
type Move = { start?: RoutePoint; end?: RoutePoint };

/**
 * Returns the leg's sections with consecutive sections meeting where their routes cross or touch near
 * their ends, and the first and last section touching the leg's waypoints `from` and `to`. Sections
 * whose route is missing from `routes` stay as they are. Returns the same array if nothing changes.
 */
export function fitLeg(
  sections: readonly Section[],
  routes: ReadonlyMap<string, RouteData>,
  from: Position,
  to: Position,
): readonly Section[] {
  let fitted = sections;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const next = fitOnce(fitted, routes, from, to);
    if (next === fitted) break;
    fitted = next;
  }
  return fitted;
}

/** Moves each end at most once; returns the same array if nothing changes. */
function fitOnce(
  sections: readonly Section[],
  routes: ReadonlyMap<string, RouteData>,
  from: Position,
  to: Position,
): readonly Section[] {
  const tracks = sections.map((section) => trackOf(section, routes.get(section.routeId)));
  const moves = sections.map((): Move => ({}));
  const last = sections.length - 1;

  sections.slice(1).forEach((next, i) => {
    const [a, b] = [tracks[i], tracks[i + 1]];
    if (!a || !b || touch(sections[i].line.at(-1)!, next.line[0])) return;
    const meeting = meetingPoint({ lines: a.lines, end: a.end }, { lines: b.lines, end: b.start });
    if (meeting) [moves[i].end, moves[i + 1].start] = meeting;
  });
  const [first, final] = [tracks[0], tracks[last]];
  if (first && !touch(sections[0].line[0], lngLat(from))) {
    moves[0].start = touchPoint({ lines: first.lines, end: first.start }, lngLat(from));
  }
  if (final && !touch(sections[last].line.at(-1)!, lngLat(to))) {
    moves[last].end = touchPoint({ lines: final.lines, end: final.end }, lngLat(to));
  }

  const fitted = sections.map((section, i) => (tracks[i] ? moved(section, tracks[i], moves[i]) : section));
  return fitted.some((section, i) => section !== sections[i]) ? fitted : sections;
}

const lngLat = ({ longitude, latitude }: Position): LngLat => [longitude, latitude];
const position = ([longitude, latitude]: LngLat): Position => ({ longitude, latitude });
const touch = (a: LngLat, b: LngLat): boolean => metres(a, b) <= TOUCH_M;
const lengthOf = (line: readonly LngLat[]): number =>
  line.slice(1).reduce((sum, point, i) => sum + metres(line[i], point), 0);

/** Returns the network of the route, built once per loaded route. */
function networkOf(route: RouteData): RouteNetwork {
  const network = networks.get(route) ?? createRouteNetwork(route.lines);
  networks.set(route, network);
  return network;
}

/** Places the section on its route; nothing if the route is not loaded or no longer runs where the section ends. */
function trackOf(section: Section, route: RouteData | undefined): Track | undefined {
  if (!route?.lines.some((line) => line.length >= 2)) return undefined;
  const network = networkOf(route);
  const start = network.snap(position(section.line[0]));
  const part = network.partOf(start);
  const end = network.snap(position(section.line.at(-1)!), part);
  if (!touch(start.at, section.line[0]) || !touch(end.at, section.line.at(-1)!)) return undefined;
  const inPart = (line: readonly LngLat[], l: number): boolean =>
    line.length >= 2 && network.partOf({ line: l, segment: 0, fraction: 0, at: line[0] }) === part;
  return { route, network, start, end, lines: new Map([...route.lines.entries()].filter(([l, line]) => inPart(line, l))) };
}

/** Returns the section with its ends moved, except for moves that are tiny or would turn it around. */
function moved(section: Section, { route, network, start, end }: Track, move: Move): Section {
  const way = (a: RoutePoint, b: RoutePoint): number => lengthOf(network.path(a, b));
  /** Whether moving from `a` to `b` passes `other`. */
  const passes = (a: RoutePoint, b: RoutePoint, other: RoutePoint): boolean =>
    way(a, other) + way(other, b) <= way(a, b) + SAME_WAY_M;
  const accepted = (old: RoutePoint, next: RoutePoint | undefined, other: RoutePoint): RoutePoint =>
    !next || metres(old.at, next.at) < MIN_MOVE_M || passes(old, next, other) ? old : next;

  const newStart = accepted(start, move.start, end);
  const newEnd = accepted(end, move.end, start);
  const unmoved = newStart === start && newEnd === end;
  if (unmoved || (newStart !== start && newEnd !== end && passes(start, newStart, newEnd))) return section;
  const line = network.path(newStart, newEnd);
  return lengthOf(line) < MIN_SECTION_M ? section : sectionOn(route, line);
}

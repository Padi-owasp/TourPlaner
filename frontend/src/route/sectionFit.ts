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

/** Most rounds the ends of a leg are moved in; moving one end can free the way for another one. */
const MAX_ROUNDS = 5;

/** The networks of the routes in use, as building one takes long for a long route. */
const networks = new WeakMap<RouteData, RouteNetwork>();

/** A section on its loaded route, with its ends while they are moved; `at` is an end as stored until it moves. */
type Track = {
  readonly route: RouteData;
  readonly network: RouteNetwork;
  /** The lines of the route's connected part the section lies on. */
  readonly lines: RouteEnd['lines'];
  start: SectionEnd;
  end: SectionEnd;
};

type SectionEnd = Readonly<{ point: RoutePoint; at: LngLat }>;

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
  const tracks = sections.map((section) => trackOf(section, routes.get(section.routeId)));
  const before = tracks.map((track) => track && { ...track });
  /** Moves every end that can touch its neighbour or waypoint; returns whether one moved. */
  const moveEnds = (): boolean => {
    const moves = [touchWaypoint(tracks[0], 'start', from)];
    tracks.slice(1).forEach((next, i) => moves.push(meet(tracks[i], next)));
    moves.push(touchWaypoint(tracks.at(-1), 'end', to));
    return moves.includes(true);
  };
  for (let round = 0; round < MAX_ROUNDS && moveEnds(); round += 1);

  const fitted = sections.map((section, i) => {
    const [track, old] = [tracks[i], before[i]];
    if (!track || (track.start === old?.start && track.end === old.end)) return section;
    return sectionOn(track.route, track.network.path(track.start.point, track.end.point));
  });
  return fitted.some((section, i) => section !== sections[i]) ? fitted : sections;
}

const position = ([longitude, latitude]: LngLat): Position => ({ longitude, latitude });
const touch = (a: LngLat, b: LngLat): boolean => metres(a, b) <= TOUCH_M;

/** Moves the end of one section and the start of the next to where they meet; returns whether one moved. */
function meet(a: Track | undefined, b: Track | undefined): boolean {
  if (!a || !b || touch(a.end.at, b.start.at)) return false;
  const meeting = meetingPoint(routeEnd(a, 'end'), routeEnd(b, 'start'));
  if (!meeting) return false;
  const moves = [move(a, 'end', meeting[0]), move(b, 'start', meeting[1])];
  return moves.includes(true);
}

/** Moves the end of the section to where its route touches the waypoint; returns whether it moved. */
function touchWaypoint(track: Track | undefined, role: 'start' | 'end', { longitude, latitude }: Position): boolean {
  if (!track || touch(track[role].at, [longitude, latitude])) return false;
  const point = touchPoint(routeEnd(track, role), [longitude, latitude]);
  return point !== undefined && move(track, role, point);
}

/** Moves the end to the point unless it would hardly move; returns whether it moved. */
function move(track: Track, role: 'start' | 'end', point: RoutePoint): boolean {
  if (metres(track[role].at, point.at) < MIN_MOVE_M) return false;
  track[role] = { point, at: point.at };
  return true;
}

/**
 * The end of the section, allowed to move only where the section is extended or shortened along its line:
 * not past its other end, onto a parallel strand of the route or around the other side of a ring.
 */
function routeEnd(track: Track, role: 'start' | 'end'): RouteEnd {
  const end = track[role].point;
  const other = track[role === 'start' ? 'end' : 'start'].point;
  const allowed = (): ((to: RoutePoint) => boolean) => {
    const [fromEnd, fromOther] = [track.network.distancesFrom(end), track.network.distancesFrom(other)];
    const length = fromOther(end);
    return (to) => {
      const next = fromOther(to);
      return next >= MIN_SECTION_M && Math.abs(next - length) >= fromEnd(to) - SAME_WAY_M;
    };
  };
  return { lines: track.lines, end, allowed };
}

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
  return {
    route,
    network,
    lines: new Map([...route.lines.entries()].filter(([l, line]) => inPart(line, l))),
    start: { point: start, at: section.line[0] },
    end: { point: end, at: section.line.at(-1)! },
  };
}

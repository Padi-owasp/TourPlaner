import distance from '@turf/distance';
import type { LngLat, Section } from '../plan/section';
import type { Position } from '../plan/waypoint';
import type { RouteData } from './routeData';
import { createRouteNetwork, type RoutePoint } from './routeNetwork';

/** Handles the two handles the rider drags along a route to choose a section of it for a leg. */
export interface SectionEditor {
  /** The route the section is chosen on. */
  route(): RouteData;
  /** The handle where the section starts. */
  start(): RoutePoint;
  /** The handle where the section ends; always on the start handle's part of the route. */
  end(): RoutePoint;
  /** Moves the start handle to the point of the route nearest to `to`. */
  moveStart(to: Position): void;
  /** Moves the end handle to the point of the start handle's part of the route nearest to `to`. */
  moveEnd(to: Position): void;
  /** The way along the route from the start handle to the end handle. */
  line(): LngLat[];
  /** Whether the handles are far enough apart to make a section. */
  canApply(): boolean;
  /** The section between the handles, its points rounded to 5 decimals. */
  section(): Section;
}

/** Shortest distance in metres between the handles that makes a section. */
const MIN_SECTION_M = 1;

const round = (value: number): number => Math.round(value * 1e5) / 1e5;

/** Creates an editor on the route with the handles nearest to the leg's waypoints `from` and `to`. */
export function createSectionEditor(route: RouteData, from: Position, to: Position): SectionEditor {
  const network = createRouteNetwork(route.lines);
  let start = network.snap(from);
  let end = network.snap(to, network.partOf(start));
  const line = (): LngLat[] => network.path(start, end);

  return {
    route: () => route,
    start: () => start,
    end: () => end,
    moveStart(position) {
      const part = network.partOf(start);
      start = network.snap(position);
      if (network.partOf(start) !== part) end = network.snap(to, network.partOf(start));
    },
    moveEnd(position) {
      end = network.snap(position, network.partOf(start));
    },
    line,
    canApply: () => distance([...start.at], [...end.at], { units: 'meters' }) >= MIN_SECTION_M,
    section: () => ({
      routeId: route.id,
      ...(route.ref === undefined ? {} : { ref: route.ref }),
      name: route.name,
      level: route.level,
      line: line().map(([lng, lat]) => [round(lng), round(lat)] as const),
    }),
  };
}

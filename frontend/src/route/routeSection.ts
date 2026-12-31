import type { LngLat, Section } from '../plan/section';
import type { RouteData } from './routeData';

const round = (value: number): number => Math.round(value * 1e5) / 1e5;

/** Creates the section of the route running along the line, its points rounded to 5 decimals. */
export function sectionOn(route: RouteData, line: readonly LngLat[]): Section {
  return {
    routeId: route.id,
    ...(route.ref === undefined ? {} : { ref: route.ref }),
    name: route.name,
    level: route.level,
    line: line.map(([lng, lat]) => [round(lng), round(lat)] as const),
  };
}

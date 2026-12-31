import type { LngLat, Section } from '../plan/section';
import type { RouteData } from './routeData';

const round = (value: number): number => Math.round(value * 1e5) / 1e5;

/** Returns the point rounded to 5 decimals (about 1 m), the precision of lines in the plan. */
export const rounded = ([lng, lat]: LngLat): LngLat => [round(lng), round(lat)];

/** Creates the section of the route running along the line, its points rounded to 5 decimals. */
export function sectionOn(route: RouteData, line: readonly LngLat[]): Section {
  return {
    routeId: route.id,
    ...(route.ref === undefined ? {} : { ref: route.ref }),
    name: route.name,
    level: route.level,
    line: line.map(rounded),
  };
}

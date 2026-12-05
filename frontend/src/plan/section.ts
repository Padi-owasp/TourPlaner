/** How widely a route is known, in the order routes are listed. */
export type RouteLevel = 'international' | 'national' | 'regional' | 'local';

/** All route levels, from the most to the least widely known. */
export const ROUTE_LEVELS: readonly RouteLevel[] = ['international', 'national', 'regional', 'local'];

/** A point as `[longitude, latitude]` in degrees. */
export type LngLat = readonly [number, number];

/** The part of an official route the rider chose for a leg. */
export type Section = Readonly<{
  /** Id of the route, e.g. `relation/2938`. */
  routeId: string;
  /** Short reference of the route, if it has one. */
  ref?: string;
  name: string;
  level: RouteLevel;
  /** The way along the route, at least two points. */
  line: readonly LngLat[];
}>;

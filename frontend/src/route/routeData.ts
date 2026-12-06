import type { LngLat, RouteLevel } from '../plan/section';

/** An area on the map bounded by longitudes (`west`, `east`) and latitudes (`south`, `north`) in degrees. */
export type GeoBox = Readonly<{ west: number; south: number; east: number; north: number }>;

/** An official cycle route as listed for choosing. */
export type RouteSummary = Readonly<{
  /** Id of the route, e.g. `relation/2938`. */
  id: string;
  /** Short reference of the route, if it has one. */
  ref?: string;
  name: string;
  level: RouteLevel;
}>;

/** An official cycle route with its way as lines of `[longitude, latitude]` points. */
export type RouteData = RouteSummary & Readonly<{ lines: readonly (readonly LngLat[])[] }>;

/** Thrown when the routes cannot be fetched right now. */
export class RoutesUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Routes are unavailable', { cause });
    this.name = 'RoutesUnavailableError';
  }
}

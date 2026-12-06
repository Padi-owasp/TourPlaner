import type { Place } from '../plan/place';
import type { Position } from '../plan/waypoint';
import { RoutesUnavailableError, type GeoBox, type RouteData, type RouteSummary } from '../route/routeData';

/** Name and version of the running backend. */
export type AppInfo = { name: string; version: string };

/** Thrown when the place search cannot deliver a result, whatever the reason. */
export class PlaceSearchUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Place search is unavailable', { cause });
    this.name = 'PlaceSearchUnavailableError';
  }
}

/** Searches places by name; rejects with {@link PlaceSearchUnavailableError} on any failure. */
export async function searchPlaces(query: string, fetchFn: typeof fetch = fetch): Promise<Place[]> {
  try {
    const response = await fetchFn(`/api/places?q=${encodeURIComponent(query)}`);
    if (!response.ok) {
      throw new Error(`Backend answered ${response.status}`);
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) {
      throw new Error('Backend answered something other than a list');
    }
    return body as Place[];
  } catch (error) {
    throw new PlaceSearchUnavailableError(error);
  }
}

/** Reads name and version of the backend. */
export async function fetchAppInfo(fetchFn: typeof fetch = fetch): Promise<AppInfo> {
  const response = await fetchFn('/api/info');
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return (await response.json()) as AppInfo;
}

/**
 * Finds the place nearest to the position; resolves to null when nothing is near and rejects with
 * {@link PlaceSearchUnavailableError} on any failure.
 */
export async function reversePlace(position: Position, fetchFn: typeof fetch = fetch): Promise<Place | null> {
  try {
    const response = await fetchFn(`/api/places/reverse?lat=${position.latitude}&lon=${position.longitude}`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Backend answered ${response.status}`);
    }
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null || typeof (body as Partial<Place>).name !== 'string') {
      throw new Error('Backend answered something other than a place');
    }
    return body as Place;
  } catch (error) {
    throw new PlaceSearchUnavailableError(error);
  }
}

/** Lists the official cycle routes in the box; rejects with {@link RoutesUnavailableError} on any failure. */
export async function routesIn(box: GeoBox, fetchFn: typeof fetch = fetch): Promise<RouteSummary[]> {
  const { west, south, east, north } = box;
  const body = await fetchRoutes(`/api/routes?west=${west}&south=${south}&east=${east}&north=${north}`, fetchFn);
  if (!Array.isArray(body)) {
    throw new RoutesUnavailableError(new Error('Backend answered something other than a list'));
  }
  return body as RouteSummary[];
}

/**
 * Loads the official cycle route with its way; `id` like `relation/2938`. Rejects with
 * {@link RoutesUnavailableError} on any failure.
 */
export async function loadRoute(id: string, fetchFn: typeof fetch = fetch): Promise<RouteData> {
  const body = await fetchRoutes(`/api/routes/${id}`, fetchFn);
  if (typeof body !== 'object' || body === null || !Array.isArray((body as Partial<RouteData>).lines)) {
    throw new RoutesUnavailableError(new Error('Backend answered something other than a route'));
  }
  return body as RouteData;
}

/** Fetches the JSON body of a routes request; rejects with {@link RoutesUnavailableError} on any failure. */
async function fetchRoutes(url: string, fetchFn: typeof fetch): Promise<unknown> {
  try {
    const response = await fetchFn(url);
    if (!response.ok) {
      throw new Error(`Backend answered ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    throw new RoutesUnavailableError(error);
  }
}

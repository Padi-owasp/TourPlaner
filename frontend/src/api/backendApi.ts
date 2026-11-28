import type { Place } from '../plan/place';
import type { Position } from '../plan/waypoint';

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

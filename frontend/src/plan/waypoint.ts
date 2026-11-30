import type { Place } from './place';

/** A point on the earth in degrees. */
export type Position = { latitude: number; longitude: number };

/**
 * Where a waypoint's name comes from: the place search, a lookup of its position, the rider, or
 * nowhere yet because the lookup is still running.
 */
export type NameSource = 'search' | 'lookup' | 'rider' | 'pending';

/** A point of the tour: start, stop or destination. The id stays the same for its whole life. */
export type Waypoint = Readonly<{
  id: string;
  position: Position;
  name: string;
  nameSource: NameSource;
  /** The place found by the search, while the waypoint still sits on it. */
  place?: Place;
}>;

/** How a waypoint's pin is drawn: by its role, stops with their number in the tour. */
export type PinKind = { kind: 'start' } | { kind: 'stop'; number: number } | { kind: 'destination' };

/** Name shown while the name of a waypoint set on the map is being looked up. */
export const PENDING_NAME = 'Looking up name…';

/** Returns the waypoint name for a lookup result: near the place, or the coordinates if none was found. */
export function nameFor(place: Place | null, position: Position): string {
  const degrees = (value: number): string => (value.toFixed(4) === '-0.0000' ? '0.0000' : value.toFixed(4));
  return place ? `near ${place.name}` : `${degrees(position.latitude)}, ${degrees(position.longitude)}`;
}

/** Time of this page load; it sets the ids made now apart from those made in earlier page loads. */
const PAGE_STAMP = Date.now().toString(36);
let lastId = 0;

/** Returns a new waypoint id: the page-load stamp and a counter, unique also across page loads. */
export function newId(): string {
  lastId += 1;
  return `${PAGE_STAMP}-${lastId}`;
}

/** Creates a waypoint on a place chosen by search, named after it. */
export function waypointFromPlace(place: Place): Waypoint {
  return {
    id: newId(),
    position: { latitude: place.latitude, longitude: place.longitude },
    name: place.name,
    nameSource: 'search',
    place,
  };
}

/** Creates a waypoint at a position whose name is still to be looked up. */
export function pendingWaypoint(position: Position): Waypoint {
  return { id: newId(), position, name: PENDING_NAME, nameSource: 'pending' };
}

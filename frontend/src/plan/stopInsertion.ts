import type { Place } from './place';
import type { Plan } from './planStore';
import type { Position } from './waypoint';

const EARTH_RADIUS_KM = 6371;

/** Returns the great-circle distance between two positions in kilometres. */
function haversine(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Returns the index in the stop list at which a stop at the position is inserted: with start and
 * destination set, into the leg (start, stops, destination) that gets longest by the least, the
 * earlier leg on a tie; otherwise after the existing stops.
 */
export function stopInsertionIndex(plan: Plan, position: Position): number {
  if (!plan.start || !plan.destination) {
    return plan.stops.length;
  }
  const route = [plan.start, ...plan.stops, plan.destination].map((waypoint) => waypoint.position);
  const added = route
    .slice(0, -1)
    .map((from, i) => haversine(from, position) + haversine(position, route[i + 1]!) - haversine(from, route[i + 1]!));
  return added.indexOf(Math.min(...added));
}

/** Returns the waypoint name for a lookup result: near the place, or the coordinates if none was found. */
export function nameFor(place: Place | null, position: Position): string {
  return place ? `near ${place.name}` : `${position.latitude.toFixed(4)}, ${position.longitude.toFixed(4)}`;
}

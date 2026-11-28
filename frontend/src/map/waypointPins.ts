import type { Place, Plan, PlanStore, WaypointRole } from '../plan/planStore';
import type { MapNavigator } from './mapNavigator';

/** A pin shown on the map that can be taken off again. */
export type Pin = { remove(): void };

/** Puts a pin for the role at the place on the map. */
export type AddPin = (role: WaypointRole, place: Place) => Pin;

const ROLES: WaypointRole[] = ['start', 'destination'];

/**
 * Keeps one pin per set waypoint in line with the plan. A newly chosen place replaces the old pin
 * and the map is centred on it; a removed place only takes its pin away.
 */
export function syncWaypointPins(store: PlanStore, navigator: MapNavigator, addPin: AddPin): void {
  const pins = new Map<WaypointRole, Pin>();
  let shown: Plan = {};

  store.subscribe((plan) => {
    for (const role of ROLES) {
      const place = plan[role];
      if (place === shown[role]) {
        continue;
      }
      pins.get(role)?.remove();
      pins.delete(role);
      if (place) {
        pins.set(role, addPin(role, place));
        navigator.centerOn(place);
      }
    }
    shown = plan;
  });
}

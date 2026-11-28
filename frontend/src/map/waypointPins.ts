import { waypointsInOrder, type Plan, type PlanStore } from '../plan/planStore';
import type { PinKind, Waypoint } from '../plan/waypoint';
import type { MapNavigator } from './mapNavigator';

/** A pin shown on the map that can be taken off again. */
export type Pin = { remove(): void };

/** Puts a pin of the kind for the waypoint on the map. */
export type AddPin = (waypoint: Waypoint, kind: PinKind) => Pin;

type ShownPin = { waypoint: Waypoint; kind: PinKind; pin: Pin };

/**
 * Keeps one pin per waypoint in line with the plan. A changed waypoint or a changed pin kind
 * (e.g. a renumbered stop) gets a new pin. The map is centred only on a waypoint that has just been
 * chosen by search; waypoints set, moved or renamed on the map leave it where it is.
 */
export function syncWaypointPins(store: PlanStore, navigator: MapNavigator, addPin: AddPin): void {
  const shown = new Map<string, ShownPin>();

  store.subscribe((plan) => {
    const wanted = pinsOf(plan);
    const before = new Map([...shown].map(([id, { waypoint }]) => [id, waypoint]));
    for (const [id, { waypoint, kind, pin }] of shown) {
      const next = wanted.find((candidate) => candidate.waypoint.id === id);
      if (next?.waypoint !== waypoint || pinKey(next.kind) !== pinKey(kind)) {
        pin.remove();
        shown.delete(id);
      }
    }
    for (const { waypoint, kind } of wanted) {
      if (!shown.has(waypoint.id)) {
        shown.set(waypoint.id, { waypoint, kind, pin: addPin(waypoint, kind) });
        if (isNewlySearched(waypoint, before.get(waypoint.id))) {
          navigator.centerOn(waypoint.position);
        }
      }
    }
  });
}

function pinsOf(plan: Plan): { waypoint: Waypoint; kind: PinKind }[] {
  return waypointsInOrder(plan).map((waypoint) => ({ waypoint, kind: kindOf(plan, waypoint) }));
}

function kindOf(plan: Plan, waypoint: Waypoint): PinKind {
  if (waypoint === plan.start) {
    return { kind: 'start' };
  }
  if (waypoint === plan.destination) {
    return { kind: 'destination' };
  }
  return { kind: 'stop', number: plan.stops.indexOf(waypoint) + 1 };
}

/** Identifies how a pin looks, e.g. `start` or `stop-2`. */
function pinKey(kind: PinKind): string {
  return kind.kind === 'stop' ? `stop-${kind.number}` : kind.kind;
}

/**
 * Tells whether the waypoint has just been chosen by search: it is new, or a replacement brought a
 * different place under the same id. Updates in place keep the place or drop it, so they never count.
 */
function isNewlySearched(waypoint: Waypoint, earlier: Waypoint | undefined): boolean {
  if (waypoint.nameSource !== 'search') {
    return false;
  }
  return earlier === undefined || (waypoint.place !== undefined && waypoint.place !== earlier.place);
}

import { waypointsInOrder, type Plan, type PlanStore } from '../plan/planStore';
import type { PinKind, Position, Waypoint } from '../plan/waypoint';
import type { MapNavigator } from './mapNavigator';

/** A pin shown on the map that follows its waypoint: it can be moved, redrawn as another kind and taken off. */
export type Pin = {
  /** Puts the pin at the position. */
  setPosition(position: Position): void;
  /** Redraws the pin as the kind, e.g. with a new stop number. */
  setKind(kind: PinKind): void;
  /** Takes the pin off the map. */
  remove(): void;
};

/** Puts a pin of the kind for the waypoint on the map. */
export type AddPin = (waypoint: Waypoint, kind: PinKind) => Pin;

type ShownPin = { waypoint: Waypoint; kind: PinKind; pin: Pin };

/**
 * Keeps one pin per waypoint in line with the plan: pins follow moved waypoints and are renumbered
 * when the stops change. The map is centred only on a waypoint that has just been chosen by search;
 * waypoints set, moved or renamed on the map, those of the plan the store starts with and those of a
 * loaded plan leave it where it is.
 */
export function syncWaypointPins(store: PlanStore, navigator: MapNavigator, addPin: AddPin): void {
  const shown = new Map<string, ShownPin>();

  /** Brings the shown pins in line with the plan; centres on newly shown waypoints found by search if asked. */
  const draw = (plan: Plan, centre: boolean): void => {
    const wanted = pinsOf(plan);
    for (const [id, entry] of shown) {
      const next = wanted.find((candidate) => candidate.waypoint.id === id);
      if (next) {
        update(entry, next, centre);
      } else {
        entry.pin.remove();
        shown.delete(id);
      }
    }
    for (const { waypoint, kind } of wanted) {
      if (!shown.has(waypoint.id)) {
        shown.set(waypoint.id, { waypoint, kind, pin: addPin(waypoint, kind) });
        if (centre && waypoint.nameSource === 'search') {
          navigator.centerOn(waypoint.position);
        }
      }
    }
  };

  draw(store.plan(), false);
  store.subscribe((plan, cause) => draw(plan, cause === 'edit'));

  /** Brings a shown pin in line with its waypoint and kind in the new plan; centres on a newly searched place if asked. */
  const update = (entry: ShownPin, next: { waypoint: Waypoint; kind: PinKind }, centre: boolean): void => {
    const earlier = entry.waypoint;
    if (!samePosition(next.waypoint.position, earlier.position)) {
      entry.pin.setPosition(next.waypoint.position);
    }
    if (pinKey(next.kind) !== pinKey(entry.kind)) {
      entry.pin.setKind(next.kind);
    }
    if (centre && isNewlySearched(next.waypoint, earlier)) {
      navigator.centerOn(next.waypoint.position);
    }
    entry.waypoint = next.waypoint;
    entry.kind = next.kind;
  };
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

function samePosition(a: Position, b: Position): boolean {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

/**
 * Tells whether a replacement brought a different place found by search under the same id.
 * Updates in place keep the place or drop it, so they never count.
 */
function isNewlySearched(waypoint: Waypoint, earlier: Waypoint): boolean {
  return waypoint.nameSource === 'search' && waypoint.place !== undefined && waypoint.place !== earlier.place;
}

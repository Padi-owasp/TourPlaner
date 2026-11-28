import type { Place } from './place';
import { findWaypoint, type PlanStore } from './planStore';
import { stopInsertionIndex } from './stopInsertion';
import { nameFor, pendingWaypoint, PENDING_NAME, type Position } from './waypoint';

/** Where a point set on the map goes in the tour. */
export type PointKind = 'start' | 'stop' | 'destination';

/** Turns map clicks and drags into plan changes and looks up the names of the points. */
export interface MapEditing {
  /** Sets a new waypoint at the position as start, stop or destination and looks its name up. */
  placeAt(kind: PointKind, position: Position): void;
  /** Moves the waypoint to the position; unless the rider named it, its name is looked up again. */
  move(id: string, position: Position): void;
}

/** Creates the map editing on the store; `reverse` finds the place near a position. */
export function createMapEditing(store: PlanStore, reverse: (position: Position) => Promise<Place | null>): MapEditing {
  /** Names the waypoint after the lookup, unless it is gone, has moved or was named by the rider meanwhile. */
  const lookUp = (id: string, position: Position): void => {
    const apply = (place: Place | null): void => {
      const current = findWaypoint(store.plan(), id);
      if (
        current &&
        current.nameSource !== 'rider' &&
        current.position.latitude === position.latitude &&
        current.position.longitude === position.longitude
      ) {
        store.update(id, { name: nameFor(place, position), nameSource: 'lookup' });
      }
    };
    reverse(position)
      .then(apply, () => apply(null))
      .catch((error: unknown) => console.warn('Applying a name lookup failed', error));
  };

  return {
    placeAt: (kind, position) => {
      const waypoint = pendingWaypoint(position);
      if (kind === 'stop') {
        store.addStop(stopInsertionIndex(store.plan(), position), waypoint);
      } else {
        store.setEnd(kind, waypoint);
      }
      lookUp(waypoint.id, waypoint.position);
    },
    move: (id, position) => {
      const waypoint = findWaypoint(store.plan(), id);
      if (!waypoint) {
        return;
      }
      if (waypoint.nameSource === 'rider') {
        store.update(id, { position });
        return;
      }
      store.update(id, { position, name: PENDING_NAME, nameSource: 'pending' });
      lookUp(id, position);
    },
  };
}

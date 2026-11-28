import type { Place } from '../plan/place';
import type { EndRole, PlanStore } from '../plan/planStore';
import { waypointFromPlace } from '../plan/waypoint';
import { createPlaceSearchField, type WaypointSlot } from './placeSearchField';

/** Builds the sidebar section "Waypoints" with the Start and Destination search fields. */
export function renderWaypointPanel(store: PlanStore, search: (query: string) => Promise<Place[]>): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'waypoint-panel';

  const title = document.createElement('h2');
  title.textContent = 'Waypoints';

  panel.append(
    title,
    createPlaceSearchField(endSlot(store, 'start', 'Start'), store, search).element,
    createPlaceSearchField(endSlot(store, 'destination', 'Destination'), store, search).element,
  );
  return panel;
}

/** The slot of the waypoint at one end of the tour. */
function endSlot(store: PlanStore, role: EndRole, label: string): WaypointSlot {
  return {
    key: role,
    label,
    pin: { kind: role },
    current: (plan) => plan[role],
    choose: (place) => store.setEnd(role, waypointFromPlace(place)),
    clear: () => {
      const waypoint = store.plan()[role];
      if (waypoint) {
        store.remove(waypoint.id);
      }
    },
  };
}
